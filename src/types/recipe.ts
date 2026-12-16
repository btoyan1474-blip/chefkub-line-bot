export type IconKey =
  | 'spoon_third'
  | 'spoon_half'
  | 'spoon_full'
  | 'spoon_heaped'
  | 'hand_palm'
  | 'hand_fist';

export interface Ingredient {
  name: string;
  amount: number;
  unit: string;
  spoon_key?: string | null;
  icon_key?: IconKey | null;
  icon_count?: number | null;
}

export interface GeneratedRecipe {
  title: string;
  prep_time_min: number;
  servings: number;
  ingredients: Ingredient[];
  steps: string[];
  tips: string;
  tags: string[];
  source_url?: string | null;
  thumbnail_url?: string | null;
  category?: string | null;
  estimated_budget_thb?: number | null;
  estimated_calories_per_serving?: number | null;
  equipment_tags?: string[];
}

export interface RecipeRecord {
  id: string;
  title: string;
  normalized_title: string;
  source_type: 'seed' | 'ai_cached';
  source_url?: string | null;
  thumbnail_url?: string | null;
  category?: string | null;
  estimated_budget_thb?: number | null;
  prep_time_min: number;
  servings: number;
  estimated_calories_per_serving?: number | null;
  equipment_tags?: string[] | null;
  ingredients: Ingredient[];
  steps: string[];
  tips: string | null;
  tags: string[];
  search_count: number;
  created_at: string;
}

export interface AffiliateItem {
  id: string;
  keyword_tag: string;
  title: string;
  price_display: string | null;
  affiliate_url: string;
  platform: string;
  image_url: string | null;
  is_active: boolean;
  created_at?: string;
}

export type EquipmentKey =
  | 'electric_pan'
  | 'rice_cooker'
  | 'microwave'
  | 'gas_stove'
  | 'air_fryer';

export const EQUIPMENT_OPTIONS: Array<{
  key: EquipmentKey;
  label: string;
  thaiName: string;
}> = [
  { key: 'electric_pan', label: '🍳 กระทะไฟฟ้า', thaiName: 'กระทะไฟฟ้า' },
  { key: 'rice_cooker', label: '🍚 หม้อหุงข้าว', thaiName: 'หม้อหุงข้าว' },
  { key: 'microwave', label: '📻 ไมโครเวฟ', thaiName: 'ไมโครเวฟ' },
  { key: 'gas_stove', label: '🔥 เตาแก๊ส / เตาแม่เหล็ก', thaiName: 'เตาแก๊ส / เตาแม่เหล็ก' },
  { key: 'air_fryer', label: '💨 หม้อทอดไร้น้ำมัน', thaiName: 'หม้อทอดไร้น้ำมัน' },
];

export interface UserRecord {
  id: string;
  line_user_id: string;
  pending_ingredients: string[];
  equipment: EquipmentKey[];
  created_at: string;
}

export interface SearchLogInput {
  lineUserId: string;
  inputType: 'text' | 'image' | 'postback';
  queryText?: string | null;
  detectedIngredients?: string[] | null;
  matchedRecipeId?: string | null;
}
