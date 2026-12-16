import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env';
import { normalizeTitle, supabase } from '../services/recipe.service';
import { IconKey, Ingredient } from '../types/recipe';

const execFileAsync = promisify(execFile);

const DEFAULT_PLAYLIST_URL =
  'https://www.youtube.com/playlist?list=PLAusQfUfHPAZca9Ywy29dJRcWUJk_gaBo';
const DEFAULT_OUTPUT_PATH = path.resolve(
  __dirname,
  '../../supabase/recipes_batch_1.json'
);
const FLAT_PLAYLIST_LIMIT = 500;
const PER_CATEGORY_TARGET = 6;
const VIDEO_FETCH_DELAY_MS = 1200;
const GEMINI_DELAY_MS = 800;

interface CategorySpec {
  id: string;
  label: string;
  keywords: string[];
  excludeKeywords?: string[];
}

// โหมด default: 5 หมวดวิธีปรุง x 6 เมนู = 30 เมนู
const STYLE_CATEGORIES: CategorySpec[] = [
  {
    id: 'spicy_salad',
    label: 'ยำ/ตำ/แซ่บ',
    keywords: ['ยำ', 'ตำ', 'ลาบ', 'พล่า', 'น้ำตก', 'แจ่ว'],
  },
  {
    id: 'soup_curry',
    label: 'ต้ม/แกง',
    keywords: ['ต้ม', 'แกง', 'ซุป', 'พะโล้', 'ต้มยำ', 'ต้มจืด'],
  },
  {
    id: 'egg_budget',
    label: 'เมนูไข่/ประหยัด',
    keywords: ['ไข่', 'เต้าหู้', 'วุ้นเส้น', 'มาม่า', 'ปลากระป๋อง'],
  },
  {
    id: 'fried_grilled',
    label: 'ทอด/ย่าง',
    keywords: ['ทอด', 'ย่าง', 'อบ', 'ปิ้ง', 'หมูกรอบ', 'หมูแดดเดียว'],
  },
  {
    id: 'stir_fry',
    label: 'ผัด/จานด่วน',
    keywords: ['ผัด', 'กะเพรา', 'กระเพรา', 'ข้าวผัด', 'คั่ว', 'กระเทียม'],
  },
];

// โหมด protein: 6 หมวดวัตถุดิบหลัก x 5 เมนู = 30 เมนู (เรียงหมวดที่หายากขึ้นก่อน)
const PROTEIN_CATEGORIES: CategorySpec[] = [
  {
    id: 'beef',
    label: 'เนื้อวัว',
    keywords: ['เนื้อวัว', 'เนื้อย่าง', 'เนื้อทอด', 'เนื้อผัด', 'เนื้อตุ๋น', 'เนื้อเปื่อย', 'เนื้อแดดเดียว', 'เสือร้องไห้', 'เนื้อสับ', 'เนื้อน่องลาย', 'เนื้อโคขุน', 'เนื้อคั่ว', 'เนื้อกระเทียม', 'เนื้อน้ำมันหอย'],
    excludeKeywords: ['เนื้อหมู', 'เนื้อไก่', 'เนื้อปลา', 'เนื้อมะพร้าว', 'เนื้อปู', 'เนื้อกุ้ง'],
  },
  {
    id: 'fish',
    label: 'ปลา',
    keywords: ['ปลาทู', 'ปลานิล', 'ปลาช่อน', 'ปลาแซลมอน', 'แซลมอน', 'ปลากะพง', 'ปลากระพง', 'ปลาดุก', 'ปลาสลิด', 'ปลาทับทิม', 'ปลากระป๋อง', 'ปลาทอด', 'ปลาคัง', 'ปลาอินทรี', 'ปลาซาบะ', 'ปลาดอลลี่'],
    excludeKeywords: ['ปลาหมึก', 'น้ำปลา', 'ปลาร้า', 'น้ำปลาร้า', 'ทอดน้ำปลา', 'ต้มน้ำปลา', 'ดองน้ำปลา'],
  },
  {
    id: 'shrimp',
    label: 'กุ้ง',
    keywords: ['กุ้ง'],
    excludeKeywords: ['กะปิ', 'กุ้งแห้ง'],
  },
  {
    id: 'egg',
    label: 'ไข่',
    keywords: ['ไข่เจียว', 'ไข่ต้ม', 'ไข่ตุ๋น', 'ไข่ดาว', 'ไข่ข้น', 'ไข่ขยี้', 'ไข่ลูกเขย', 'ไข่พะโล้', 'ไข่ยัดไส้', 'ไข่คั่ว', 'ไข่ระเบิด', 'ไข่กวน', 'ไข่ม้วน', 'ไข่กระทะ', 'ไข่ชะอม', 'ไข่ตุ๋น', 'ไข่ผัด'],
    excludeKeywords: ['ไข่มุก', 'ไข่ปลา', 'พวงไข่', 'ไข่เค็ม', 'ไข่เยี่ยวม้า', 'ไข่กุ้ง', 'ไข่อ่อน'],
  },
  {
    id: 'chicken',
    label: 'ไก่',
    keywords: ['ไก่', 'อกไก่', 'ปีกไก่', 'น่องไก่', 'สะโพกไก่'],
    excludeKeywords: ['ไข่ไก่'],
  },
  {
    id: 'pork',
    label: 'หมู',
    keywords: ['หมู', 'สามชั้น', 'สันคอ', 'สันใน', 'คอหมู', 'ซี่โครงหมู', 'หมูสับ', 'หมูกรอบ', 'หมูยอ'],
  },
];

