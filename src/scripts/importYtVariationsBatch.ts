import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env';
import { normalizeTitle, supabase } from '../services/recipe.service';
import { IconKey, Ingredient } from '../types/recipe';
import { ImportedRecipe, upsertRecipesToSupabase } from './importYtRecipes';

const execFileAsync = promisify(execFile);

const OUTPUT_PATH = path.resolve(__dirname, '../../supabase/recipes_batch_5.json');

interface VariationTarget {
  dishName: string;
  query: string;
  category: string;
}

const VARIATION_TARGETS: VariationTarget[] = [
  // กะเพราหลากสไตล์ (10 เมนู)
  { dishName: 'กะเพราหมูกรอบ', query: 'วิธีทำ ผัดกะเพราหมูกรอบ กรอบอร่อย', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราไข่เยี่ยวม้า', query: 'วิธีทำ กะเพราไข่เยี่ยวม้า หมูสับ', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราทะเลรวมมิตร', query: 'วิธีทำ ผัดกะเพราทะเล กุ้ง ปลาหมึก', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราหมูสับซีอิ๊วดำสูตรโบราณ', query: 'วิธีทำ ผัดกะเพราหมูสับ ใส่ซีอิ๊วดำ พริกแห้ง', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราหมูสับใส่ถั่วฝักยาว', query: 'วิธีทำ ผัดกะเพราหมูสับ ใส่ถั่วฝักยาว', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราเนื้อสับพริกแห้ง', query: 'วิธีทำ กะเพราเนื้อสับ พริกแห้ง', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราไก่สับ', query: 'วิธีทำ ผัดกะเพราไก่สับ ง่ายๆ', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราหมูชิ้น', query: 'วิธีทำ ผัดกะเพราหมูชิ้น นุ่มๆ', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราปลาหมึก', query: 'วิธีทำ ผัดกะเพราปลาหมึก กรอบไม่คาว', category: 'กะเพราหลากสไตล์' },
  { dishName: 'กะเพราปลากระป๋อง', query: 'วิธีทำ ผัดกะเพราปลากระป๋อง ง่ายๆ', category: 'กะเพราหลากสไตล์' },

  // ข้าวผัดหลากสไตล์ (8 เมนู)
  { dishName: 'ข้าวผัดหมู', query: 'วิธีทำ ข้าวผัดหมู อาหารตามสั่ง', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดกุ้ง', query: 'วิธีทำ ข้าวผัดกุ้ง หอมกระทะ', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดปู', query: 'วิธีทำ ข้าวผัดปู ร่วนหอมอร่อย', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดกุนเชียง', query: 'วิธีทำ ข้าวผัดกุนเชียง ง่ายๆ', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดปลากระป๋อง', query: 'วิธีทำ ข้าวผัดปลากระป๋อง ง่ายๆ', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดน้ำพริกเผาหมูสับ', query: 'วิธีทำ ข้าวผัดน้ำพริกเผา ง่ายๆ', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดแหนม', query: 'วิธีทำ ข้าวผัดแหนม ง่ายๆ หอมกระทะ', category: 'ข้าวผัดหลากสไตล์' },
  { dishName: 'ข้าวผัดปลาเค็มคะน้า', query: 'วิธีทำ ข้าวผัดปลาเค็ม คะน้า', category: 'ข้าวผัดหลากสไตล์' },

  // ไข่เจียว & เมนูไข่หลากสไตล์ (7 เมนู)
  { dishName: 'ไข่เจียวกุ้งสับ', query: 'วิธีทำ ไข่เจียวกุ้งสับ ฟูกรอบ', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวชะอม', query: 'วิธีทำ ไข่เจียวชะอม ฟูหนาไม่อมน้ำมัน', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวโหระพา', query: 'วิธีทำ ไข่เจียวใบโหระพา หอมอร่อย', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวปูอัด', query: 'วิธีทำ ไข่เจียวปูอัด ง่ายๆ', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวเต้าหู้ไข่', query: 'วิธีทำ ไข่เจียวเต้าหู้ไข่ กรอบนอกนุ่มใน', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวแหนม', query: 'วิธีทำ ไข่เจียวแหนม กรอบอร่อย', category: 'ไข่เจียวหลากสไตล์' },
  { dishName: 'ไข่เจียวหมูสับฟูกรอบสูตรร้านดัง', query: 'วิธีทำ ไข่เจียวหมูสับ ฟูกรอบ ไม่อมน้ำมัน', category: 'ไข่เจียวหลากสไตล์' },

  // ต้มยำ / แกง / เส้นหลากสไตล์ (8 เมนู)
  { dishName: 'ต้มยำกุ้งน้ำใส', query: 'วิธีทำ ต้มยำกุ้งน้ำใส แซ่บๆ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ต้มยำหมูสับน้ำใส', query: 'วิธีทำ ต้มยำหมูสับ น้ำใส ง่ายๆ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ต้มยำทะเลรวมมิตร', query: 'วิธีทำ ต้มยำทะเล รวมมิตร', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ผัดซีอิ๊วไก่เส้นหมี่', query: 'วิธีทำ เส้นหมี่ผัดซีอิ๊วไก่', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ราดหน้าหมูหมักเส้นใหญ่', query: 'วิธีทำ ราดหน้าหมูหมัก เส้นใหญ่', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ผัดมาม่าไข่หมูสับ', query: 'วิธีทำ ผัดมาม่าใส่ไข่ หมูสับ ง่ายๆ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'สุกี้แห้งหมูนุ่ม', query: 'วิธีทำ สุกี้แห้งหมูนุ่ม หอมกระทะ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'สปาเก็ตตี้ขี้เมาทะเล', query: 'วิธีทำ สปาเก็ตตี้ผัดขี้เมาทะเล ง่ายๆ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },

  // ทอด / ย่าง / ผัดยอดฮิตจากหลายช่องดัง (7 เมนู)
  { dishName: 'หมูทอดน้ำปลา', query: 'วิธีทำ หมูทอดน้ำปลา กรอบนอกนุ่มใน', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'ปีกไก่ทอดเกลือ', query: 'วิธีทำ ปีกไก่ทอดเกลือ กรอบอร่อย', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'หมูสามชั้นทอดกรอบ', query: 'วิธีทำ หมูสามชั้นทอดกรอบ กระทะ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'หมูทอดเจียงฮาย', query: 'วิธีทำ หมูทอดเจียงฮาย หอมเจียวกรอบ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'กะเพราหมูสับพริกแห้งสูตรร้านตามสั่ง', query: 'วิธีทำ ผัดกะเพราหมูสับ พริกแห้ง ร้านตามสั่ง', category: 'กะเพราหลากสไตล์' },
  { dishName: 'หมูผัดพริกหยวก', query: 'วิธีทำ หมูผัดพริกหยวก ง่ายๆ อร่อย', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
  { dishName: 'เนื้อผัดพริกไทยดำ', query: 'วิธีทำ เนื้อผัดพริกไทยดำ นุ่มๆ', category: 'ต้มยำ/เส้น/ทอดหลากสไตล์' },
];

const VALID_ICON_KEYS = new Set<IconKey>([
  'spoon_third',
  'spoon_half',
  'spoon_full',
  'spoon_heaped',
  'hand_palm',
  'hand_fist',
]);

const SYSTEM_PROMPT = `คุณคือเชฟอาหารไทย "เชฟครับ • ChefKub" ที่แปลงข้อมูลคลิปทำอาหาร YouTube ให้เป็น JSON สูตรอาหารไทยที่ทำตามได้จริงและเข้าใจง่ายที่สุดสำหรับทุกเพศทุกวัย

กฎเหล็กที่ต้องปฏิบัติตามทุกข้อ:
1. ใช้ภาษาสุภาพ อบอุ่น เหมาะกับทุกเพศทุกวัย (ห้ามใช้คำว่า "เด็กหอ" หรือคำเฉพาะกลุ่ม)
2. ปรับสัดส่วนวัตถุดิบทั้งหมดให้เป็นปริมาณสำหรับ "1 ที่ (1 คนกิน)" เสมอ (servings = 1)
3. ใช้หน่วยตวงแบบไทยที่ไม่ต้องใช้ตาชั่ง พร้อมระบุปริมาณเทียบโดยประมาณ (~กรัม หรือ ~มล.) ในวงเล็บเสมอ:
   - เนื้อสัตว์หั่นชิ้น: "ฝ่ามือ (~120 ก.)" → icon_key = "hand_palm", icon_count = 1
   - ผักใบ/กะเพรา/ผักรวม/วุ้นเส้น: "กำมือ (~40 ก.)" → icon_key = "hand_fist", icon_count = 1
   - เครื่องปรุง/ซอส/น้ำมัน/หมูสับ/พริกกระเทียม:
     - 1/3 ช้อน (ปลายช้อน) → unit = "1/3 ช้อนกินข้าว (~5 ก.)" หรือ "(~5 มล.)", amount = 0.33, icon_key = "spoon_third", icon_count = 1
     - ครึ่งช้อน → unit = "ครึ่งช้อนกินข้าว (~7 มล.)", amount = 0.5, icon_key = "spoon_half", icon_count = 1
     - 1–4 ช้อนเต็ม → unit = "ช้อนกินข้าว (~15 มล.)", amount = 1-4, icon_key = "spoon_full", icon_count = จำนวนช้อน (1-4)
     - 1 ช้อนพูน → unit = "ช้อนกินข้าวพูน (~20 ก.)", amount = 1, icon_key = "spoon_heaped", icon_count = 1
   - วัตถุดิบที่นับเป็นลูก/ฟอง/ตัว/ชิ้น/หลอด → icon_key = null, icon_count = 0
4. คงเอกลักษณ์ของสูตรย่อยนั้นให้ชัดเจน (เช่น สูตรใส่ซีอิ๊วดำ, สูตรใส่ถั่วฝักยาว, สูตรไข่เยี่ยวม้า, สูตรน้ำใส vs น้ำข้น)
5. ระบุ equipment_tags จากรายการนี้ตามที่ต้องใช้จริง: ["กระทะ", "หม้อ", "หม้อทอดไร้น้ำมัน", "หม้อหุงข้าว", "ไมโครเวฟ", "เตาแก๊ส", "เตาย่าง", "ครก"]
6. ระบุ estimated_budget_thb (บาท/จาน) และ estimated_calories_per_serving (kcal/จาน)
7. ขั้นตอน steps กระชับ ชัดเจน 4–6 ข้อ เรียงเลข "1. ...", "2. ..."
8. ตอบกลับเป็น JSON ที่ตรงตาม Schema เท่านั้น`;

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveYtDlpBinary(): string {
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const linkBin = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe');
    if (fs.existsSync(linkBin)) return linkBin;
    const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(packagesDir)) {
      for (const entry of fs.readdirSync(packagesDir)) {
        if (entry.toLowerCase().startsWith('yt-dlp.yt-dlp')) {
          const bin = path.join(packagesDir, entry, 'yt-dlp.exe');
          if (fs.existsSync(bin)) return bin;
        }
      }
    }
  }
  return 'yt-dlp';
}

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
  maxRetries = 3
): Promise<T> {
  const models = Array.from(new Set([env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL]));
  let lastError: unknown;
  for (const model of models) {
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await withTimeout(fn(model), 30000, `Gemini[${model}]`);
      } catch (error) {
        lastError = error;
        const msg = error instanceof Error ? error.message : String(error);
        const isQuota = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        const isTransient =
          isQuota ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('timed out') ||
          msg.includes('fetch failed');
        if (!isTransient) throw error;
        if (isQuota) {
          console.warn(`      ! Quota 429 on [${model}], switching model...`);
          break;
        }
        if (attempt < maxRetries) {
          const backoffMs = 2000 * Math.pow(2, attempt);
          console.warn(`      ! Gemini [${model}] retry ${attempt + 1}/${maxRetries} in ${backoffMs}ms...`);
          await sleep(backoffMs);
        } else {
          console.warn(`      ! Switching fallback model after [${model}]...`);
        }
      }
    }
  }
  throw lastError;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

