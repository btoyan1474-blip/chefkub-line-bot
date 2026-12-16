import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import {
  EQUIPMENT_OPTIONS,
  EquipmentKey,
  GeneratedRecipe,
  Ingredient,
  RecipeRecord,
  SearchLogInput,
} from '../types/recipe';

export const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY);

const FILLER_PATTERNS = [
  /ขอสูตรทำ/g,
  /ขอสูตร/g,
  /สูตรทำ/g,
  /สูตรอาหาร/g,
  /สูตร/g,
  /วิธีทำ/g,
  /ทำยังไง/g,
  /ทำอย่างไร/g,
  /เมนู/g,
  /ครับ/g,
  /ค่ะ/g,
  /คะ/g,
  /หน่อย/g,
  /จ้า/g,
  /นะ/g,
];

const THAI_SPELLING_NORMALIZATIONS: Array<[RegExp, string]> = [
  [/กระเพรา/g, 'กะเพรา'],
  [/กะเทียม/g, 'กระเทียม'],
  [/ซีอิ้ว/g, 'ซีอิ๊ว'],
  [/พริกไท(?!ย)/g, 'พริกไทย'],
  [/สุกี(?!้)/g, 'สุกี้'],
  [/เยี่ยวมา(?!้)/g, 'เยี่ยวม้า'],
];

const thaiSegmenter = new Intl.Segmenter('th', { granularity: 'word' });