// โหมด basic: 6 กลุ่มเมนูจานเดียวพื้นฐาน/อาหารตามสั่ง x 5 เมนู = 30 เมนู
const BASIC_ONE_PLATE_CATEGORIES: CategorySpec[] = [
  {
    id: 'noodle_classic',
    label: 'เส้นจานเดียวพื้นฐาน',
    keywords: [
      'ผัดซีอิ๊ว',
      'ผัดซีอิ้ว',
      'ราดหน้า',
      'ผัดไทย',
      'ก๋วยเตี๋ยวคั่ว',
      'คั่วไก่',
      'ผัดมาม่า',
      'มาม่าผัด',
      'ผัดวุ้นเส้น',
      'ผัดขี้เมา',
      'สุกี้',
      'โกยซีหมี่',
      'บะหมี่แห้ง',
    ],
    excludeKeywords: ['ขนมจีน', 'พาสต้า', 'สปาเก็ตตี้'],
  },
  {
    id: 'rice_classic',
    label: 'ข้าวผัด/ข้าวต้ม/ข้าวหน้า',
    keywords: [
      'ข้าวผัด',
      'ข้าวต้ม',
      'โจ๊ก',
      'ข้าวคลุก',
      'ข้าวหมู',
      'ข้าวไก่',
      'ข้าวหน้า',
      'ข้าวอบ',
      'ข้าวไข่',
    ],
    excludeKeywords: ['ข้าวซอย', 'ข้าวเหนียวมะม่วง', 'ข้าวต้มมัด', 'ข้าวหลาม'],
  },
  {
    id: 'soup_veggie_classic',
    label: 'ต้มจืด/ผัดผักพื้นฐาน',
    keywords: [
      'ต้มจืด',
      'แกงจืด',
      'ผัดผักบุ้ง',
      'ผัดคะน้า',
      'ผัดกะหล่ำ',
      'ผัดถั่วงอก',
      'ผัดบวบ',
      'ผัดแตงกวา',
      'ผัดฟักทอง',
      'ผัดดอกกะหล่ำ',
      'ผัดผักรวม',
      'กะหล่ำปลีทอดน้ำปลา',
      'คะน้าหมูกรอบ',
    ],
  },
  {
    id: 'egg_classic',
    label: 'เมนูไข่พื้นฐาน',
    keywords: [
      'ไข่เจียว',
      'ไข่ดาว',
      'ไข่ข้น',
      'ไข่ลูกเขย',
      'ไข่พะโล้',
      'ไข่ตุ๋น',
      'ไข่ยัดไส้',
      'ไข่ขยี้',
      'ไข่คั่ว',
      'ไข่ระเบิด',
      'ไข่กระทะ',
      'ไข่ม้วน',
    ],
    excludeKeywords: ['ไข่มุก', 'ไข่ปลา', 'พวงไข่', 'ไข่เยี่ยวม้า', 'ไข่เค็ม', 'ไข่อ่อน'],
  },
  {
    id: 'fried_classic',
    label: 'ไก่ทอด/หมูทอดพื้นฐาน',
    keywords: [
      'ไก่ทอด',
      'หมูทอด',
      'ปีกไก่ทอด',
      'น่องไก่ทอด',
      'อกไก่ทอด',
      'หมูสามชั้นทอด',
      'ทอดกระเทียม',
      'หมูกระเทียม',
      'ไก่กระเทียม',
      'ปลาทอด',
    ],
    excludeKeywords: ['ยำ', 'น้ำพริก', 'หอยทอด'],
  },
  {
    id: 'stirfry_classic',
    label: 'กะเพรา/ผัดจานเดียวพื้นฐาน',
    keywords: [
      'กะเพรา',
      'กระเพรา',
      'ผัดพริกแกง',
      'ผัดพริกหยวก',
      'ผัดพริกเผา',
      'ผัดน้ำมันหอย',
      'ผัดผงกะหรี่',
      'ผัดขิง',
      'ผัดเปรี้ยวหวาน',
      'คั่วพริกเกลือ',
      'หมูผัด',
      'ไก่ผัด',
    ],
    excludeKeywords: ['พวงไข่', 'ไข่อ่อน'],
  },
];