interface YtVideoMeta {
  id: string;
  title: string;
  webpage_url: string;
  thumbnail: string | null;
  duration: number | null;
  description: string;
}

async function searchBestVideo(
  ytDlpBin: string,
  query: string,
  existingUrls: Set<string>
): Promise<YtVideoMeta | null> {
  // ค้นหา 5 คลิปจากหลายช่อง แล้วคัดคลิปที่ยอดวิวสูงและเวลาพอเหมาะ (1–15 นาที)
  const { stdout: flatOut } = await execFileAsync(
    ytDlpBin,
    ['--flat-playlist', '--dump-json', '--no-warnings', '--ignore-errors', `ytsearch5:${query}`],
    { maxBuffer: 10 * 1024 * 1024, timeout: 30000, windowsHide: true }
  );

  const candidates: Array<{
    id: string;
    url: string;
    title: string;
    duration?: number;
    viewCount: number;
    channel?: string;
  }> = [];
  for (const line of flatOut.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    try {
      const parsed = JSON.parse(trimmed) as {
        id?: string;
        webpage_url?: string;
        title?: string;
        duration?: number;
        view_count?: number;
        channel?: string;
        uploader?: string;
      };
      if (!parsed.id || !parsed.title) continue;
      const url = parsed.webpage_url?.startsWith('http')
        ? parsed.webpage_url
        : `https://www.youtube.com/watch?v=${parsed.id}`;
      if (existingUrls.has(url)) continue;
      candidates.push({
        id: parsed.id,
        url,
        title: parsed.title,
        duration: parsed.duration,
        viewCount: typeof parsed.view_count === 'number' ? parsed.view_count : 0,
        channel: parsed.channel || parsed.uploader || '',
      });
    } catch {
      // ignore
    }
  }

  if (candidates.length === 0) return null;

  // ให้คะแนนจากความยาวคลิปที่เหมาะสม (1–15 นาที) + ยอดวิวสูง (log10)
  candidates.sort((a, b) => {
    const score = (c: typeof a) => {
      const durScore =
        c.duration && c.duration >= 60 && c.duration <= 900
          ? 10
          : c.duration && c.duration > 20 && c.duration < 60
            ? 5
            : 0;
      const viewScore = c.viewCount > 0 ? Math.log10(c.viewCount + 1) * 2 : 0;
      return durScore + viewScore;
    };
    return score(b) - score(a);
  });

  const chosen = candidates[0];
  if (chosen.viewCount > 0) {
    console.log(
      `      Top-viewed pick: [${chosen.channel || 'YouTube'}] ${chosen.viewCount.toLocaleString()} views`
    );
  }
  const { stdout: fullOut } = await execFileAsync(
    ytDlpBin,
    ['--skip-download', '--dump-json', '--no-warnings', '--no-playlist', chosen.url],
    { maxBuffer: 20 * 1024 * 1024, timeout: 30000, windowsHide: true }
  );

  const jsonLine = fullOut
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.startsWith('{'));
  if (!jsonLine) return null;

  const full = JSON.parse(jsonLine) as {
    id?: string;
    title?: string;
    webpage_url?: string;
    thumbnail?: string;
    duration?: number;
    description?: string;
  };

  return {
    id: full.id || chosen.id,
    title: full.title?.trim() || chosen.title,
    webpage_url: full.webpage_url?.trim() || chosen.url,
    thumbnail: full.thumbnail?.trim() || null,
    duration: typeof full.duration === 'number' ? Math.round(full.duration) : null,
    description: (full.description || '').trim(),
  };
}

