import { AffiliateItem } from '../types/recipe';
import { supabase } from './recipe.service';

const TAG_KEYWORD_MAP: Record<string, string[]> = {
  pan: ['กระทะ', 'ผัด', 'ทอด', 'ไข่เจียว', 'pan', 'wok'],
  airfryer: ['หม้อทอด', 'หม้อทอดไร้น้ำมัน', 'อบ', 'airfryer', 'air fryer'],
  sauce: ['ซอส', 'ซอสกะเพรา', 'ซอสผัด', 'ซอสปรุงรส', 'น้ำปลา', 'เครื่องปรุง', 'sauce'],
  pot: ['หม้อ', 'ต้ม', 'แกง', 'ต้มยำ', 'pot'],
  blender: ['ปั่น', 'พริกแกง', 'น้ำจิ้ม', 'blender'],
};

function mapRecipeTagsToKeywords(tags: string[]): string[] {
  const matched = new Set<string>();

  for (const rawTag of tags) {
    const tag = rawTag.trim().toLowerCase();
    if (!tag) continue;

    // Allow direct match with keyword_tag
    matched.add(tag);

    for (const [keywordTag, aliases] of Object.entries(TAG_KEYWORD_MAP)) {
      if (aliases.some((alias) => tag.includes(alias) || alias.includes(tag))) {
        matched.add(keywordTag);
      }
    }
  }

  return Array.from(matched);
}

export async function getAffiliateItemsByTags(
  tags: string[],
  limit = 2
): Promise<AffiliateItem[]> {
  const keywords = mapRecipeTagsToKeywords(tags);
  let items: AffiliateItem[] = [];

  if (keywords.length > 0) {
    const { data, error } = await supabase
      .from('affiliate_items')
      .select('*')
      .eq('is_active', true)
      .in('keyword_tag', keywords)
      .limit(limit);

    if (error) {
      console.error('Error fetching affiliate items by tags:', error);
    } else if (data) {
      items = data as AffiliateItem[];
    }
  }

  if (items.length < limit) {
    const existingIds = new Set(items.map((item) => item.id));
    const { data: fallbackData, error: fallbackError } = await supabase
      .from('affiliate_items')
      .select('*')
      .eq('is_active', true)
      .eq('keyword_tag', 'general')
      .limit(limit);

    if (fallbackError) {
      console.error('Error fetching fallback general affiliate items:', fallbackError);
    } else if (fallbackData) {
      for (const candidate of fallbackData as AffiliateItem[]) {
        if (!existingIds.has(candidate.id) && items.length < limit) {
          items.push(candidate);
        }
      }
    }
  }

  return items.slice(0, limit);
}