// คำที่มักบ่งบอกเมนูวัตถุดิบเยอะ/ขั้นตอนซับซ้อน ใช้กรองออกในโหมด simple protein / basic
const COMPLEX_DISH_PATTERNS = [
  /แกงส้ม/,
  /แกงเขียวหวาน/,
  /พะแนง/,
  /มัสมั่น/,
  /แกงเผ็ด/,
  /แกงคั่ว/,
  /แกงไตปลา/,
  /แกงกะหรี่/,
  /ข้าวซอย/,
  /ห่อหมก/,
  /ขนมจีน/,
  /หมูกระทะ/,
  /ชาบู/,
  /จิ้มจุ่ม/,
  /บาร์บีคิว/,
  /พิซซ่า/,
  /เบอร์เกอร์/,
  /พาสต้า/,
  /สปาเก็ตตี้/,
  /เค้ก/,
  /ขนม/,
  /บิงซู/,
  /ชานม/,
  /น้ำจิ้ม/,
  /น้ำพริก/,
];

const EXCLUDE_TITLE_PATTERNS = [
  /\[deleted video\]/i,
  /\[private video\]/i,
  /live/i,
  /vlog/i,
  /q&a/i,
  /รีวิวร้าน/,
  /พาเที่ยว/,
  /แจกของ/,
  /unbox/i,
  /ชานม/,
  /ไข่มุก/,
];

interface FlatVideoEntry {
  id: string;
  title: string;
  url: string;
}

interface SelectedVideo extends FlatVideoEntry {
  category: string;
}

interface FullVideoDetails extends SelectedVideo {
  webpage_url: string;
  thumbnail: string | null;
  duration: number | null;
  description: string;
}

export interface ImportedRecipe {
  title: string;
  normalized_title: string;
  source_type: 'seed';
  category: string;
  prep_time_min: number;
  servings: number;
  estimated_calories_per_serving: number;
  estimated_budget_thb: number;
  equipment_tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  tips: string;
  tags: string[];
  youtube_url: string;
  source_url: string;
  thumbnail_url: string | null;
  source_video_title: string;
  video_duration_sec: number | null;
}

const VALID_ICON_KEYS = new Set<IconKey>([
  'spoon_third',
  'spoon_half',
  'spoon_full',
  'spoon_heaped',
  'hand_palm',
  'hand_fist',
]);

const GEMINI_EXTRACTION_PROMPT = `คุณคือเชฟและผู้เชี่ยวชาญข้อมูลสูตรอาหารของ "เชฟครับ • ChefKub"
หน้าที่ของคุณคือแปลงข้อมูลคลิปทำอาหาร YouTube (ชื่อคลิป + คำอธิบายคลิป) ให้เป็น JSON สูตรอาหารไทยที่ทำตามได้จริงและเข้าใจง่ายที่สุดสำหรับคนทั่วไปและเด็กหอ

กฎเหล็กที่ต้องปฏิบัติตามทุกข้อ:
1. ปรับสัดส่วนวัตถุดิบทั้งหมดให้เป็นปริมาณสำหรับ "1 ที่ (1 คนกิน)" เสมอ (servings = 1)
2. ใช้หน่วยตวงแบบไทยที่ไม่ต้องใช้ตาชั่ง พร้อมระบุปริมาณเทียบโดยประมาณ (~กรัม หรือ ~มล.) ในวงเล็บเสมอ เช่น:
   - เนื้อสัตว์หั่นชิ้น: "ฝ่ามือ (~120 ก.)" → icon_key = "hand_palm", icon_count = 1
   - ผักใบ/ผักรวม/กะเพรา/วุ้นเส้น: "กำมือ (~40 ก.)" → icon_key = "hand_fist", icon_count = 1
   - เครื่องปรุง/ซอส/น้ำมัน/หมูสับ/พริกกระเทียม:
     - 1/3 ช้อน (ปลายช้อน) → unit = "1/3 ช้อนกินข้าว (~5 ก.)" หรือ "(~5 มล.)", amount = 0.33, icon_key = "spoon_third", icon_count = 1
     - ครึ่งช้อน → unit = "ครึ่งช้อนกินข้าว (~7 มล.)", amount = 0.5, icon_key = "spoon_half", icon_count = 1
     - 1–4 ช้อนเต็ม → unit = "ช้อนกินข้าว (~15 มล.)", amount = 1 หรือ 2, icon_key = "spoon_full", icon_count = จำนวนช้อน (1-4)
     - 1 ช้อนพูน → unit = "ช้อนกินข้าวพูน (~20 ก.)", amount = 1, icon_key = "spoon_heaped", icon_count = 1
   - วัตถุดิบที่นับเป็นลูก/ฟอง/ตัว/ชิ้น (เช่น ไข่ไก่ 2 ฟอง, กุ้งสด 5 ตัว) → icon_key = null, icon_count = 0
3. ชื่อเมนู (title) ต้องเป็นชื่ออาหารภาษาไทยที่กระชับ ชัดเจน ตัดชื่อช่อง/คำโฆษณา/อิโมจิ/รหัส EP ออก
4. ถ้า description ไม่มีอัตราส่วนละเอียด ให้ประมาณสัดส่วนมาตรฐานอาหารไทยที่อร่อยจริงสำหรับ 1 ที่ตามชื่อเมนูและวัตถุดิบที่เห็นใน description
5. ระบุ equipment_tags จากรายการนี้เท่านั้นตามที่ต้องใช้จริง: ["กระทะ", "หม้อ", "หม้อทอดไร้น้ำมัน", "หม้อหุงข้าว", "ไมโครเวฟ", "เตาแก๊ส", "เตาย่าง", "ครก"]
6. ระบุ estimated_budget_thb (งบประมาณวัตถุดิบต่อ 1 จานเป็นบาท เช่น 35, 45, 60) และ estimated_calories_per_serving (แคลอรี่ต่อ 1 จาน)
7. ขั้นตอน steps ต้องกระชับ ชัดเจน เรียงเลข "1. ...", "2. ..." ทำตามได้ทันที 4–6 ขั้นตอน
8. ตอบกลับเป็น JSON ที่ตรงตาม Schema เท่านั้น`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveYtDlpBinary(): string {
  const candidates: string[] = [];

  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    candidates.push(
      path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'yt-dlp.exe')
    );

    const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    if (fs.existsSync(packagesDir)) {
      for (const entry of fs.readdirSync(packagesDir)) {
        if (entry.toLowerCase().startsWith('yt-dlp.yt-dlp')) {
          candidates.push(path.join(packagesDir, entry, 'yt-dlp.exe'));
        }
      }
    }
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return 'yt-dlp';
}

