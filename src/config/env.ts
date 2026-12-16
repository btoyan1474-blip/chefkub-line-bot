import 'dotenv/config';

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const parsedPort = Number(process.env.PORT || '3000');

const supabaseUrl = requireEnv('SUPABASE_URL').replace(/\/+$/, '');

export const env = {
  PORT: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000,
  LINE_CHANNEL_ACCESS_TOKEN: requireEnv('LINE_CHANNEL_ACCESS_TOKEN'),
  LINE_CHANNEL_SECRET: requireEnv('LINE_CHANNEL_SECRET'),
  GEMINI_API_KEY: requireEnv('GEMINI_API_KEY'),
  GEMINI_MODEL: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  GEMINI_FALLBACK_MODEL: process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3-flash-preview',
  SUPABASE_URL: supabaseUrl,
  SUPABASE_ANON_KEY: requireEnv('SUPABASE_ANON_KEY'),
  ICON_BASE_URL:
    process.env.ICON_BASE_URL?.trim().replace(/\/+$/, '') ||
    `${supabaseUrl}/storage/v1/object/public/icons`,
} as const;