export function normalizeTitle(input: string): string {
  let result = input.trim().toLowerCase();
  for (const [pattern, replacement] of THAI_SPELLING_NORMALIZATIONS) {
    result = result.replace(pattern, replacement);
  }
  for (const pattern of FILLER_PATTERNS) {
    result = result.replace(pattern, '');
  }
  return result.replace(/[\s,.\-!?'"()]+/g, '');
}

function segmentThaiKeywords(input: string): string[] {
  let cleaned = input.trim().toLowerCase();
  for (const [pattern, replacement] of THAI_SPELLING_NORMALIZATIONS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  for (const pattern of FILLER_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  const tokens: string[] = [];
  for (const segment of thaiSegmenter.segment(cleaned)) {
    if (!segment.isWordLike) continue;
    const word = segment.segment.trim();
    if (word.length >= 2) {
      tokens.push(word);
    }
  }
  return Array.from(new Set(tokens));
}

export interface RecipeSearchResult {
  exactMatch: RecipeRecord | null;
  matches: RecipeRecord[];
}

export async function searchCachedRecipes(
  query: string,
  limit = 5
): Promise<RecipeSearchResult> {
  const normalizedQuery = normalizeTitle(query);
  if (!normalizedQuery) {
    return { exactMatch: null, matches: [] };
  }

  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .order('search_count', { ascending: false })
    .limit(500);

  if (error || !data) {
    console.error('Error searching cached recipes:', error);
    return { exactMatch: null, matches: [] };
  }

  const allRecipes = data as RecipeRecord[];
  const queryTokens = segmentThaiKeywords(query);

  let exactMatch: RecipeRecord | null = null;
  const scored: Array<{ recipe: RecipeRecord; score: number }> = [];

  for (const recipe of allRecipes) {
    const normTitle = normalizeTitle(recipe.normalized_title || recipe.title);
    const normFullTitle = normalizeTitle(recipe.title);

    if (normTitle === normalizedQuery || normFullTitle === normalizedQuery) {
      exactMatch = recipe;
      scored.push({ recipe, score: 100 });
      continue;
    }

    // Direct substring match (e.g. "กะเพรา" inside "กะเพราหมูสับ", "หมูกระเทียม" inside "หมูกระเทียมไข่ขยี้")
    if (
      normalizedQuery.length >= 2 &&
      (normTitle.includes(normalizedQuery) || normFullTitle.includes(normalizedQuery))
    ) {
      scored.push({ recipe, score: 80 });
      continue;
    }

    // Multi-keyword match (e.g. "หมูกระเทียม" -> ["หมู", "กระเทียม"] matches "หมูนุ่มผัดกระเทียม")
    if (queryTokens.length >= 2) {
      const combinedTarget = `${normTitle} ${normFullTitle}`;
      const allTokensMatched = queryTokens.every((token) =>
        combinedTarget.includes(token)
      );
      if (allTokensMatched) {
        scored.push({ recipe, score: 70 });
      }
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.recipe.source_type !== b.recipe.source_type) {
      return a.recipe.source_type === 'seed' ? -1 : 1;
    }
    return (b.recipe.search_count || 0) - (a.recipe.search_count || 0);
  });

  return {
    exactMatch,
    matches: scored.slice(0, limit).map((item) => item.recipe),
  };
}

export function isIngredientListQuery(text: string): boolean {
  const trimmed = text.trim();
  if (/(ทำไรดี|ทำอะไรดี|มีวัตถุดิบ|ในตู้เย็นมี|เหลือ|มี\s+|^มี[ก-๛])/.test(trimmed)) {
    return true;
  }
  if (/[,、\n]/.test(trimmed)) {
    return true;
  }
  const spaceTokens = trimmed.split(/\s+/).filter(Boolean);
  return spaceTokens.length >= 3;
}

export async function findCachedRecipe(query: string): Promise<RecipeRecord | null> {
  const normalized = normalizeTitle(query);
  if (!normalized) return null;

  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .eq('normalized_title', normalized)
    .maybeSingle();

  if (error) {
    console.error('Error searching cached recipe:', error);
    return null;
  }

  return (data as RecipeRecord | null) ?? null;
}

export async function getRecipeById(recipeId: string): Promise<RecipeRecord | null> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .eq('id', recipeId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching recipe by id:', error);
    return null;
  }

  return (data as RecipeRecord | null) ?? null;
}

export async function incrementSearchCount(
  recipeId: string,
  currentCount: number
): Promise<void> {
  const { error } = await supabase
    .from('recipes')
    .update({ search_count: (currentCount || 0) + 1 })
    .eq('id', recipeId);

  if (error) {
    console.error('Error incrementing search_count:', error);
  }
}

export async function saveCachedRecipe(
  recipe: GeneratedRecipe
): Promise<RecipeRecord> {
  const normalized = normalizeTitle(recipe.title) || recipe.title.trim().toLowerCase();

  // Check if a recipe with this normalized_title already exists
  const existing = await findCachedRecipe(normalized);
  if (existing) {
    await incrementSearchCount(existing.id, existing.search_count);
    return {
      ...existing,
      search_count: existing.search_count + 1,
    };
  }

  const { data, error } = await supabase
    .from('recipes')
    .insert({
      title: recipe.title,
      normalized_title: normalized,
      source_type: 'ai_cached',
      prep_time_min: recipe.prep_time_min,
      servings: recipe.servings,
      estimated_calories_per_serving: recipe.estimated_calories_per_serving ?? null,
      ingredients: recipe.ingredients,
      steps: recipe.steps,
      tips: recipe.tips || null,
      tags: recipe.tags,
      search_count: 1,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Failed to save recipe to Supabase: ${error?.message ?? 'unknown error'}`);
  }

  return data as RecipeRecord;
}

export function roundReadableAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 100) {
    return Math.round(value / 5) * 5;
  }
  if (value >= 10) {
    return Math.round(value);
  }
  // Keep common 1/3 and 2/3 culinary fractions clean (e.g., 0.33, 0.67)
  const fractional = value % 1;
  if (Math.abs(fractional - 1 / 3) < 0.04) {
    return Number((Math.floor(value) + 0.33).toFixed(2));
  }
  if (Math.abs(fractional - 2 / 3) < 0.04) {
    return Number((Math.floor(value) + 0.67).toFixed(2));
  }
  // Round to nearest 0.25 for other small culinary measurements (e.g. 0.25, 0.5, 0.75, 1, 1.5)
  const quarterRounded = Math.round(value * 4) / 4;
  return quarterRounded > 0 ? quarterRounded : Number(value.toFixed(2));
}

export function formatAmount(amount: number): string {
  const rounded = roundReadableAmount(amount);
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return String(Number(rounded.toFixed(2)));
}

export function scaleRecipe(
  recipe: RecipeRecord,
  targetServings: number
): RecipeRecord {
  const safeBase = recipe.servings > 0 ? recipe.servings : 1;
  const safeTarget = Math.max(1, Math.min(20, Math.round(targetServings)));
  const ratio = safeTarget / safeBase;

  const scaledIngredients: Ingredient[] = (recipe.ingredients || []).map((item) => ({
    ...item,
    amount: roundReadableAmount(item.amount * ratio),
  }));

  return {
    ...recipe,
    servings: safeTarget,
    ingredients: scaledIngredients,
  };
}

const AWAITING_INGREDIENTS_SENTINEL = '__AWAITING_INGREDIENTS__';
const INGREDIENT_SESSION_PREFIX = '__SESSION__:';
const INGREDIENT_MEMORY_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface IngredientSession {
  ingredients: string;
  expiresAt: number;
  excludedTitles: string[];
}

const awaitingMemoryFallback = new Set<string>();
const sessionMemoryCache = new Map<string, IngredientSession>();

function isInternalMarker(item: string): boolean {
  return (
    item === AWAITING_INGREDIENTS_SENTINEL ||
    item.startsWith(INGREDIENT_SESSION_PREFIX)
  );
}

export async function getPendingIngredients(lineUserId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('users')
    .select('pending_ingredients')
    .eq('line_user_id', lineUserId)
    .maybeSingle();

  if (error) {
    console.error('Error getting pending_ingredients:', error);
    return [];
  }

  const raw = data?.pending_ingredients;
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is string =>
      typeof item === 'string' &&
      item.trim().length > 0 &&
      !isInternalMarker(item)
  );
}

export async function getIngredientSession(
  lineUserId: string
): Promise<IngredientSession | null> {
  const now = Date.now();
  const cached = sessionMemoryCache.get(lineUserId);
  if (cached) {
    if (cached.expiresAt > now) {
      return cached;
    }
    sessionMemoryCache.delete(lineUserId);
  }

  const { data, error } = await supabase
    .from('users')
    .select('pending_ingredients')
    .eq('line_user_id', lineUserId)
    .maybeSingle();

  if (error) {
    console.error('Error getting ingredient session:', error);
    return null;
  }

  const raw = data?.pending_ingredients;
  if (!Array.isArray(raw)) return null;

  const marker = raw.find(
    (item): item is string =>
      typeof item === 'string' && item.startsWith(INGREDIENT_SESSION_PREFIX)
  );
  if (!marker) return null;

  try {
    const parsed = JSON.parse(
      marker.slice(INGREDIENT_SESSION_PREFIX.length)
    ) as Partial<IngredientSession>;
    if (
      typeof parsed.ingredients === 'string' &&
      parsed.ingredients.trim().length > 0 &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > now
    ) {
      const session: IngredientSession = {
        ingredients: parsed.ingredients.trim(),
        expiresAt: parsed.expiresAt,
        excludedTitles: Array.isArray(parsed.excludedTitles)
          ? parsed.excludedTitles.filter((t): t is string => typeof t === 'string')
          : [],
      };
      sessionMemoryCache.set(lineUserId, session);
      return session;
    }
  } catch {
    // Ignore malformed session marker
  }

  return null;
}

export async function saveIngredientSession(
  lineUserId: string,
  ingredients: string,
  excludedTitles: string[] = []
): Promise<IngredientSession> {
  const uniqueExcluded = Array.from(
    new Set(excludedTitles.map((t) => t.trim()).filter(Boolean))
  ).slice(-15);

  const session: IngredientSession = {
    ingredients: ingredients.trim(),
    expiresAt: Date.now() + INGREDIENT_MEMORY_TTL_MS,
    excludedTitles: uniqueExcluded,
  };

  awaitingMemoryFallback.delete(lineUserId);
  sessionMemoryCache.set(lineUserId, session);

  await setPendingIngredients(lineUserId, [
    `${INGREDIENT_SESSION_PREFIX}${JSON.stringify(session)}`,
  ]);

  return session;
}

export async function clearIngredientSession(lineUserId: string): Promise<void> {
  sessionMemoryCache.delete(lineUserId);
  awaitingMemoryFallback.delete(lineUserId);
  await setPendingIngredients(lineUserId, []);
}

export async function isAwaitingIngredients(lineUserId: string): Promise<boolean> {
  if (awaitingMemoryFallback.has(lineUserId)) {
    return true;
  }

  const { data, error } = await supabase
    .from('users')
    .select('pending_ingredients')
    .eq('line_user_id', lineUserId)
    .maybeSingle();

  if (error) {
    console.error('Error checking awaiting_ingredients:', error);
    return false;
  }

  const raw = data?.pending_ingredients;
  return Array.isArray(raw) && raw.includes(AWAITING_INGREDIENTS_SENTINEL);
}

export async function setAwaitingIngredients(
  lineUserId: string,
  awaiting: boolean
): Promise<void> {
  if (awaiting) {
    sessionMemoryCache.delete(lineUserId);
    awaitingMemoryFallback.add(lineUserId);
    await setPendingIngredients(lineUserId, [AWAITING_INGREDIENTS_SENTINEL]);
  } else {
    awaitingMemoryFallback.delete(lineUserId);
    // Preserve active 2-hour session if present; only clear if currently awaiting
    const existing = await isAwaitingIngredients(lineUserId);
    if (existing) {
      await setPendingIngredients(lineUserId, []);
    }
  }
}

export async function setPendingIngredients(
  lineUserId: string,
  ingredients: string[]
): Promise<void> {
  if (!ingredients.includes(AWAITING_INGREDIENTS_SENTINEL)) {
    awaitingMemoryFallback.delete(lineUserId);
  }
  if (!ingredients.some((i) => i.startsWith(INGREDIENT_SESSION_PREFIX))) {
    sessionMemoryCache.delete(lineUserId);
  }

  const { error } = await supabase
    .from('users')
    .upsert(
      {
        line_user_id: lineUserId,
        pending_ingredients: ingredients,
      },
      { onConflict: 'line_user_id' }
    );

  if (error) {
    console.error('Error setting pending_ingredients:', error);
  }
}

export async function clearPendingIngredients(lineUserId: string): Promise<void> {
  awaitingMemoryFallback.delete(lineUserId);
  sessionMemoryCache.delete(lineUserId);
  await setPendingIngredients(lineUserId, []);
}

const VALID_EQUIPMENT_KEYS = new Set<string>(EQUIPMENT_OPTIONS.map((o) => o.key));

const EQUIPMENT_TAG_ALIASES: Record<EquipmentKey, string[]> = {
  electric_pan: ['กระทะ', 'กระทะไฟฟ้า', 'ผัด', 'ทอด'],
  gas_stove: ['กระทะ', 'หม้อ', 'เตาแก๊ส', 'ผัด', 'ทอด', 'ต้ม', 'แกง'],
  rice_cooker: ['หม้อหุงข้าว', 'หุง', 'ต้ม', 'นึ่ง'],
  microwave: ['ไมโครเวฟ', 'เวฟ'],
  air_fryer: ['หม้อทอด', 'หม้อทอดไร้น้ำมัน', 'อบ', 'airfryer'],
};

export function isEquipmentKey(value: string): value is EquipmentKey {
  return VALID_EQUIPMENT_KEYS.has(value);
}

export function formatEquipmentNames(equipment: EquipmentKey[]): string[] {
  const labelMap = new Map(EQUIPMENT_OPTIONS.map((o) => [o.key, o.thaiName]));
  return equipment
    .map((key) => labelMap.get(key))
    .filter((name): name is string => Boolean(name));
}

export async function getUserEquipment(lineUserId: string): Promise<EquipmentKey[]> {
  const { data, error } = await supabase
    .from('users')
    .select('equipment')
    .eq('line_user_id', lineUserId)
    .maybeSingle();

  if (error) {
    console.error('Error getting user equipment:', error);
    return [];
  }

  const raw = data?.equipment;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is EquipmentKey => typeof item === 'string' && isEquipmentKey(item));
}

export async function setUserEquipment(
  lineUserId: string,
  equipment: EquipmentKey[]
): Promise<void> {
  const unique = Array.from(new Set(equipment));
  const { error } = await supabase
    .from('users')
    .upsert(
      {
        line_user_id: lineUserId,
        equipment: unique,
      },
      { onConflict: 'line_user_id' }
    );

  if (error) {
    console.error('Error setting user equipment:', error);
  }
}

export async function toggleUserEquipment(
  lineUserId: string,
  key: EquipmentKey
): Promise<EquipmentKey[]> {
  const current = await getUserEquipment(lineUserId);
  const exists = current.includes(key);
  const updated = exists
    ? current.filter((item) => item !== key)
    : [...current, key];
  await setUserEquipment(lineUserId, updated);
  return updated;
}

export function matchesUserEquipment(
  recipe: RecipeRecord,
  equipment: EquipmentKey[]
): boolean {
  if (equipment.length === 0) return true;

  const recipeTags = [
    ...(Array.isArray(recipe.equipment_tags) ? recipe.equipment_tags : []),
    ...(Array.isArray(recipe.tags) ? recipe.tags : []),
  ].map((t) => t.toLowerCase());

  if (recipeTags.length === 0) return true;

  const allowedAliases = equipment.flatMap((key) => EQUIPMENT_TAG_ALIASES[key] || []);
  return recipeTags.some((tag) =>
    allowedAliases.some((alias) => tag.includes(alias) || alias.includes(tag))
  );
}

export async function getRandomRecipe(
  equipment: EquipmentKey[] = []
): Promise<RecipeRecord | null> {
  const picks = await getRandomRecipes(equipment, 1);
  return picks[0] ?? null;
}

export async function getRandomRecipes(
  equipment: EquipmentKey[] = [],
  count = 3
): Promise<RecipeRecord[]> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .limit(200);

  if (error || !data || data.length === 0) {
    return [];
  }

  const all = data as RecipeRecord[];
  const filtered = all.filter((r) => matchesUserEquipment(r, equipment));
  const pool = [...(filtered.length >= count ? filtered : all)];

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Prefer picking recipes from distinct categories first for variety
  const picked: RecipeRecord[] = [];
  const usedCategories = new Set<string>();

  for (const recipe of pool) {
    if (picked.length >= count) break;
    const cat = recipe.category?.trim() || '';
    if (cat && usedCategories.has(cat)) continue;
    picked.push(recipe);
    if (cat) usedCategories.add(cat);
  }

  // Fill remaining slots if fewer distinct categories were available
  for (const recipe of pool) {
    if (picked.length >= count) break;
    if (picked.some((p) => p.id === recipe.id)) continue;
    picked.push(recipe);
  }

  return picked;
}

export async function findRandomRecipeByIngredients(
  ingredientsText: string,
  equipment: EquipmentKey[] = [],
  excludeTitles: string[] = []
): Promise<RecipeRecord | null> {
  const stopWords = new Set(['มี', 'กับ', 'และ', 'แล้ว', 'ก็', 'ด้วย', 'อยู่', 'ชิ้น', 'ฟอง', 'ห่อ', 'ถุง', 'ทำไรดี', 'ทำอะไรดี']);
  const tokens = segmentThaiKeywords(ingredientsText).filter(
    (t) => !stopWords.has(t) && t.length >= 2
  );
  if (tokens.length === 0) return null;

  const excludedNorm = new Set(
    excludeTitles.map((t) => normalizeTitle(t)).filter(Boolean)
  );

  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .limit(300);

  if (error || !data || data.length === 0) {
    return null;
  }

  const all = data as RecipeRecord[];
  const matched = all.filter((recipe) => {
    if (!matchesUserEquipment(recipe, equipment)) return false;

    const recipeNorm = normalizeTitle(recipe.title);
    if (
      excludedNorm.has(recipeNorm) ||
      excludedNorm.has(normalizeTitle(recipe.normalized_title))
    ) {
      return false;
    }

    const ingredientText = Array.isArray(recipe.ingredients)
      ? recipe.ingredients.map((i) => i.name).join(' ')
      : '';
    const tagsText = Array.isArray(recipe.tags) ? recipe.tags.join(' ') : '';
    const searchable = normalizeTitle(`${recipe.title} ${ingredientText} ${tagsText}`);

    return tokens.every((token) => searchable.includes(token));
  });

  if (matched.length === 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * matched.length);
  return matched[randomIndex] ?? null;
}

export async function getQuickRecipes(
  maxMinutes = 15,
  equipment: EquipmentKey[] = [],
  limit = 5
): Promise<RecipeRecord[]> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .lte('prep_time_min', maxMinutes)
    .order('prep_time_min', { ascending: true })
    .limit(50);

  if (error || !data) {
    return [];
  }

  const all = data as RecipeRecord[];
  const filtered = all.filter((r) => matchesUserEquipment(r, equipment));
  const pool = filtered.length > 0 ? filtered : all;
  return pool.slice(0, limit);
}

export async function getLowCalRecipes(
  maxCalories = 350,
  equipment: EquipmentKey[] = [],
  limit = 5
): Promise<RecipeRecord[]> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .not('estimated_calories_per_serving', 'is', null)
    .lte('estimated_calories_per_serving', maxCalories)
    .order('estimated_calories_per_serving', { ascending: true })
    .limit(60);

  if (error || !data) return [];

  const all = data as RecipeRecord[];
  const filtered = all.filter((r) => matchesUserEquipment(r, equipment));
  const pool = filtered.length > 0 ? filtered : all;
  return pool.slice(0, limit);
}

export async function getHighProteinRecipes(
  equipment: EquipmentKey[] = [],
  limit = 5
): Promise<RecipeRecord[]> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .order('search_count', { ascending: false })
    .limit(150);

  if (error || !data) return [];

  const proteinKeywords = /(อกไก่|สันใน|กุ้ง|ปลา|ไข่ตุ๋น|ไข่ต้ม|ไข่ข้น|เนื้อ|หมูสับ|ไก่ต้ม|ไก่นึ่ง)/;
  const all = (data as RecipeRecord[]).filter((r) => {
    const text = `${r.title} ${(r.tags || []).join(' ')}`;
    return proteinKeywords.test(text);
  });

  const filtered = all.filter((r) => matchesUserEquipment(r, equipment));
  const pool = filtered.length > 0 ? filtered : all;
  // Sort by lower calories first among high-protein dishes for better protein/cal ratio
  pool.sort(
    (a, b) =>
      (a.estimated_calories_per_serving ?? 450) -
      (b.estimated_calories_per_serving ?? 450)
  );
  return pool.slice(0, limit);
}

export async function getRandomFilteredRecipe(
  filter: 'no_carb' | 'no_oil',
  equipment: EquipmentKey[] = []
): Promise<RecipeRecord | null> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .limit(200);

  if (error || !data || data.length === 0) return null;

  const all = (data as RecipeRecord[]).filter((r) =>
    matchesUserEquipment(r, equipment)
  );
  const poolBase = all.length > 0 ? all : (data as RecipeRecord[]);

  let matched: RecipeRecord[];
  if (filter === 'no_carb') {
    const carbPattern = /(ข้าว|เส้น|มาม่า|วุ้นเส้น|บะหมี่|ก๋วยเตี๋ยว|ผัดไทย|ราดหน้า|ผัดซีอิ๊ว|โจ๊ก|แซนวิช)/;
    matched = poolBase.filter((r) => !carbPattern.test(r.title));
  } else {
    const oilFreePattern = /(สูตรแห้ง|ไม่อมน้ำมัน|ต้ม|นึ่ง|ยำ|ลาบ|ตุ๋น|ตำ|ลวก|อบ|คลีน)/;
    const friedPattern = /(ทอด|ไข่เจียว|ผัดน้ำมัน|หมูกรอบ)/;
    matched = poolBase.filter((r) => {
      const text = `${r.title} ${(r.tags || []).join(' ')}`;
      const hasOilIngredient = (r.ingredients || []).some((i) =>
        i.name.includes('น้ำมันพืช')
      );
      return oilFreePattern.test(text) && !friedPattern.test(r.title) && !hasOilIngredient;
    });
  }

  if (matched.length === 0) return null;
  return matched[Math.floor(Math.random() * matched.length)] ?? null;
}

export async function getTopEasyRecipes(
  equipment: EquipmentKey[] = [],
  limit = 10
): Promise<RecipeRecord[]> {
  const { data, error } = await supabase
    .from('recipes')
    .select('*')
    .order('search_count', { ascending: false })
    .limit(200);

  if (error || !data) return [];

  const all = data as RecipeRecord[];
  const filtered = all.filter((r) => matchesUserEquipment(r, equipment));
  const pool = filtered.length > 0 ? filtered : all;

  // Score for "เมนูง่ายๆ ยอดฮิต": prefer seed, fewer ingredients, faster prep time, higher search_count
  const scored = pool.map((recipe) => {
    const ingCount = Array.isArray(recipe.ingredients) ? recipe.ingredients.length : 10;
    const prep = recipe.prep_time_min || 20;
    const seedBonus = recipe.source_type === 'seed' ? 15 : 0;
    const ytBonus = recipe.source_url ? 8 : 0;
    const searchBonus = Math.min(20, (recipe.search_count || 1) * 2);
    const simplicityScore = Math.max(0, 14 - ingCount) * 3 + Math.max(0, 25 - prep);
    return {
      recipe,
      score: seedBonus + ytBonus + searchBonus + simplicityScore,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.recipe);
}

const lastViewedRecipeCache = new Map<string, RecipeRecord>();

export function rememberLastViewedRecipe(
  lineUserId: string,
  recipe: RecipeRecord
): void {
  lastViewedRecipeCache.set(lineUserId, recipe);
}

export async function getLastViewedRecipe(
  lineUserId: string
): Promise<RecipeRecord | null> {
  const cached = lastViewedRecipeCache.get(lineUserId);
  if (cached) return cached;

  const { data: logRow, error } = await supabase
    .from('search_logs')
    .select('matched_recipe_id')
    .eq('line_user_id', lineUserId)
    .not('matched_recipe_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !logRow?.matched_recipe_id) {
    return null;
  }

  const recipe = await getRecipeById(logRow.matched_recipe_id);
  if (recipe) {
    lastViewedRecipeCache.set(lineUserId, recipe);
  }
  return recipe;
}

export async function logSearch(input: SearchLogInput): Promise<void> {
  const { error } = await supabase.from('search_logs').insert({
    line_user_id: input.lineUserId,
    input_type: input.inputType,
    query_text: input.queryText ?? null,
    detected_ingredients: input.detectedIngredients ?? null,
    matched_recipe_id: input.matchedRecipeId ?? null,
  });

  if (error) {
    console.error('Error inserting search_logs:', error);
  }
}
