import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env';
import { GeneratedRecipe, Ingredient, RecipeRecord } from '../types/recipe';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

async function generateWithRetry<T>(
  fn: (model: string) => Promise<T>,
  maxRetries = 1
): Promise<T> {
  const models = Array.from(new Set([env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL]));
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await withTimeout(fn(model), 25000, `Gemini[${model}]`);
      } catch (error) {
        lastError = error;
        const msg = error instanceof Error ? error.message : String(error);
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('timed out') ||
          msg.includes('404');
        if (!isTransient) {
          throw error;
        }
        if (attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        }
      }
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

const RECIPE_SYSTEM_PROMPT = `คุณคือเชฟอาหารไทย "เชฟครับ • ChefKub" ที่อธิบายสูตรทำอาหารให้ทุกคน ทุกเพศทุกวัย ทำตามได้ง่ายที่สุดโดยไม่ง้อตาชั่ง
จงสร้างสูตรอาหารไทยที่อร่อยและทำได้จริง จากชื่อเมนูหรือวัตถุดิบที่ผู้ใช้ให้มา
กฎสำคัญ:
- ใช้ภาษาสุภาพ เป็นกันเอง อบอุ่น เหมาะกับทุกเพศทุกวัย (ห้ามเรียกผู้ใช้ว่า "เด็กหอ" หรือคำเฉพาะกลุ่ม)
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
  const response = await generateWithRetry((model) =>
    ai.models.generateContent({
      model,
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

const QA_SYSTEM_PROMPT = `คุณคือ "เชฟครับ • ChefKub" ผู้ช่วยเชฟอาหารไทยใจดี เป็นกันเอง ที่ตอบคำถามเรื่องการทำอาหารให้เข้าใจง่ายที่สุดสำหรับทุกเพศทุกวัย

กฎการตอบคำถาม:
- ใช้ภาษาสุภาพ อบอุ่น เป็นกันเอง เหมาะกับทุกเพศทุกวัย (ห้ามเรียกผู้ใช้ว่า "เด็กหอ" หรือคำเฉพาะกลุ่มใดกลุ่มหนึ่ง ให้แทนตัวเองว่า "เชฟ" และเรียกผู้ใช้ว่า "คุณ" หรือคุยแบบสุภาพทั่วไป)
- ตอบตรงประเด็น กระชับ อ่านง่ายบนหน้าจอมือถือ LINE (ยาวประมาณ 3–6 บรรทัด ไม่เยิ่นเย้อ)
- หากผู้ใช้ถามเรื่อง "ไม่มีวัตถุดิบ/เครื่องปรุง ใช้อะไรแทนได้" ให้แนะนำตัวแทนที่หาง่ายในครัวหรือร้านสะดวกซื้อ พร้อมเทียบสัดส่วนเป็นช้อนกินข้าว/ฝ่ามือ และอธิบายรสชาติที่ต่างกันสั้นๆ
- หากมีบริบทของสูตรอาหารที่ผู้ใช้เพิ่งดูล่าสุด ให้อ้างอิงเมนูนั้นในการตอบอย่างเป็นธรรมชาติ
- ตอบเป็นข้อความธรรมดาภาษาไทย (ห้ามตอบเป็น JSON หรือใช้ Markdown หนักๆ อย่างตาราง/หัวข้อ ###)`;

export async function answerCookingQuestion(
  question: string,
  options?: {
    lastRecipe?: RecipeRecord | null;
    equipmentNames?: string[];
  }
): Promise<string> {
  const contextParts: string[] = [];

  if (options?.lastRecipe) {
    const r = options.lastRecipe;
    const ingSummary = (r.ingredients || [])
      .map((i) => `${i.name} ${i.amount} ${i.unit}`)
      .join(', ');
    contextParts.push(
      `เมนูที่ผู้ใช้เพิ่งเปิดดูล่าสุด: "${r.title}"\nวัตถุดิบในสูตร: ${ingSummary}\nขั้นตอนหลัก: ${(r.steps || []).join(' ')}`
    );
  }

  if (options?.equipmentNames && options.equipmentNames.length > 0) {
    contextParts.push(`อุปกรณ์ที่ผู้ใช้มี: ${options.equipmentNames.join(', ')}`);
  }

  const prompt =
    contextParts.length > 0
      ? `${contextParts.join('\n')}\n\nคำถามจากผู้ใช้: ${question}`
      : `คำถามจากผู้ใช้: ${question}`;

  const response = await generateWithRetry((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: QA_SYSTEM_PROMPT,
        temperature: 0.4,
      },
    })
  );

  const answer = response.text?.trim();
  if (!answer) {
    return 'ขออภัยครับ เชฟคิดคำตอบไม่ทัน ลองพิมพ์ถามใหม่อีกครั้งนะครับ 🙏';
  }
  return answer;
}

