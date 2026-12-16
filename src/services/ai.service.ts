import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env';
import { GeneratedRecipe, Ingredient } from '../types/recipe';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
  }
  throw lastError;
}

const VISION_SYSTEM_PROMPT = `คุณคือผู้ช่วยเชฟที่ช่วยดูวัตถุดิบทำอาหารจากรูปภาพตู้เย็นหรือโต๊ะครัว
จงระบุเฉพาะวัตถุดิบและเครื่องปรุงที่มองเห็นชัดเจนและมั่นใจเท่านั้น
กฎเหล็ก:
- ห้ามเดาสิ่งที่อยู่ในถุงทึบหรือกล่องปิดมิดชิด
- ตอบเป็น JSON Array ของชื่อวัตถุดิบภาษาไทยสั้นๆ เท่านั้น เช่น ["ไข่ไก่", "หมูสับ", "กะหล่ำปลี"]
- ถ้าภาพไม่ใช่อาหารหรือไม่เห็นวัตถุดิบเลย ให้คืนค่า []`;

const RECIPE_SYSTEM_PROMPT = `คุณคือเชฟอาหารไทย "เชฟครับ • ChefKub" ที่อธิบายสูตรทำอาหารให้คนทั่วไปและเด็กหอทำตามได้ง่ายที่สุดโดยไม่ง้อตาชั่ง
จงสร้างสูตรอาหารไทยที่อร่อยและทำได้จริง จากชื่อเมนูหรือวัตถุดิบที่ผู้ใช้ให้มา
กฎสำคัญ:
- คำนวณปริมาณวัตถุดิบทั้งหมดสำหรับ 1 จาน (servings = 1 เสมอ)
- ใช้หน่วยตวงแบบไม่ง้อตาชั่ง พร้อมเทียบน้ำหนัก (~กรัม) ในวงเล็บ เช่น:
  - เนื้อสัตว์หั่นชิ้น: หน่วย "ฝ่ามือ (~120 ก.)" และใส่ spoon_key เป็น "hand_palm"
  - ผักใบ/กะเพรา/ผักรวม: หน่วย "กำมือ (~40 ก.)" และใส่ spoon_key เป็น "hand_fist"
  - เครื่องปรุง/ซอส/น้ำมัน/หมูสับ/กระเทียมสับ: หน่วย "ช้อนกินข้าว (~15 ก.)" หรือ "ช้อนกินข้าวพูน" และใส่ spoon_key เป็น "1_full" (1 ช้อนเต็ม), "1_2" (ครึ่งช้อน), "1_3" (1/3 ช้อน/ปลายช้อน), หรือ "1_heap" (ช้อนพูน)
  - วัตถุดิบที่นับเป็นชิ้น/ฟอง เช่น ไข่ไก่ 1 ฟอง, กุ้งสด 5 ตัว ให้ใส่ spoon_key เป็น null
- ตอบกลับเป็น JSON ตามโครงสร้างนี้เท่านั้น:
{
  "title": "ชื่อเมนูภาษาไทย",
  "prep_time_min": 15,
  "servings": 1,
  "estimated_calories_per_serving": 420,
  "ingredients": [
    { "name": "ชื่อวัตถุดิบ", "amount": 1, "unit": "ช้อนกินข้าว (~15 ก.)", "spoon_key": "1_full" }
  ],
  "steps": [
    "1. ขั้นตอนสั้นๆ กระชับ ทำตามได้ทันที",
    "2. ..."
  ],
  "tips": "เคล็ดลับสั้นๆ 1-2 ประโยค",
  "tags": ["คำค้นหมวดอุปกรณ์หรือซอส เช่น กระทะ, หม้อทอด, ซอสผัด"]
}
หมายเหตุ: amount ต้องเป็นตัวเลขเสมอ (เช่น 0.33, 0.5, 1, 2)`;

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

export async function detectIngredientsFromImage(
  imageBase64: string,
  mimeType: string
): Promise<string[]> {
  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: [
        {
          inlineData: {
            mimeType,
            data: imageBase64,
          },
        },
        'ช่วยระบุรายชื่อวัตถุดิบและเครื่องปรุงที่มองเห็นชัดเจนในภาพนี้เป็น JSON Array ภาษาไทย',
      ],
      config: {
        systemInstruction: VISION_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.STRING,
          },
        },
        temperature: 0.2,
      },
    })
  );

  const rawText = response.text;
  if (!rawText) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(extractJsonText(rawText));
    if (!Array.isArray(parsed)) {
      return [];
    }
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string') {
        const cleaned = item.trim();
        if (cleaned.length > 0) {
          unique.add(cleaned);
        }
      }
    }
    return Array.from(unique);
  } catch (error) {
    console.error('Failed to parse Gemini vision JSON:', rawText, error);
    return [];
  }
}