function buildDishDedupeKey(rawTitle: string): string {
  let cleaned = rawTitle
    .replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/ep\.?\s*\d+/gi, ' ')
    .replace(
      /(แจกสูตร|สูตรเด็ด|สูตรทำขาย|วิธีทำ|ทำง่ายๆ?|อร่อยมาก|อร่อย|สไตล์|ครัว|เชฟ|กับข้าว|เมนู|ทำกินเอง|เด็กหอ|ทำขาย|สร้างอาชีพ|ฉบับ|เร่งด่วน|ไม่ยาก|หอมๆ|แซ่บๆ|กรอบๆ)/g,
      ' '
    )
    .replace(/[|•\-–—!?:;.,'"/\\0-9]+/g, ' ');

  const normalized = normalizeTitle(cleaned);
  return normalized.slice(0, 18) || normalizeTitle(rawTitle).slice(0, 18);
}

async function fetchFlatPlaylist(
  ytDlpBin: string,
  playlistUrl: string,
  limit = FLAT_PLAYLIST_LIMIT
): Promise<FlatVideoEntry[]> {
  console.log(`[1/5] Fetching up to ${limit} videos via yt-dlp --flat-playlist...`);

  const { stdout } = await execFileAsync(
    ytDlpBin,
    [
      '--flat-playlist',
      '--playlist-end',
      String(limit),
      '--dump-json',
      '--no-warnings',
      '--ignore-errors',
      playlistUrl,
    ],
    {
      maxBuffer: 50 * 1024 * 1024,
      windowsHide: true,
    }
  );

  const entries: FlatVideoEntry[] = [];
  const seenIds = new Set<string>();

  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;

    try {
      const parsed = JSON.parse(trimmed) as {
        id?: string;
        title?: string;
        url?: string;
        webpage_url?: string;
      };

      const id = parsed.id?.trim();
      const title = parsed.title?.trim();
      if (!id || !title || seenIds.has(id)) continue;
      if (EXCLUDE_TITLE_PATTERNS.some((pattern) => pattern.test(title))) continue;

      const url =
        parsed.webpage_url?.startsWith('http')
          ? parsed.webpage_url
          : parsed.url?.startsWith('http')
            ? parsed.url
            : `https://www.youtube.com/watch?v=${id}`;

      seenIds.add(id);
      entries.push({ id, title, url });
    } catch {
      // Skip malformed line
    }
  }

  console.log(`      Found ${entries.length} valid videos in playlist.`);
  return entries;
}

function loadExistingExclusions(excludeFiles: string[]): {
  excludedVideoIds: Set<string>;
  excludedDishKeys: Set<string>;
} {
  const excludedVideoIds = new Set<string>();
  const excludedDishKeys = new Set<string>();

  for (const filePath of excludeFiles) {
    if (!fs.existsSync(filePath)) continue;
    try {
      const items = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Array<{
        title?: string;
        source_video_title?: string;
        youtube_url?: string;
        source_url?: string;
      }>;
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        const url = item.youtube_url || item.source_url || '';
        const match = url.match(/[?&]v=([^&]+)/);
        if (match?.[1]) excludedVideoIds.add(match[1]);
        if (item.title) {
          const key = buildDishDedupeKey(item.title);
          if (key.length >= 3) excludedDishKeys.add(key);
        }
        if (item.source_video_title) {
          const key = buildDishDedupeKey(item.source_video_title);
          if (key.length >= 3) excludedDishKeys.add(key);
        }
      }
    } catch {
      // Ignore invalid exclusion file
    }
  }

  return { excludedVideoIds, excludedDishKeys };
}