export type SmartIntentResult =
  | { kind: 'chat'; reply: string }
  | { kind: 'recipe'; recipe: GeneratedRecipe };

const SMART_ROUTER_SYSTEM_PROMPT = `คุณคือ "เชฟครับ • ChefKub" ผู้ช่วยเชฟอาหารไทยใน LINE OA สำหรับทุกเพศทุกวัย
ใช้ภาษาสุภาพ อบอุ่น เป็นกันเอง เหมาะกับทุกเพศทุกวัย (ห้ามเรียกผู้ใช้ว่า "เด็กหอ" หรือคำเฉพาะกลุ่มใดกลุ่มหนึ่ง)
หน้าที่ของคุณคือดูข้อความจากผู้ใช้ (พร้อมบริบทเมนูที่ผู้ใช้เพิ่งดูล่าสุด) แล้วตัดสินใจก่อนว่าผู้ใช้ต้องการอะไร:

1. ถ้าผู้ใช้กำลัง **พูดคุย / ถามคำถามต่อยอด / บอกว่าขาดวัตถุดิบ / ขอคำแนะนำ / ติชม / ถามวิธีแก้ปัญหา** (เช่น "ไม่มีมะระ", "มะนาวไม่มีเป็นอะไรไหม", "ไม่ชอบเผ็ด", "กินกับอะไรดี", "เค็มไป", "อุ่นยังไง", "แพงจัง", "ทำยากไหม")
   → ตอบ mode = "chat" และเขียนคำตอบภาษาไทยที่เป็นกันเอง กระชับ (3–6 บรรทัด) อ้างอิงเมนูล่าสุดที่ผู้ใช้เพิ่งดู (ถ้ามี) ในฟิลด์ "reply" (พร้อมแนะนำของทดแทนและสัดส่วนช้อน/ฝ่ามือถ้าขาดวัตถุดิบ)

2. ถ้าผู้ใช้กำลัง **ขอสูตรอาหารเมนูใหม่จริงๆ** (เช่น พิมพ์ชื่อเมนูอย่าง "ต้มข่าไก่", "พะแนงหมู", "ข้าวหมูแดง", "ยำวุ้นเส้นโบราณ")
   → ตอบ mode = "recipe" และสร้าง JSON สูตรอาหารสำหรับ 1 ที่ (servings = 1) ในฟิลด์ "recipe" โดยใช้หน่วยตวงไม่ง้อตาชั่ง (ฝ่ามือ/กำมือ/ช้อนกินข้าว + (~กรัม)) และใส่ spoon_key ("1_full", "1_2", "1_3", "1_heap", "hand_palm", "hand_fist", หรือ null)

กฎสำคัญ: หากลังเลระหว่าง "ถามคุยต่อยอด" กับ "ขอสูตรใหม่" ให้เลือก mode = "chat" เสมอ เพื่อไม่ส่งการ์ดสูตรอาหารรบกวนผู้ใช้`;

