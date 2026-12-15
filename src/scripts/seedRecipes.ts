import fs from 'fs';
import path from 'path';
import { normalizeTitle, supabase } from '../services/recipe.service';
import { Ingredient } from '../types/recipe';

interface SeedRecipeInput {
  title: string;
  normalized_title?: string;
  source_type?: 'seed' | 'ai_cached';
  source_url?: string | null;
  prep_time_min?: number;
  servings?: number;
  estimated_calories_per_serving?: number | null;
  equipment_tags?: string[];
  ingredients: Ingredient[];
  steps: string[];
  tips?: string | null;
  tags?: string[];
}

async function main(): Promise<void> {
  const inputArg = process.argv[2];
  const filePath = inputArg
    ? path.resolve(process.cwd(), inputArg)
    : path.resolve(__dirname, '../../supabase/recipes_seed.json');

  if (!fs.existsSync(filePath)) {
    throw new Error(`Seed file not found: ${filePath}`);
  }

  const raw = fs.readFileSync(filePath, 'utf-8');
  const items = JSON.parse(raw) as SeedRecipeInput[];

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Seed JSON must be a non-empty array of recipes.');
  }

  const rows = items.map((item) => ({
    title: item.title.trim(),
    normalized_title:
      normalizeTitle(item.normalized_title || item.title) || item.title.trim().toLowerCase(),
    source_type: item.source_type || 'seed',
    source_url: item.source_url ?? null,
    prep_time_min: item.prep_time_min ?? 15,
    servings: item.servings ?? 1,
    estimated_calories_per_serving: item.estimated_calories_per_serving ?? null,
    equipment_tags: Array.isArray(item.equipment_tags) ? item.equipment_tags : [],
    ingredients: item.ingredients,
    steps: item.steps,
    tips: item.tips ?? null,
    tags: Array.isArray(item.tags) ? item.tags : [],
  }));

  const { data, error } = await supabase
    .from('recipes')
    .upsert(rows, { onConflict: 'normalized_title' })
    .select('id, title, normalized_title, estimated_calories_per_serving, source_url');

  if (error) {
    throw new Error(`Failed to seed recipes: ${error.message}`);
  }

  console.log(`Seeded ${data?.length ?? 0} recipes successfully:`);
  for (const row of data ?? []) {
    console.log(
      `- ${row.title} [key: ${row.normalized_title}] (${row.estimated_calories_per_serving ?? '-'} kcal) ${row.source_url ?? ''}`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