function matchesCategory(title: string, cat: CategorySpec): boolean {
  const lowerTitle = title.toLowerCase();
  if (cat.excludeKeywords?.some((ex) => lowerTitle.includes(ex))) {
    return false;
  }
  return cat.keywords.some((kw) => lowerTitle.includes(kw));
}

function selectDiverseVideos(
  entries: FlatVideoEntry[],
  categories: CategorySpec[],
  perCategory = PER_CATEGORY_TARGET,
  options?: {
    simpleOnly?: boolean;
    excludedVideoIds?: Set<string>;
    excludedDishKeys?: Set<string>;
  }
): SelectedVideo[] {
  console.log(
    `[2/5] Selecting ${categories.length * perCategory} diverse recipes (${perCategory} per category x ${categories.length} categories)...`
  );

  const selectedByCat = new Map<string, SelectedVideo[]>();
  for (const cat of categories) {
    selectedByCat.set(cat.id, []);
  }

  const usedIds = new Set<string>(options?.excludedVideoIds ?? []);
  const usedDishKeys = new Set<string>(options?.excludedDishKeys ?? []);

  // Pass 1: คัดเมนูง่ายๆ (กรองเมนูซับซ้อนออกหาก simpleOnly=true) และกันชื่อซ้ำ
  for (const cat of categories) {
    const bucket = selectedByCat.get(cat.id)!;

    for (const entry of entries) {
      if (bucket.length >= perCategory) break;
      if (usedIds.has(entry.id)) continue;
      if (
        options?.simpleOnly &&
        COMPLEX_DISH_PATTERNS.some((pattern) => pattern.test(entry.title))
      ) {
        continue;
      }

      if (!matchesCategory(entry.title, cat)) continue;

      const dishKey = buildDishDedupeKey(entry.title);
      if (dishKey.length >= 3 && usedDishKeys.has(dishKey)) continue;

      usedIds.add(entry.id);
      if (dishKey.length >= 3) usedDishKeys.add(dishKey);
      bucket.push({ ...entry, category: cat.label });
    }
  }

  // Pass 2: ถ้าหมวดใดยังไม่ครบโควตา ผ่อนปรนตัวกรองความซับซ้อนเล็กน้อย (แต่ยังกัน video ID + ชื่อซ้ำกับ batch ก่อน)
  for (const cat of categories) {
    const bucket = selectedByCat.get(cat.id)!;
    if (bucket.length >= perCategory) continue;

    for (const entry of entries) {
      if (bucket.length >= perCategory) break;
      if (usedIds.has(entry.id)) continue;
      if (!matchesCategory(entry.title, cat)) continue;

      usedIds.add(entry.id);
      bucket.push({ ...entry, category: cat.label });
    }
  }

  const result: SelectedVideo[] = [];
  for (const cat of categories) {
    const bucket = selectedByCat.get(cat.id)!;
    console.log(`      - ${cat.label}: ${bucket.length}/${perCategory} videos`);
    result.push(...bucket);
  }

  console.log(`      Total selected: ${result.length} videos.`);
  return result;
}

async function fetchVideoDetails(
  ytDlpBin: string,
  selected: SelectedVideo[],
  delayMs = VIDEO_FETCH_DELAY_MS
): Promise<FullVideoDetails[]> {
  console.log(
    `[3/5] Fetching full metadata for ${selected.length} selected videos (delay ${delayMs}ms)...`
  );

  const details: FullVideoDetails[] = [];

  for (let i = 0; i < selected.length; i++) {
    const video = selected[i];
    console.log(
      `      (${i + 1}/${selected.length}) [${video.category}] ${video.title.slice(0, 65)}`
    );

    try {
      const { stdout } = await execFileAsync(
        ytDlpBin,
        [
          '--skip-download',
          '--dump-json',
          '--no-warnings',
          '--no-playlist',
          video.url,
        ],
        {
          maxBuffer: 20 * 1024 * 1024,
          windowsHide: true,
        }
      );

      const jsonLine = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.startsWith('{'));

      if (!jsonLine) {
        console.warn(`      ! Empty JSON output for ${video.url}, skipping.`);
        continue;
      }

      const parsed = JSON.parse(jsonLine) as {
        title?: string;
        webpage_url?: string;
        thumbnail?: string;
        duration?: number;
        description?: string;
      };

      details.push({
        ...video,
        title: parsed.title?.trim() || video.title,
        webpage_url: parsed.webpage_url?.trim() || video.url,
        thumbnail: parsed.thumbnail?.trim() || null,
        duration:
          typeof parsed.duration === 'number' && Number.isFinite(parsed.duration)
            ? Math.round(parsed.duration)
            : null,
        description: (parsed.description || '').trim(),
      });
    } catch (error) {
      console.warn(
        `      ! Failed to fetch details for ${video.url}:`,
        error instanceof Error ? error.message : String(error)
      );
    }

    if (i < selected.length - 1) {
      await sleep(delayMs);
    }
  }

  console.log(`      Successfully fetched details for ${details.length} videos.`);
  return details;
}

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 4): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('fetch failed');
      if (!isTransient || attempt === maxRetries) {
        throw error;
      }
      const backoffMs = 2000 * Math.pow(2, attempt);
      console.warn(
        `      ! Gemini transient error (attempt ${attempt + 1}/${maxRetries}), retrying in ${backoffMs}ms...`
      );
      await sleep(backoffMs);
    }
  }
  throw lastError;
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

