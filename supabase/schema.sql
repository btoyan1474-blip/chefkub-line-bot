-- ============================================================
-- LINE Recipe Bot (Phase 1 MVP) - Supabase PostgreSQL Schema
-- ============================================================

-- 1. ผู้ใช้งาน
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id TEXT UNIQUE NOT NULL,
  pending_ingredients JSONB DEFAULT '[]'::jsonb,
  equipment JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. คลังสูตรอาหาร (Seed + AI Cache)
CREATE TABLE IF NOT EXISTS recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  normalized_title TEXT UNIQUE NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'ai_cached', -- 'seed' | 'ai_cached'
  prep_time_min INT NOT NULL DEFAULT 15,
  servings INT NOT NULL DEFAULT 1,
  ingredients JSONB NOT NULL, -- [{ "name": "หมูสับ", "amount": 150, "unit": "กรัม" }]
  steps JSONB NOT NULL,       -- ["1. ...", "2. ..."]
  tips TEXT,
  tags JSONB DEFAULT '[]'::jsonb, -- ["กระทะ", "ผัด", "ซอสกะเพรา"]
  source_url TEXT,
  thumbnail_url TEXT,
  category TEXT,
  estimated_budget_thb INT,
  estimated_calories_per_serving INT,
  equipment_tags JSONB DEFAULT '[]'::jsonb,
  search_count INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. สินค้า Affiliate (แอดมินจัดการเพิ่มลิงก์ Shopee/Lazada เอง)
CREATE TABLE IF NOT EXISTS affiliate_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keyword_tag TEXT NOT NULL,  -- เช่น 'airfryer', 'pan', 'sauce', 'general'
  title TEXT NOT NULL,
  price_display TEXT,
  affiliate_url TEXT NOT NULL,
  platform TEXT NOT NULL,     -- 'shopee' | 'lazada'
  image_url TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Log การใช้งาน (เก็บไว้ใช้วิเคราะห์วัตถุดิบยอดฮิตในเฟสถัดไป)