async function convertToRecipe(
  target: VariationTarget,
  video: YtVideoMeta
): Promise<ImportedRecipe> {
  const prompt = `ชื่อเมนูเป้าหมาย: ${target.dishName}
หมวดหมู่: ${target.category}
ชื่อคลิป YouTube: ${video.title}
คำอธิบายคลิป:
${video.description.slice(0, 3500) || '(ไม่มีคำอธิบายคลิป ให้สร้างสูตรอาหารไทยมาตรฐานที่อร่อยจริงสำหรับ 1 ที่ตามชื่อเมนู)'}

กรุณาแปลงเป็น JSON สูตรอาหารสำหรับ 1 ที่ตาม Schema ที่กำหนด`;

  const response = await generateWithRetry((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            prep_time_min: { type: Type.INTEGER },
            servings: { type: Type.INTEGER },
            estimated_calories_per_serving: { type: Type.INTEGER },
            estimated_budget_thb: { type: Type.INTEGER },
            equipment_tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            ingredients: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  amount: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  icon_key: { type: Type.STRING, nullable: true },
                  icon_count: { type: Type.INTEGER },
                },
                required: ['name', 'amount', 'unit', 'icon_count'],
              },
            },
            steps: { type: Type.ARRAY, items: { type: Type.STRING } },
            tips: { type: Type.STRING },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'title',
            'prep_time_min',
            'servings',
            'estimated_calories_per_serving',
            'estimated_budget_thb',
            'equipment_tags',
            'ingredients',
            'steps',
            'tips',
            'tags',
          ],
        },
        temperature: 0.3,
      },
    })
  );

  const rawText = response.text;
  if (!rawText) throw new Error('Empty Gemini response');

  const parsed = JSON.parse(extractJsonText(rawText)) as {
    prep_time_min?: number;
    estimated_calories_per_serving?: number;
    estimated_budget_thb?: number;
    equipment_tags?: string[];
    ingredients?: Array<{
      name?: string;
      amount?: number;
      unit?: string;
      icon_key?: string | null;
      icon_count?: number;
    }>;
    steps?: string[];
    tips?: string;
    tags?: string[];
  };

  const title = target.dishName;
  const ingredients: Ingredient[] = Array.isArray(parsed.ingredients)
    ? parsed.ingredients
        .filter((i) => i && typeof i.name === 'string' && i.name.trim().length > 0)
        .map((i) => {
          const rawKey = typeof i.icon_key === 'string' ? i.icon_key.trim() : null;
          const validKey =
            rawKey && VALID_ICON_KEYS.has(rawKey as IconKey) ? (rawKey as IconKey) : null;
          const rawCount =
            typeof i.icon_count === 'number' && Number.isFinite(i.icon_count)
              ? Math.round(i.icon_count)
              : validKey
                ? 1
                : 0;
          return {
            name: i.name!.trim(),
            amount:
              typeof i.amount === 'number' && Number.isFinite(i.amount) && i.amount > 0
                ? i.amount
                : 1,
            unit: typeof i.unit === 'string' && i.unit.trim() ? i.unit.trim() : 'ส่วน',
            icon_key: validKey,
            icon_count: validKey ? Math.max(1, Math.min(4, rawCount)) : 0,
          };
        })
    : [];

  const steps = Array.isArray(parsed.steps)
    ? parsed.steps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim())
    : [];

  const equipmentTags = Array.isArray(parsed.equipment_tags)
    ? parsed.equipment_tags.filter((e): e is string => typeof e === 'string' && e.trim().length > 0).map((e) => e.trim())
    : ['กระทะ'];

  const tags = Array.from(
    new Set([
      target.category,
      ...equipmentTags,
      ...(Array.isArray(parsed.tags)
        ? parsed.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
        : []),
    ])
  );

  if (ingredients.length === 0 || steps.length === 0) {
    throw new Error('Incomplete recipe payload');
  }

  return {
    title,
    normalized_title: normalizeTitle(title) || title.toLowerCase(),
    source_type: 'seed',
    category: target.category,
    prep_time_min:
      typeof parsed.prep_time_min === 'number' && parsed.prep_time_min > 0
        ? Math.round(parsed.prep_time_min)
        : 15,
    servings: 1,
    estimated_calories_per_serving:
      typeof parsed.estimated_calories_per_serving === 'number' &&
      parsed.estimated_calories_per_serving > 0
        ? Math.round(parsed.estimated_calories_per_serving)
        : 380,
    estimated_budget_thb:
      typeof parsed.estimated_budget_thb === 'number' && parsed.estimated_budget_thb > 0
        ? Math.round(parsed.estimated_budget_thb)
        : 55,
    equipment_tags: equipmentTags.length > 0 ? equipmentTags : ['กระทะ'],
    ingredients,
    steps,
    tips: typeof parsed.tips === 'string' ? parsed.tips.trim() : '',
    tags,
    youtube_url: video.webpage_url,
    source_url: video.webpage_url,
    thumbnail_url: video.thumbnail,
    source_video_title: video.title,
    video_duration_sec: video.duration,
  };
}