async function convertVideoToRecipe(
  video: FullVideoDetails,
  options?: { simpleMode?: boolean }
): Promise<ImportedRecipe> {
  const trimmedDescription = video.description.slice(0, 3500);
  const durationMin = video.duration ? Math.max(1, Math.round(video.duration / 60)) : null;

  const simpleInstruction = options?.simpleMode
    ? '\nเน้นความเรียบง่าย: ปรับสูตรให้ใช้วัตถุดิบและเครื่องปรุงไม่เยอะ (แนะนำรวมไม่เกิน 7-9 อย่างที่หาซื้อง่าย) ตัดเครื่องเคียงหรือของตกแต่งจุกจิกออกได้แต่ยังอร่อยครบเครื่อง'
    : '';

  const prompt = `หมวดหมู่เป้าหมาย: ${video.category}
ชื่อคลิป YouTube: ${video.title}
ความยาวคลิป: ${durationMin ? `${durationMin} นาที` : 'ไม่ระบุ'}
คำอธิบายคลิป (Description):
${trimmedDescription || '(ไม่มีคำอธิบายคลิป ให้สร้างสูตรอาหารไทยมาตรฐานที่อร่อยจริงสำหรับ 1 ที่ตามชื่อคลิป)'}${simpleInstruction}

กรุณาแปลงข้อมูลนี้เป็น JSON สูตรอาหารสำหรับ 1 ที่ตาม Schema ที่กำหนด`;

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: GEMINI_EXTRACTION_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            prep_time_min: { type: Type.INTEGER },
            servings: { type: Type.INTEGER },
            estimated_calories_per_serving: { type: Type.INTEGER },
            estimated_budget_thb: { type: Type.INTEGER },
            equipment_tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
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
  if (!rawText) {
    throw new Error('Gemini returned empty response');
  }

  const parsed = JSON.parse(extractJsonText(rawText)) as {
    title?: string;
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

  const title = parsed.title?.trim() || video.title;
  const ingredients: Ingredient[] = Array.isArray(parsed.ingredients)
    ? parsed.ingredients
        .filter((i) => i && typeof i.name === 'string' && i.name.trim().length > 0)
        .map((i) => {
          const rawKey = typeof i.icon_key === 'string' ? i.icon_key.trim() : null;
          const validKey =
            rawKey && VALID_ICON_KEYS.has(rawKey as IconKey)
              ? (rawKey as IconKey)
              : null;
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
    ? parsed.steps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim())
    : [];

  const equipmentTags = Array.isArray(parsed.equipment_tags)
    ? parsed.equipment_tags
        .filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
        .map((e) => e.trim())
    : ['กระทะ'];

  const rawTags = Array.isArray(parsed.tags)
    ? parsed.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    : [];
  const tags = Array.from(new Set([video.category, ...equipmentTags, ...rawTags]));

  if (ingredients.length === 0 || steps.length === 0) {
    throw new Error('Incomplete recipe ingredients or steps');
  }

  return {
    title,
    normalized_title: normalizeTitle(title) || title.toLowerCase(),
    source_type: 'seed',
    category: video.category,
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
        : 380,
    estimated_budget_thb:
      typeof parsed.estimated_budget_thb === 'number' &&
      Number.isFinite(parsed.estimated_budget_thb) &&
      parsed.estimated_budget_thb > 0
        ? Math.round(parsed.estimated_budget_thb)
        : 50,
    equipment_tags: equipmentTags,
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

export async function upsertRecipesToSupabase(
  recipes: ImportedRecipe[]
): Promise<{ insertedOrUpdated: number; skippedByUrl: number }> {
  console.log(`[5/5] Upserting ${recipes.length} recipes to Supabase (deduplicating by youtube_url)...`);

  // ดึง source_url และ normalized_title ที่มีอยู่แล้วใน DB เพื่อกันซ้ำ
  const { data: existingRows, error: fetchError } = await supabase
    .from('recipes')
    .select('id, source_url, normalized_title');

  if (fetchError) {
    throw new Error(`Failed to fetch existing recipes: ${fetchError.message}`);
  }

  const existingUrls = new Set<string>();
  const existingTitles = new Map<string, string>();
  for (const row of existingRows ?? []) {
    if (typeof row.source_url === 'string' && row.source_url.trim()) {
      existingUrls.add(row.source_url.trim());
    }
    if (typeof row.normalized_title === 'string' && row.normalized_title.trim()) {
      existingTitles.set(row.normalized_title.trim(), row.id);
    }
  }

  const toUpsert: ImportedRecipe[] = [];
  let skippedByUrl = 0;

  for (const recipe of recipes) {
    const url = (recipe.youtube_url || recipe.source_url || '').trim();
    if (url && existingUrls.has(url)) {
      skippedByUrl++;
      continue;
    }

    // ถ้า normalized_title ซ้ำกับเมนูอื่นที่มี youtube_url คนละคลิป ให้ต่อท้ายหมวด/รหัสสั้นเพื่อให้เก็บได้ทั้งคู่
    let uniqueNorm = recipe.normalized_title;
    if (existingTitles.has(uniqueNorm)) {
      const videoIdMatch = url.match(/[?&]v=([^&]+)/);
      const suffix = videoIdMatch?.[1]?.slice(0, 4).toLowerCase() || 'yt';
      uniqueNorm = `${uniqueNorm}_${suffix}`;
    }

    existingUrls.add(url);
    existingTitles.set(uniqueNorm, 'pending');
    toUpsert.push({
      ...recipe,
      normalized_title: uniqueNorm,
    });
  }

  if (toUpsert.length === 0) {
    console.log(`      All recipes already exist by youtube_url (skipped: ${skippedByUrl}).`);
    return { insertedOrUpdated: 0, skippedByUrl };
  }

  const fullPayload = toUpsert.map((r) => ({
    title: r.title,
    normalized_title: r.normalized_title,
    source_type: r.source_type,
    source_url: r.youtube_url || r.source_url,
    thumbnail_url: r.thumbnail_url,
    category: r.category,
    estimated_budget_thb: r.estimated_budget_thb,
    prep_time_min: r.prep_time_min,
    servings: r.servings,
    estimated_calories_per_serving: r.estimated_calories_per_serving,
    equipment_tags: r.equipment_tags,
    ingredients: r.ingredients,
    steps: r.steps,
    tips: r.tips,
    tags: r.tags,
  }));

  const { data, error } = await supabase
    .from('recipes')
    .upsert(fullPayload, { onConflict: 'normalized_title' })
    .select('id, title, source_url');

  if (error) {
    // Fallback หากตารางบน Supabase ยังไม่ได้เพิ่มคอลัมน์ thumbnail_url / category / estimated_budget_thb
    if (
      error.message.includes('thumbnail_url') ||
      error.message.includes('category') ||
      error.message.includes('estimated_budget_thb')
    ) {
      console.warn(
        '      ! Extra columns (thumbnail_url/category/estimated_budget_thb) not found in Supabase yet; falling back to core columns.'
      );
      const corePayload = fullPayload.map(
        ({ thumbnail_url: _t, category: _c, estimated_budget_thb: _b, ...rest }) => rest
      );
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('recipes')
        .upsert(corePayload, { onConflict: 'normalized_title' })
        .select('id, title, source_url');

      if (fallbackError) {
        throw new Error(`Supabase upsert failed: ${fallbackError.message}`);
      }
      console.log(
        `      Upserted ${fallbackData?.length ?? 0} recipes (skipped ${skippedByUrl} duplicate youtube_url).`
      );
      return {
        insertedOrUpdated: fallbackData?.length ?? 0,
        skippedByUrl,
      };
    }

    throw new Error(`Supabase upsert failed: ${error.message}`);
  }

  console.log(
    `      Upserted ${data?.length ?? 0} recipes (skipped ${skippedByUrl} duplicate youtube_url).`
  );
  return {
    insertedOrUpdated: data?.length ?? 0,
    skippedByUrl,
  };
}

function parseArgs(argv: string[]) {
  let playlistUrl = DEFAULT_PLAYLIST_URL;
  let outputPath = DEFAULT_OUTPUT_PATH;
  let shouldUpsert = false;
  let upsertOnly = false;
  let mode: 'style' | 'protein' | 'basic' = 'style';
  let perCategory = PER_CATEGORY_TARGET;
  let flatLimit = FLAT_PLAYLIST_LIMIT;
  const excludeFiles: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--playlist' && argv[i + 1]) {
      playlistUrl = argv[++i];
    } else if (arg === '--out' && argv[i + 1]) {
      outputPath = path.resolve(process.cwd(), argv[++i]);
    } else if (arg === '--upsert') {
      shouldUpsert = true;
    } else if (arg === '--upsert-only') {
      upsertOnly = true;
    } else if (arg === '--mode' && argv[i + 1]) {
      const m = argv[++i];
      if (m === 'protein' || m === 'style' || m === 'basic') mode = m;
    } else if (arg === '--per-category' && argv[i + 1]) {
      perCategory = Math.max(1, Number(argv[++i]) || PER_CATEGORY_TARGET);
    } else if (arg === '--flat-limit' && argv[i + 1]) {
      flatLimit = Math.max(30, Number(argv[++i]) || FLAT_PLAYLIST_LIMIT);
    } else if (arg === '--exclude-from' && argv[i + 1]) {
      excludeFiles.push(path.resolve(process.cwd(), argv[++i]));
    }
  }

  return {
    playlistUrl,
    outputPath,
    shouldUpsert,
    upsertOnly,
    mode,
    perCategory,
    flatLimit,
    excludeFiles,
  };
}

async function main(): Promise<void> {
  const {
    playlistUrl,
    outputPath,
    shouldUpsert,
    upsertOnly,
    mode,
    perCategory,
    flatLimit,
    excludeFiles,
  } = parseArgs(process.argv.slice(2));

  if (upsertOnly) {
    if (!fs.existsSync(outputPath)) {
      throw new Error(`Batch JSON file not found: ${outputPath}`);
    }
    const recipes = JSON.parse(fs.readFileSync(outputPath, 'utf-8')) as ImportedRecipe[];
    await upsertRecipesToSupabase(recipes);
    return;
  }

  const categories =
    mode === 'protein'
      ? PROTEIN_CATEGORIES
      : mode === 'basic'
        ? BASIC_ONE_PLATE_CATEGORIES
        : STYLE_CATEGORIES;
  const isSimpleMode = mode === 'protein' || mode === 'basic';
  const { excludedVideoIds, excludedDishKeys } = loadExistingExclusions(excludeFiles);

  const ytDlpBin = resolveYtDlpBinary();
  console.log(`Using yt-dlp binary: ${ytDlpBin}`);
  console.log(`Mode:         ${mode} (${categories.length} categories x ${perCategory})`);
  console.log(`Playlist URL: ${playlistUrl}`);
  console.log(`Output file:  ${outputPath}`);
  if (excludedVideoIds.size > 0) {
    console.log(`Excluding:    ${excludedVideoIds.size} existing videos from previous batches`);
  }

  // Step 1: Fast flat playlist
  const flatEntries = await fetchFlatPlaylist(ytDlpBin, playlistUrl, flatLimit);
  if (flatEntries.length === 0) {
    throw new Error('No videos found in playlist.');
  }

  // Step 2: Select diverse videos
  const selected = selectDiverseVideos(flatEntries, categories, perCategory, {
    simpleOnly: isSimpleMode,
    excludedVideoIds,
    excludedDishKeys,
  });
  if (selected.length === 0) {
    throw new Error('No videos matched the target categories.');
  }

  // Step 3: Fetch full metadata for selected videos
  const fullDetails = await fetchVideoDetails(ytDlpBin, selected, VIDEO_FETCH_DELAY_MS);

  // Step 4: Convert via Gemini to structured JSON
  console.log(
    `[4/5] Converting ${fullDetails.length} videos into structured recipes with ${env.GEMINI_MODEL}...`
  );

  const importedRecipes: ImportedRecipe[] = [];
  const usedNormTitles = new Set<string>();

  for (let i = 0; i < fullDetails.length; i++) {
    const video = fullDetails[i];
    console.log(
      `      (${i + 1}/${fullDetails.length}) Converting [${video.category}] ${video.title.slice(0, 60)}`
    );

    try {
      const recipe = await convertVideoToRecipe(video, {
        simpleMode: isSimpleMode,
      });
      if (usedNormTitles.has(recipe.normalized_title)) {
        recipe.normalized_title = `${recipe.normalized_title}_${video.id.slice(0, 4).toLowerCase()}`;
      }
      usedNormTitles.add(recipe.normalized_title);
      importedRecipes.push(recipe);

      // Save checkpoint after every recipe so partial progress is never lost
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, JSON.stringify(importedRecipes, null, 2), 'utf-8');
    } catch (error) {
      console.warn(
        `      ! Failed to convert "${video.title}":`,
        error instanceof Error ? error.message : String(error)
      );
    }

    if (i < fullDetails.length - 1) {
      await sleep(GEMINI_DELAY_MS);
    }
  }

  console.log(`\nSaved ${importedRecipes.length} recipes to: ${outputPath}`);

  const summary = new Map<string, number>();
  for (const r of importedRecipes) {
    summary.set(r.category, (summary.get(r.category) || 0) + 1);
  }
  console.log('Category breakdown:');
  for (const [cat, count] of summary.entries()) {
    console.log(`  - ${cat}: ${count}`);
  }

  // Step 5: Optional upsert (by default waits for user review of recipes_batch_1.json)
  if (shouldUpsert) {
    await upsertRecipesToSupabase(importedRecipes);
  } else {
    console.log(
      '\nReview recipes_batch_1.json first, then run "npm run import:yt:upsert" to upsert into Supabase!'
    );
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Import failed:', err);
    process.exit(1);
  });
}