CREATE TABLE IF NOT EXISTS search_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id TEXT NOT NULL,
  input_type TEXT NOT NULL,   -- 'text' | 'image' | 'postback'
  query_text TEXT,
  detected_ingredients JSONB,
  matched_recipe_id UUID REFERENCES recipes(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes สำหรับค้นหาและรายงาน
CREATE INDEX IF NOT EXISTS idx_recipes_normalized_title ON recipes (normalized_title);
CREATE INDEX IF NOT EXISTS idx_affiliate_items_tag_active ON affiliate_items (keyword_tag, is_active);
CREATE INDEX IF NOT EXISTS idx_search_logs_line_user_id ON search_logs (line_user_id);

-- สิทธิ์การเข้าถึงตารางสำหรับ anon / authenticated role
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;

-- ============================================================
-- Seed Data: ตัวอย่างสูตรอาหาร 3 เมนู
-- ============================================================
INSERT INTO recipes (
  title,
  normalized_title,
  source_type,
  prep_time_min,
  servings,
  ingredients,
  steps,
  tips,
  tags
)
VALUES
(
  'กะเพราหมูสับ',
  'กะเพราหมูสับ',
  'seed',
  15,
  1,
  '[
    { "name": "หมูสับ", "amount": 150, "unit": "กรัม" },
    { "name": "ใบกะเพรา", "amount": 1, "unit": "กำมือ" },
    { "name": "พริกขี้หนูและกระเทียมโขลก", "amount": 1.5, "unit": "ช้อนโต๊ะ" },
    { "name": "น้ำมันพืช", "amount": 1, "unit": "ช้อนโต๊ะ" },
    { "name": "ซอสหอยนางรม", "amount": 1, "unit": "ช้อนโต๊ะ" },
    { "name": "ซอสปรุงรสฝาเขียว", "amount": 1, "unit": "ช้อนชา" },
    { "name": "น้ำปลา", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "น้ำตาลทราย", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "ซีอิ๊วดำหวาน", "amount": 0.5, "unit": "ช้อนชา" }
  ]'::jsonb,
  '[
    "1. ตั้งกระทะไฟกลาง ใส่น้ำมันพืช พอร้อนใส่พริกกระเทียมโขลกลงผัดจนหอมฉุน",
    "2. ใส่หมูสับลงผัด ยีให้กระจายตัวจนเกือบสุก",
    "3. ปรุงรสด้วยซอสหอยนางรม ซอสปรุงรส น้ำปลา น้ำตาลทราย และซีอิ๊วดำหวาน ผัดให้เข้ากัน",
    "4. เร่งไฟแรง ใส่ใบกะเพราลงผัดเร็วๆ 10-15 วินาทีจนสลด ปิดไฟตักราดข้าว"
  ]'::jsonb,
  'ถ้าชอบผัดแห้งหอมกระทะ ไม่ต้องเติมน้ำ และใช้ไฟแรงตอนใส่ใบกะเพราจะหอมกลิ่นกะเพรามากขึ้น',
  '["กระทะ", "ผัด", "ซอสกะเพรา"]'::jsonb
),
(
  'ไข่เจียวหมูสับ',
  'ไข่เจียวหมูสับ',
  'seed',
  10,
  1,
  '[
    { "name": "ไข่ไก่", "amount": 2, "unit": "ฟอง" },
    { "name": "หมูสับ", "amount": 60, "unit": "กรัม" },
    { "name": "น้ำปลา", "amount": 1, "unit": "ช้อนชา" },
    { "name": "ซอสปรุงรส", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "น้ำมะนาว", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "น้ำมันพืชสำหรับทอด", "amount": 3, "unit": "ช้อนโต๊ะ" }
  ]'::jsonb,
  '[
    "1. ตอกไข่ใส่ชาม ใส่หมูสับ น้ำปลา ซอสปรุงรส และน้ำมะนาว ตีให้เข้ากันจนขึ้นฟองเล็กน้อย",
    "2. ตั้งกระทะไฟกลางค่อนแรง ใส่น้ำมันพืชรอจนน้ำมันร้อนจัด",
    "3. เทไข่ลงกระทะจากมุมสูงเล็กน้อยเพื่อให้ไข่ฟูกรอบ ทอดจนด้านล่างเหลืองทอง",
    "4. พลิกกลับด้านทอดต่ออีก 1-2 นาทีจนสุกกรอบทั่วกัน ตักขึ้นพักสะเด็ดน้ำมัน"
  ]'::jsonb,
  'บีบน้ำมะนาวลงไปเล็กน้อยตอนตีไข่จะช่วยให้ไข่เจียวฟูกรอบนานและไม่อมน้ำมัน',
  '["กระทะ", "ทอด", "ซอสปรุงรส"]'::jsonb
),
(
  'ปีกไก่ทอดน้ำปลาหม้อทอด',
  'ปีกไก่ทอดน้ำปลาหม้อทอด',
  'seed',
  25,
  2,
  '[
    { "name": "ปีกกลางไก่", "amount": 300, "unit": "กรัม" },
    { "name": "น้ำปลาแท้", "amount": 1.5, "unit": "ช้อนโต๊ะ" },
    { "name": "น้ำตาลปี๊บหรือน้ำตาลทราย", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "พริกไทยป่น", "amount": 0.5, "unit": "ช้อนชา" },
    { "name": "แป้งทอดกรอบ", "amount": 1, "unit": "ช้อนโต๊ะ" }
  ]'::jsonb,
  '[
    "1. ล้างปีกไก่และซับน้ำให้แห้ง บั้งเล็กน้อยเพื่อให้ซึมเข้าเนื้อ",
    "2. คลุกเคล้าไก่กับน้ำปลา น้ำตาล และพริกไทยป่น หมักทิ้งไว้ 15 นาที แล้วคลุกแป้งทอดกรอบบางๆ",
    "3. วางไก่เรียงในหม้อทอดไร้น้ำมัน ไม่ให้ซ้อนทับกัน อบที่ 180 องศาเซลเซียส นาน 12 นาที",
    "4. พลิกกลับด้านแล้วอบต่อที่ 200 องศาเซลเซียส อีก 5-8 นาทีจนหนังกรอบสีเหลืองสวย"
  ]'::jsonb,
  'ซับไก่ให้แห้งสนิทก่อนหมัก และพ่นสเปรย์น้ำมันบางๆ ก่อนอบ จะได้หนังกรอบเหมือนทอดน้ำมัน',
  '["หม้อทอด", "ทอด", "น้ำปลา"]'::jsonb
)
ON CONFLICT (normalized_title) DO NOTHING;

-- ============================================================
-- Seed Data: ตัวอย่างสินค้า Affiliate 3 รายการ
-- ============================================================
INSERT INTO affiliate_items (
  keyword_tag,
  title,
  price_display,
  affiliate_url,
  platform,
  image_url,
  is_active
)
SELECT * FROM (
  VALUES
    (
      'pan',
      'กระทะเทฟลอนหินอ่อน 28 ซม. ไม่ติดกระทะ ใช้ได้ทุกเตา',
      '฿399',
      'https://shopee.co.th/search?keyword=กระทะเทฟลอน',
      'shopee',
      'https://images.unsplash.com/photo-1584990347449-a2d4c2c044c9?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      'airfryer',
      'หม้อทอดไร้น้ำมัน 4.5 ลิตร ระบบลมร้อน 360 องศา ทำอาหารง่ายไม่ใช้น้ำมัน',
      '฿1,190',
      'https://www.lazada.co.th/catalog/?q=หม้อทอดไร้น้ำมัน',
      'lazada',
      'https://images.unsplash.com/photo-1626074353765-517a681e40be?auto=format&fit=crop&w=600&q=80',
      true
    ),
    (
      'general',
      'ซอสผัดกะเพราและซอสปรุงรสสูตรเข้มข้น ครบจบในขวดเดียว',
      '฿89',
      'https://shopee.co.th/search?keyword=ซอสผัดกะเพรา',
      'shopee',
      'https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=600&q=80',
      true
    )
) AS seed_items(keyword_tag, title, price_display, affiliate_url, platform, image_url, is_active)
WHERE NOT EXISTS (
  SELECT 1 FROM affiliate_items existing
  WHERE existing.keyword_tag = seed_items.keyword_tag
    AND existing.title = seed_items.title
);