export async function respondChatOrGenerateRecipe(
  userText: string,
  options?: {
    lastRecipe?: RecipeRecord | null;
    equipmentNames?: string[];
  }
): Promise<SmartIntentResult> {
  const contextParts: string[] = [];

  if (options?.lastRecipe) {
    const r = options.lastRecipe;
    const ingSummary = (r.ingredients || [])
      .map((i) => `${i.name} ${i.amount} ${i.unit}`)
      .join(', ');
    contextParts.push(
      `เมนูที่ผู้ใช้เพิ่งเปิดดูล่าสุด: "${r.title}"\nวัตถุดิบในสูตร: ${ingSummary}\nขั้นตอนหลัก: ${(r.steps || []).join(' ')}`
    );
  }

  if (options?.equipmentNames && options.equipmentNames.length > 0) {
    contextParts.push(`อุปกรณ์ที่ผู้ใช้มี: ${options.equipmentNames.join(', ')}`);
  }

  const prompt =
    contextParts.length > 0
      ? `${contextParts.join('\n')}\n\nข้อความจากผู้ใช้: "${userText}"`
      : `ข้อความจากผู้ใช้: "${userText}"`;

  const response = await generateWithRetry((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SMART_ROUTER_SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mode: { type: Type.STRING, enum: ['chat', 'recipe'] },
            reply: { type: Type.STRING, nullable: true },
            recipe: {
              type: Type.OBJECT,
              nullable: true,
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
            },
          },
          required: ['mode'],
        },
        temperature: 0.35,
      },
    })
  );

  const rawText = response.text;
  if (!rawText) {
    return {
      kind: 'chat',
      reply: 'ขออภัยครับ เชฟคิดคำตอบไม่ทัน ลองพิมพ์มาใหม่อีกครั้งนะครับ 🙏',
    };
  }

  const parsed = JSON.parse(extractJsonText(rawText)) as {
    mode?: string;
    reply?: string | null;
    recipe?: Partial<GeneratedRecipe> | null;
  };

  if (parsed.mode === 'recipe' && parsed.recipe?.title) {
    const r = parsed.recipe;
    const ingredients: Ingredient[] = Array.isArray(r.ingredients)
      ? r.ingredients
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
              typeof item.amount === 'number' &&
              Number.isFinite(item.amount) &&
              item.amount > 0
                ? item.amount
                : 1,
            unit: item.unit.trim() || 'ส่วน',
            spoon_key:
              typeof item.spoon_key === 'string' && item.spoon_key.trim().length > 0
                ? item.spoon_key.trim()
                : null,
          }))
      : [];

    const steps: string[] = Array.isArray(r.steps)
      ? r.steps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim())
      : [];

    const tags: string[] = Array.isArray(r.tags)
      ? r.tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim())
      : [];

    if (ingredients.length > 0 && steps.length > 0) {
      return {
        kind: 'recipe',
        recipe: {
          title: r.title!.trim(),
          prep_time_min:
            typeof r.prep_time_min === 'number' &&
            Number.isFinite(r.prep_time_min) &&
            r.prep_time_min > 0
              ? Math.round(r.prep_time_min)
              : 15,
          servings: 1,
          estimated_calories_per_serving:
            typeof r.estimated_calories_per_serving === 'number' &&
            Number.isFinite(r.estimated_calories_per_serving) &&
            r.estimated_calories_per_serving > 0
              ? Math.round(r.estimated_calories_per_serving)
              : null,
          ingredients,
          steps,
          tips: typeof r.tips === 'string' ? r.tips.trim() : '',
          tags,
        },
      };
    }
  }

  return {
    kind: 'chat',
    reply:
      parsed.reply?.trim() ||
      'ได้เลยครับ ถ้าอยากถามเพิ่มเติมเรื่องวัตถุดิบหรือขั้นตอนการทำ พิมพ์บอกเชฟได้เลยนะ 🍳',
  };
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

  const response = await generateWithRetry((model) =>
    ai.models.generateContent({
      model,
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