export async function generateRecipe(
  query: string,
  options?: {
    fromIngredients?: boolean;
    equipmentNames?: string[];
    excludeTitles?: string[];
  }
): Promise<GeneratedRecipe> {
  const equipmentNote =
    options?.equipmentNames && options.equipmentNames.length > 0
      ? `\nข้อจำกัดเครื่องครัว: ผู้ใช้มีเฉพาะอุปกรณ์ต่อไปนี้ (${options.equipmentNames.join(', ')}) กรุณาเลือกเมนูและขั้นตอนที่ทำได้จริงด้วยอุปกรณ์เหล่านี้เท่านั้น`
      : '';

  const excludeNote =
    options?.excludeTitles && options.excludeTitles.length > 0
      ? `\nห้ามซ้ำเมนูเหล่านี้ที่เคยแนะนำไปแล้ว: ${options.excludeTitles.join(', ')} — กรุณาคิดเมนูใหม่ที่แตกต่างออกไปจากวัตถุดิบเดียวกัน`
      : '';

  const userPrompt = options?.fromIngredients
    ? `ผู้ใช้มีวัตถุดิบดังนี้: ${query}\nช่วยแนะนำและสร้างสูตรอาหารไทยที่อร่อย ทำง่าย และใช้ประโยชน์จากวัตถุดิบเหล่านี้ให้มากที่สุด 1 เมนู${equipmentNote}${excludeNote}`
    : `สร้างสูตรอาหารไทยสำหรับคำขอนี้: ${query}${equipmentNote}${excludeNote}`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction: RECIPE_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            prep_time_min: { type: Type.INTEGER },
            servings: { type: Type.INTEGER },
            estimated_calories_per_serving: { type: Type.INTEGER },
            ingredients: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  spoon_key: { type: Type.STRING, nullable: true },
                },
                required: ['name', 'amount', 'unit'],
              },
            },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            tips: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'title',
            'prep_time_min',
            'servings',
            'estimated_calories_per_serving',
            'ingredients',
            'steps',
            'tips',
            'tags',
          ],
        },
        temperature: 0.4,
      },
    })
  );

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty recipe response.');
  }

  const parsed = JSON.parse(extractJsonText(rawText)) as Partial<GeneratedRecipe>;

  const ingredients: Ingredient[] = Array.isArray(parsed.ingredients)
    ? parsed.ingredients
        .filter(
          (item): item is Ingredient =>
            Boolean(item) &&
            typeof item.name === 'string' &&
            item.name.trim().length > 0 &&
            typeof item.unit === 'string'
        )
        .map((item) => ({
          name: item.name.trim(),
          amount:
            typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0
              ? item.amount
              : 1,
          unit: item.unit.trim() || 'ส่วน',
          spoon_key:
            typeof item.spoon_key === 'string' && item.spoon_key.trim().length > 0
              ? item.spoon_key.trim()
              : null,
        }))
    : [];

  const steps: string[] = Array.isArray(parsed.steps)
    ? parsed.steps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
    : [];

  const tags: string[] = Array.isArray(parsed.tags)
    ? parsed.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    : [];

  if (!parsed.title || ingredients.length === 0 || steps.length === 0) {
    throw new Error('Gemini returned an incomplete recipe payload.');
  }

  return {
    title: parsed.title.trim(),
    prep_time_min:
      typeof parsed.prep_time_min === 'number' &&
      Number.isFinite(parsed.prep_time_min) &&
      parsed.prep_time_min > 0
        ? Math.round(parsed.prep_time_min)
        : 15,
    servings: 1,
    estimated_calories_per_serving:
      typeof parsed.estimated_calories_per_serving === 'number' &&
      Number.isFinite(parsed.estimated_calories_per_serving) &&
      parsed.estimated_calories_per_serving > 0
        ? Math.round(parsed.estimated_calories_per_serving)
        : null,
    ingredients,
    steps,
    tips: typeof parsed.tips === 'string' ? parsed.tips.trim() : '',
    tags,
  };
}