async function main(): Promise<void> {
  const shouldUpsert = process.argv.includes('--upsert');
  const ytDlpBin = resolveYtDlpBinary();

  const { data: existingRows } = await supabase
    .from('recipes')
    .select('source_url, normalized_title');

  const existingUrls = new Set<string>();
  const existingTitles = new Set<string>();
  for (const row of existingRows ?? []) {
    if (typeof row.source_url === 'string' && row.source_url.trim()) {
      existingUrls.add(row.source_url.trim());
    }
    if (typeof row.normalized_title === 'string' && row.normalized_title.trim()) {
      existingTitles.add(row.normalized_title.trim());
    }
  }

  console.log(`Loaded ${existingUrls.size} existing URLs and ${existingTitles.size} titles from Supabase.`);
  console.log(`Searching & importing ${VARIATION_TARGETS.length} popular dish variations into ${OUTPUT_PATH}...`);

  const results: ImportedRecipe[] = fs.existsSync(OUTPUT_PATH)
    ? (JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf-8')) as ImportedRecipe[])
    : [];
  let cursor = 0;
  const CONCURRENCY = 1;

  const saveCheckpoint = () => {
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(results, null, 2), 'utf-8');
  };

  async function worker(): Promise<void> {
    while (true) {
      const idx = cursor++;
      if (idx >= VARIATION_TARGETS.length) return;
      const target = VARIATION_TARGETS[idx];
      const norm = normalizeTitle(target.dishName);
      if (existingTitles.has(norm)) {
        console.log(`(${idx + 1}/${VARIATION_TARGETS.length}) SKIP already exists: ${target.dishName}`);
        continue;
      }

      console.log(`(${idx + 1}/${VARIATION_TARGETS.length}) [${target.category}] Searching: ${target.dishName}...`);
      try {
        const video = await searchBestVideo(ytDlpBin, target.query, existingUrls);
        if (!video) {
          console.warn(`      ! No video found for "${target.dishName}"`);
          continue;
        }
        existingUrls.add(video.webpage_url);
        const recipe = await convertToRecipe(target, video);
        existingTitles.add(recipe.normalized_title);
        results.push(recipe);
        saveCheckpoint();
        console.log(`      ✓ Saved (${results.length}): ${recipe.title}`);
      } catch (error) {
        console.warn(
          `      ! Failed "${target.dishName}":`,
          error instanceof Error ? error.message : String(error)
        );
      }
      await sleep(1200);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  console.log(`\nSaved ${results.length} dish variation recipes to ${OUTPUT_PATH}`);
  if (shouldUpsert && results.length > 0) {
    await upsertRecipesToSupabase(results);
  }
}

main().catch((err) => {
  console.error('Batch 5 import failed:', err);
  process.exit(1);
});
