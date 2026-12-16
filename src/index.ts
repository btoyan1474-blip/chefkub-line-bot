import express, { NextFunction, Request, Response } from 'express';
import {
  JSONParseError,
  MessageEvent,
  messagingApi,
  middleware,
  PostbackEvent,
  SignatureValidationFailed,
  WebhookEvent,
} from '@line/bot-sdk';
import { env } from './config/env';
import {
  answerCookingQuestion,
  detectIngredientsFromImage,
  generateRecipe,
  respondChatOrGenerateRecipe,
} from './services/ai.service';
import { getAffiliateItemsByTags } from './services/affiliate.service';
import {
  downloadImageAsBase64,
  lineMiddlewareConfig,
  replyMessages,
  replyText,
} from './services/line.service';
import {
  clearIngredientSession,
  clearPendingIngredients,
  findRandomRecipeByIngredients,
  formatEquipmentNames,
  getHighProteinRecipes,
  getIngredientSession,
  getLastViewedRecipe,
  getLowCalRecipes,
  getPendingIngredients,
  getQuickRecipes,
  getRandomFilteredRecipe,
  getRandomRecipes,
  getRecipeById,
  getTopEasyRecipes,
  getUserEquipment,
  incrementSearchCount,
  isAwaitingIngredients,
  isEquipmentKey,
  isIngredientListQuery,
  logSearch,
  rememberLastViewedRecipe,
  saveCachedRecipe,
  saveIngredientSession,
  scaleRecipe,
  searchCachedRecipes,
  setAwaitingIngredients,
  setPendingIngredients,
  setUserEquipment,
  toggleUserEquipment,
} from './services/recipe.service';
import {
  buildConfirmIngredientsMessage,
  buildRecipeCarousel,
  buildRecipeChoiceMessage,
} from './templates/flexRecipe';
import {
  buildCalorieProteinCard,
  buildDormGearCard,
  buildEquipmentSettingsCard,
  buildFridgePromptMessage,
  buildHelpGuideCard,
  buildOnboardingCarousel,
  buildRandomChoiceCard,
  buildSpoonGuideCard,
  buildTop10EasyCarousel,
} from './templates/flexUiKit';

const app = express();

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'line-recipe-bot',
    timestamp: new Date().toISOString(),
  });
});

async function handleRandomChallenge(
  replyToken: string,
  userId: string
): Promise<void> {
  const equipment = await getUserEquipment(userId);
  const recipes = await getRandomRecipes(equipment, 3);

  if (recipes.length > 0) {
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=random_challenge',
    });

    await replyMessages(replyToken, [buildRandomChoiceCard(recipes)]);
    return;
  }

  // Fallback หากคลังว่างจริงๆ -> ให้ Gemini สร้าง 1 เมนู
  const equipmentNames = formatEquipmentNames(equipment);
  const generated = await generateRecipe('สุ่มเมนูอาหารไทยจานเดียวทำง่าย 1 เมนู', {
    fromIngredients: false,
    equipmentNames,
  });
  const saved = await saveCachedRecipe(generated);
  rememberLastViewedRecipe(userId, saved);
  const affiliateItems = await getAffiliateItemsByTags(saved.tags, 2);

  await logSearch({
    lineUserId: userId,
    inputType: 'postback',
    queryText: 'action=random_challenge',
    matchedRecipeId: saved.id,
  });

  await replyMessages(replyToken, [buildRecipeCarousel(saved, affiliateItems)]);
}

async function handleQuick10Min(
  replyToken: string,
  userId: string
): Promise<void> {
  const equipment = await getUserEquipment(userId);
  const quickRecipes = await getQuickRecipes(15, equipment, 5);

  if (quickRecipes.length > 0) {
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=quick_10min',
    });
    const choiceCard = buildRecipeChoiceMessage('เมนูทำไว 10-15 นาที', quickRecipes);
    await replyMessages(replyToken, [choiceCard]);
    return;
  }

  const equipmentNames = formatEquipmentNames(equipment);
  const generated = await generateRecipe('เมนูอาหารไทยจานด่วนทำเสร็จภายใน 10 นาที', {
    fromIngredients: false,
    equipmentNames,
  });
  const saved = await saveCachedRecipe(generated);
  const affiliateItems = await getAffiliateItemsByTags(saved.tags, 2);

  await logSearch({
    lineUserId: userId,
    inputType: 'postback',
    queryText: 'action=quick_10min',
    matchedRecipeId: saved.id,
  });

  await replyMessages(replyToken, [buildRecipeCarousel(saved, affiliateItems)]);
}

async function handleBudget50(
  replyToken: string,
  userId: string
): Promise<void> {
  const equipment = await getUserEquipment(userId);
  const equipmentNames = formatEquipmentNames(equipment);
  const generated = await generateRecipe(
    'เมนูอาหารไทยประหยัดงบไม่เกิน 50 บาท ทำง่าย อิ่มอร่อยสำหรับทุกคน',
    {
      fromIngredients: false,
      equipmentNames,
    }
  );
  const saved = await saveCachedRecipe(generated);
  rememberLastViewedRecipe(userId, saved);
  const affiliateItems = await getAffiliateItemsByTags(saved.tags, 2);

  await logSearch({
    lineUserId: userId,
    inputType: 'postback',
    queryText: 'action=budget_50',
    matchedRecipeId: saved.id,
  });

  await replyMessages(replyToken, [buildRecipeCarousel(saved, affiliateItems)]);
}

const FRIDGE_TRIGGER_TEXTS = new Set([
  'คิดเมนู',
  'คิดเมนูจากของในตู้เย็น',
  'คิดเมนูจากตู้เย็น',
]);

const GREETING_OR_THANKS_PATTERN =
  /^(สวัสดี|หวัดดี|ดีครับ|ดีค่ะ|ดีจ้า|ฮัลโหล|hello|hi|ขอบคุณ|ขอบใจ|แต๊ง|thank|thanks|โอเค|เคครับ|เคค่ะ|รับทราบ|ได้เลย|เยี่ยม|สุดยอด|อร่อย|555+)[\s!?.ครับค่ะคะจ้านะ]*$/i;

const COOKING_QA_PATTERNS: RegExp[] = [
  /ไม่มี/,
  /ไม่ชอบ/,
  /ไม่กิน/,
  /ไม่ใส่/,
  /แพ้/,
  /หาซื้อไม่ได้/,
  /หาไม่ได้/,
  /ใช้อะไรแทน/,
  /ใช้.+แทน/,
  /แทน/,
  /เปลี่ยน(จาก|เป็น)/,
  /(ได้ไหม|ได้มั้ย|ได้ปะ|ได้ป่ะ|ได้เปล่า|ได้รึเปล่า|ได้หรือเปล่า)/,
  /(เป็นอะไรไหม|เป็นไรไหม|เป็นไรมั้ย|จำเป็นต้อง|ต้องใส่|ต้อง.+ไหม)/,
  /(ไหม|มั้ย|เหรอ|หรอ|รึเปล่า|หรือเปล่า)[\s!?.ครับค่ะคะนะ]*$/,
  /(แก้ยังไง|แก้ไขยังไง|เค็มไป|หวานไป|จืดไป|เผ็ดไป|เปรี้ยวไป|แฉะไป|ขมไป|ขมมาก|คาว|ไม่สุก|ติดกระทะ|มันไป|เลี่ยน)/,
  /(กี่นาที|นานแค่ไหน|กี่องศา|ไฟแรง|ไฟอ่อน|ไฟกลาง|เก็บได้กี่วัน|เก็บยังไง|อุ่นยังไง)/,
  /(คืออะไร|ต่างกันยังไง|ยี่ห้อไหน|ซื้อที่ไหน|ทำไม|ทำยังไง|วิธีเลือก|วิธีล้าง|วิธีหั่น|กินกับอะไร)/,
  /\?$/,
];

function isCookingQuestion(text: string): boolean {
  const trimmed = text.trim();
  // อย่าดักคำถามที่ผู้ใช้กำลังขอคิดเมนูจากวัตถุดิบ เช่น "มีไข่ หมูสับ ทำไรดี?"
  if (/(ทำไรดี|ทำอะไรดี|กินอะไรดี|กินไรดี|ขอสูตร|วิธีทำ)/.test(trimmed)) {
    return false;
  }
  return COOKING_QA_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function getFriendlyCasualReply(text: string): string {
  if (/(ขอบคุณ|ขอบใจ|แต๊ง|thank)/i.test(text)) {
    return 'ยินดีเลยครับ! ขอให้อร่อยกับมื้อนี้นะครับ 🍳 ถ้าติดขั้นตอนไหนหรืออยากหาเมนูใหม่ ทักเชฟมาได้ตลอดเลย!';
  }
  if (/(สวัสดี|หวัดดี|ดีครับ|ดีค่ะ|ดีจ้า|ฮัลโหล|hello|hi)/i.test(text)) {
    return 'สวัสดีครับ! เชฟครับพร้อมช่วยแล้ว 🍳 อยากทำเมนูไหน พิมพ์ชื่อเมนู วัตถุดิบที่มี หรือส่งรูปตู้เย็นมาได้เลยครับ!';
  }
  return 'ได้เลยครับ! ถ้าสงสัยขั้นตอนไหน วัตถุดิบขาดอะไร หรืออยากให้ช่วยคิดเมนูใหม่ ทักมาถามเชฟได้เลยนะครับ 🍳';
}

async function recommendFromIngredientsAndReply(
  replyToken: string,
  userId: string,
  ingredientsText: string,
  options?: {
    excludedTitles?: string[];
    fromRememberedSession?: boolean;
    inputType?: 'text' | 'postback';
  }
): Promise<void> {
  const userEquipment = await getUserEquipment(userId);
  const equipmentNames = formatEquipmentNames(userEquipment);
  const excludedTitles = options?.excludedTitles ?? [];

  let recipe = await findRandomRecipeByIngredients(
    ingredientsText,
    userEquipment,
    excludedTitles
  );

  if (recipe) {
    await incrementSearchCount(recipe.id, recipe.search_count);
  } else {
    const generated = await generateRecipe(ingredientsText, {
      fromIngredients: true,
      equipmentNames,
      excludeTitles: excludedTitles,
    });
    recipe = await saveCachedRecipe(generated);
  }

  // จดจำวัตถุดิบเดิมไว้ 2 ชั่วโมง พร้อมบันทึกเมนูที่เพิ่งแนะนำเพื่อไม่ให้ซ้ำรอบถัดไป
  rememberLastViewedRecipe(userId, recipe);
  await saveIngredientSession(userId, ingredientsText, [
    ...excludedTitles,
    recipe.title,
  ]);

  const affiliateItems = await getAffiliateItemsByTags(recipe.tags, 2);
  await logSearch({
    lineUserId: userId,
    inputType: options?.inputType ?? 'text',
    queryText: ingredientsText,
    matchedRecipeId: recipe.id,
  });

  const flexMessage = buildRecipeCarousel(recipe, affiliateItems);
  flexMessage.quickReply = {
    items: [
      {
        type: 'action',
        action: {
          type: 'message',
          label: '🍳 เมนูอื่นของเดิม',
          text: 'สุ่มเมนูจากสิ่งที่คุณมี',
        },
      },
      {
        type: 'action',
        action: {
          type: 'postback',
          label: '🔄 เปลี่ยนวัตถุดิบ',
          data: 'action=change_ingredients',
          displayText: 'เปลี่ยนวัตถุดิบใหม่',
        },
      },
    ],
  };

  if (options?.fromRememberedSession) {
    await replyMessages(replyToken, [
      {
        type: 'text',
        text: `🍳 แนะนำเมนูใหม่จากวัตถุดิบเดิมที่จำไว้: "${ingredientsText}" (จำไว้ให้ 2 ชม.)`,
      },
      flexMessage,
    ]);
    return;
  }

  await replyMessages(replyToken, [flexMessage]);
}

async function handleTextMessage(event: MessageEvent): Promise<void> {
  if (event.message.type !== 'text') return;

  const userId = event.source.userId ?? 'anonymous';
  const queryText = event.message.text.trim();

  if (!queryText) {
    await replyMessages(event.replyToken, [buildFridgePromptMessage()]);
    return;
  }

  // ดักปุ่ม "คิดเมนูจากของในตู้เย็น" บน Rich Menu — ตอบกลับทันทีโดยไม่เรียก Gemini/ค้นหาสูตร
  if (FRIDGE_TRIGGER_TEXTS.has(queryText)) {
    await clearPendingIngredients(userId);
    await replyMessages(event.replyToken, [buildFridgePromptMessage()]);
    return;
  }

  // ปุ่มเปลี่ยนวัตถุดิบใหม่ -> ล้างวัตถุดิบที่จำไว้และถามใหม่
  if (queryText === 'เปลี่ยนวัตถุดิบใหม่' || queryText === '🔄 เปลี่ยนวัตถุดิบใหม่') {
    await setAwaitingIngredients(userId, true);
    await replyText(
      event.replyToken,
      'ได้เลยครับ! คุณมีวัตถุดิบอะไรบ้างครับ? พิมพ์บอกเชฟมาได้เลย เช่น หมู ไก่ เนื้อ ไข่ ผักกาด (หรือส่งรูปวัตถุดิบมาก็ได้นะ)'
    );
    return;
  }

  // Flow สนทนา 2 ขั้นตอน: กดปุ่ม "🍳 สุ่มเมนูจากสิ่งที่คุณมี"
  // ถ้ามีวัตถุดิบเดิมจำไว้ภายใน 2 ชั่วโมง -> แนะนำเมนูใหม่ที่ไม่ซ้ำเดิมทันทีโดยไม่ต้องถามซ้ำ
  if (
    queryText === 'สุ่มเมนูจากสิ่งที่คุณมี' ||
    queryText === '🍳 สุ่มเมนูจากสิ่งที่คุณมี' ||
    queryText === 'แนะนำเมนูอื่นจากวัตถุดิบเดิม'
  ) {
    const activeSession = await getIngredientSession(userId);
    if (activeSession) {
      await recommendFromIngredientsAndReply(
        event.replyToken,
        userId,
        activeSession.ingredients,
        {
          excludedTitles: activeSession.excludedTitles,
          fromRememberedSession: true,
          inputType: 'text',
        }
      );
      return;
    }

    await setAwaitingIngredients(userId, true);
    await replyText(
      event.replyToken,
      'คุณมีวัตถุดิบอะไรบ้างครับ? พิมพ์บอกเชฟมาได้เลย เช่น หมู ไก่ เนื้อ ไข่ ผักกาด (หรือส่งรูปวัตถุดิบมาก็ได้นะ)'
    );
    return;
  }

  // คำสั่งลัดจาก Rich Menu และคำสั่งใช้งานทั่วไป (เคลียร์สถานะ awaiting หากสลับไปเมนูอื่น)
  if (queryText === 'วิธีใช้งาน' || queryText === 'ช่วยเหลือ') {
    await setAwaitingIngredients(userId, false);
    await replyMessages(event.replyToken, [buildHelpGuideCard()]);
    return;
  }
  if (queryText === 'วิธีตวงช้อน' || queryText === 'วิธีตวง') {
    await setAwaitingIngredients(userId, false);
    await replyMessages(event.replyToken, [buildSpoonGuideCard()]);
    return;
  }
  if (queryText === 'ตั้งค่าเตา' || queryText === 'ตั้งค่าอุปกรณ์') {
    await setAwaitingIngredients(userId, false);
    const equipment = await getUserEquipment(userId);
    await replyMessages(event.replyToken, [buildEquipmentSettingsCard(equipment)]);
    return;
  }
  if (queryText === 'อุปกรณ์เด็กหอ' || queryText === 'อุปกรณ์ทำครัว') {
    await setAwaitingIngredients(userId, false);
    const gearAffiliate = await getAffiliateItemsByTags(['กระทะ', 'หม้อทอด', 'general'], 2);
    await replyMessages(event.replyToken, [buildDormGearCard(gearAffiliate)]);
    return;
  }
  if (queryText === 'สุ่มเมนู' || queryText === 'กินอะไรดี' || queryText === 'กินอะไรดี?') {
    await setAwaitingIngredients(userId, false);
    await handleRandomChallenge(event.replyToken, userId);
    return;
  }
  if (queryText === 'เมนู 10 นาที' || queryText === 'เมนู10นาที') {
    await setAwaitingIngredients(userId, false);
    await handleQuick10Min(event.replyToken, userId);
    return;
  }
  if (queryText === 'เมนูประหยัด' || queryText === 'เมนูประหยัด 50฿' || queryText === 'เมนูประหยัด 50') {
    await setAwaitingIngredients(userId, false);
    await handleBudget50(event.replyToken, userId);
    return;
  }
  if (
    queryText === 'ดูแคล & โปรตีน' ||
    queryText === 'แคล & โปรตีน' ||
    queryText === 'แคลและโปรตีน' ||
    queryText === 'แคลอรี่' ||
    queryText === 'ตารางแคล'
  ) {
    await setAwaitingIngredients(userId, false);
    await replyMessages(event.replyToken, [buildCalorieProteinCard()]);
    return;
  }
  if (
    queryText === 'สุ่มเมนูไม่ใส่ข้าวไม่ใส่เส้น' ||
    queryText === 'สุ่มเมนูไม่ใส่ข้าว / เส้น'
  ) {
    await setAwaitingIngredients(userId, false);
    const equipment = await getUserEquipment(userId);
    let recipe = await getRandomFilteredRecipe('no_carb', equipment);
    if (!recipe) {
      const generated = await generateRecipe(
        'สุ่มเมนูอาหารไทยกับข้าวไม่ใส่ข้าวไม่ใส่เส้น โปรตีนดี ทำง่าย 1 เมนู',
        { fromIngredients: false, equipmentNames: formatEquipmentNames(equipment) }
      );
      recipe = await saveCachedRecipe(generated);
    } else {
      await incrementSearchCount(recipe.id, recipe.search_count);
    }
    rememberLastViewedRecipe(userId, recipe);
    const affiliateItems = await getAffiliateItemsByTags(recipe.tags, 2);
    await logSearch({
      lineUserId: userId,
      inputType: 'text',
      queryText,
      matchedRecipeId: recipe.id,
    });
    await replyMessages(event.replyToken, [buildRecipeCarousel(recipe, affiliateItems)]);
    return;
  }
  if (
    queryText === 'สุ่มเมนูปรุงน้อย ไม่ใช้น้ำมัน' ||
    queryText === 'สุ่มเมนูปรุงน้อยไม่ใช้น้ำมัน'
  ) {
    await setAwaitingIngredients(userId, false);
    const equipment = await getUserEquipment(userId);
    let recipe = await getRandomFilteredRecipe('no_oil', equipment);
    if (!recipe) {
      const generated = await generateRecipe(
        'สุ่มเมนูอาหารไทยคลีน ปรุงน้อย ไม่ใช้น้ำมันในการผัดหรือทอด ทำง่าย 1 เมนู',
        { fromIngredients: false, equipmentNames: formatEquipmentNames(equipment) }
      );
      recipe = await saveCachedRecipe(generated);
    } else {
      await incrementSearchCount(recipe.id, recipe.search_count);
    }
    rememberLastViewedRecipe(userId, recipe);
    const affiliateItems = await getAffiliateItemsByTags(recipe.tags, 2);
    await logSearch({
      lineUserId: userId,
      inputType: 'text',
      queryText,
      matchedRecipeId: recipe.id,
    });
    await replyMessages(event.replyToken, [buildRecipeCarousel(recipe, affiliateItems)]);
    return;
  }
  if (
    queryText === 'เมนูง่ายๆ ท็อป 10' ||
    queryText === 'เมนูง่ายๆ' ||
    queryText === 'ท็อป 10' ||
    queryText === 'เมนูยอดฮิต'
  ) {
    await setAwaitingIngredients(userId, false);
    const equipment = await getUserEquipment(userId);
    const topRecipes = await getTopEasyRecipes(equipment, 10);
    await replyMessages(event.replyToken, [buildTop10EasyCarousel(topRecipes)]);
    return;
  }
  if (queryText === 'ต้อนรับ' || queryText === 'เริ่มต้น') {
    await setAwaitingIngredients(userId, false);
    await replyMessages(event.replyToken, [buildOnboardingCarousel()]);
    return;
  }

  const awaitingIngredients = await isAwaitingIngredients(userId);
  const userEquipment = await getUserEquipment(userId);
  const equipmentNames = formatEquipmentNames(userEquipment);

  // Flow สนทนา 2 ขั้นตอน (ขั้นที่ 2): ผู้ใช้พิมพ์วัตถุดิบตอบกลับมาหลังกด "สุ่มเมนูจากสิ่งที่คุณมี"
  if (awaitingIngredients) {
    await setAwaitingIngredients(userId, false);

    if (queryText === 'ยกเลิก') {
      await clearIngredientSession(userId);
      await replyText(
        event.replyToken,
        'ยกเลิกแล้วครับ พิมพ์ชื่อเมนูหรือกดปุ่มบนเมนูด้านล่างได้เลย!'
      );
      return;
    }

    await recommendFromIngredientsAndReply(event.replyToken, userId, queryText, {
      excludedTitles: [],
      fromRememberedSession: false,
      inputType: 'text',
    });
    return;
  }

  const pendingIngredients = await getPendingIngredients(userId);

  // Flow A.1: ผู้ใช้อยู่ในโหมดรอยืนยันวัตถุดิบจากรูปตู้เย็น
  if (pendingIngredients.length > 0) {
    if (queryText === 'ยกเลิก') {
      await clearPendingIngredients(userId);
      await replyText(
        event.replyToken,
        'ยกเลิกรายการวัตถุดิบจากรูปแล้วครับ พิมพ์ชื่อเมนูหรือส่งรูปใหม่ได้เลย!'
      );
      return;
    }

    const isConfirm = queryText === 'ยืนยัน' || queryText === 'ยืนยันหาสูตร';
    const combinedIngredients = isConfirm
      ? pendingIngredients
      : [...pendingIngredients, queryText];

    const combinedText = combinedIngredients.join(', ');
    await clearPendingIngredients(userId);

    const generated = await generateRecipe(combinedText, {
      fromIngredients: true,
      equipmentNames,
    });
    const savedRecipe = await saveCachedRecipe(generated);
    rememberLastViewedRecipe(userId, savedRecipe);
    await saveIngredientSession(userId, combinedText, [savedRecipe.title]);
    const affiliateItems = await getAffiliateItemsByTags(savedRecipe.tags, 2);

    await logSearch({
      lineUserId: userId,
      inputType: 'text',
      queryText,
      detectedIngredients: combinedIngredients,
      matchedRecipeId: savedRecipe.id,
    });

    const flexMessage = buildRecipeCarousel(savedRecipe, affiliateItems);
    flexMessage.quickReply = {
      items: [
        {
          type: 'action',
          action: {
            type: 'message',
            label: '🍳 แนะนำเมนูอื่นจากวัตถุดิบเดิม',
            text: 'สุ่มเมนูจากสิ่งที่คุณมี',
          },
        },
        {
          type: 'action',
          action: {
            type: 'postback',
            label: '🔄 เปลี่ยนวัตถุดิบใหม่',
            data: 'action=change_ingredients',
            displayText: 'เปลี่ยนวัตถุดิบใหม่',
          },
        },
      ],
    };
    await replyMessages(event.replyToken, [flexMessage]);
    return;
  }

  // Flow A.2: ตรวจจับคำทักทาย/ขอบคุณ และคำถามต่อยอดเรื่องการทำอาหาร (Q&A)
  if (GREETING_OR_THANKS_PATTERN.test(queryText)) {
    await replyText(event.replyToken, getFriendlyCasualReply(queryText));
    return;
  }

  if (isCookingQuestion(queryText)) {
    const lastRecipe = await getLastViewedRecipe(userId);
    const answer = await answerCookingQuestion(queryText, {
      lastRecipe,
      equipmentNames,
    });

    await logSearch({
      lineUserId: userId,
      inputType: 'text',
      queryText,
      matchedRecipeId: lastRecipe?.id ?? null,
    });

    const quickReplyItems: messagingApi.QuickReplyItem[] = [];
    if (lastRecipe) {
      quickReplyItems.push({
        type: 'action',
        action: {
          type: 'postback',
          label: '📖 ดูสูตรเดิม',
          data: `action=select&recipeId=${lastRecipe.id}`,
          displayText: `ดูสูตร ${lastRecipe.title}`,
        },
      });
    }
    quickReplyItems.push({
      type: 'action',
      action: {
        type: 'postback',
        label: '🎲 สุ่มเมนูอื่น',
        data: 'action=random_challenge',
        displayText: 'สุ่มเมนูอื่นให้หน่อย',
      },
    });

    await replyText(event.replyToken, answer, { items: quickReplyItems });
    return;
  }

  // Flow A.3: การค้นหาปกติ — ตรวจสอบ Cache ใน Supabase ก่อน (รองรับคำคล้าย/หลายสูตร)
  const fromIngredients = isIngredientListQuery(queryText);

  if (fromIngredients) {
    await recommendFromIngredientsAndReply(event.replyToken, userId, queryText, {
      excludedTitles: [],
      fromRememberedSession: false,
      inputType: 'text',
    });
    return;
  }

  if (!fromIngredients) {
    const { exactMatch, matches } = await searchCachedRecipes(queryText, 5);

    if (matches.length > 1 || (matches.length === 1 && !exactMatch)) {
      await logSearch({
        lineUserId: userId,
        inputType: 'text',
        queryText,
      });

      const choiceMessage = buildRecipeChoiceMessage(queryText, matches);
      await replyMessages(event.replyToken, [choiceMessage]);
      return;
    }

    if (exactMatch) {
      rememberLastViewedRecipe(userId, exactMatch);
      await incrementSearchCount(exactMatch.id, exactMatch.search_count);
      const affiliateItems = await getAffiliateItemsByTags(exactMatch.tags, 2);

      await logSearch({
        lineUserId: userId,
        inputType: 'text',
        queryText,
        matchedRecipeId: exactMatch.id,
      });

      const flexMessage = buildRecipeCarousel(exactMatch, affiliateItems);
      await replyMessages(event.replyToken, [flexMessage]);
      return;
    }
  }

  // Cache Miss -> ใช้ Smart Router ให้ Gemini แยกเองว่าเป็น "คุย/ถามต่อยอด" หรือ "ขอสูตรเมนูใหม่"
  const lastRecipe = await getLastViewedRecipe(userId);
  const smartResult = await respondChatOrGenerateRecipe(queryText, {
    lastRecipe,
    equipmentNames,
  });

  if (smartResult.kind === 'chat') {
    await logSearch({
      lineUserId: userId,
      inputType: 'text',
      queryText,
      matchedRecipeId: lastRecipe?.id ?? null,
    });

    const quickReplyItems: messagingApi.QuickReplyItem[] = [];
    if (lastRecipe) {
      quickReplyItems.push({
        type: 'action',
        action: {
          type: 'postback',
          label: '📖 ดูสูตรเดิม',
          data: `action=select&recipeId=${lastRecipe.id}`,
          displayText: `ดูสูตร ${lastRecipe.title}`,
        },
      });
    }
    quickReplyItems.push({
      type: 'action',
      action: {
        type: 'postback',
        label: '🎲 สุ่มเมนูอื่น',
        data: 'action=random_challenge',
        displayText: 'สุ่มเมนูอื่นให้หน่อย',
      },
    });

    await replyText(event.replyToken, smartResult.reply, {
      items: quickReplyItems,
    });
    return;
  }

  const savedRecipe = await saveCachedRecipe(smartResult.recipe);
  rememberLastViewedRecipe(userId, savedRecipe);
  const affiliateItems = await getAffiliateItemsByTags(savedRecipe.tags, 2);

  await logSearch({
    lineUserId: userId,
    inputType: 'text',
    queryText,
    matchedRecipeId: savedRecipe.id,
  });

  const flexMessage = buildRecipeCarousel(savedRecipe, affiliateItems);
  await replyMessages(event.replyToken, [flexMessage]);
}

async function handleImageMessage(event: MessageEvent): Promise<void> {
  if (event.message.type !== 'image') return;

  const userId = event.source.userId ?? 'anonymous';
  const { base64, mimeType } = await downloadImageAsBase64(event.message.id);
  const ingredients = await detectIngredientsFromImage(base64, mimeType);

  await logSearch({
    lineUserId: userId,
    inputType: 'image',
    detectedIngredients: ingredients,
  });

  if (ingredients.length === 0) {
    await clearPendingIngredients(userId);
    await replyText(
      event.replyToken,
      'ยังไม่เห็นวัตถุดิบทำอาหารชัดเจนในรูปนี้ครับ ลองถ่ายให้เห็นวัตถุดิบชัดขึ้น หรือพิมพ์ชื่อวัตถุดิบที่มีส่งมาได้เลย!'
    );
    return;
  }

  await setPendingIngredients(userId, ingredients);
  const confirmMessage = buildConfirmIngredientsMessage(ingredients);
  await replyMessages(event.replyToken, [confirmMessage]);
}

async function handlePostback(event: PostbackEvent): Promise<void> {
  const userId = event.source.userId ?? 'anonymous';
  const rawData = event.postback.data.trim();

  // Equipment direct postbacks from UI Kit (toggle_equip=..., save_equipment, skip_equipment)
  if (rawData.startsWith('toggle_equip=')) {
    const key = rawData.replace('toggle_equip=', '').trim();
    if (isEquipmentKey(key)) {
      const updated = await toggleUserEquipment(userId, key);
      await replyMessages(event.replyToken, [buildEquipmentSettingsCard(updated)]);
    }
    return;
  }

  if (rawData === 'save_equipment') {
    const saved = await getUserEquipment(userId);
    const names = formatEquipmentNames(saved);
    const summary =
      names.length > 0
        ? `บันทึกเครื่องครัวเรียบร้อยครับ! ✅\nอุปกรณ์ของคุณ: ${names.join(', ')}\n\nต่อไปเชฟจะคัดสูตรที่ทำได้จริงด้วยอุปกรณ์เหล่านี้ให้นะครับ 🍳`
        : 'บันทึกเรียบร้อยครับ! (ไม่ได้จำกัดอุปกรณ์ — เชฟจะแนะนำสูตรให้ครบทุกเตาเลยครับ 🍳)';
    await replyText(event.replyToken, summary);
    return;
  }

  if (rawData === 'skip_equipment') {
    await setUserEquipment(userId, []);
    await replyText(
      event.replyToken,
      'รับทราบครับ! มีครบทุกอุปกรณ์แบบนี้ทำได้ทุกเมนูเลย 🍳 ลองพิมพ์ชื่อเมนู หรือส่งรูปตู้เย็นมาได้เลยครับ!'
    );
    return;
  }

  const params = new URLSearchParams(rawData);
  const action = params.get('action');

  // ถ้าผู้ใช้กดปุ่ม Postback อื่นระหว่างรอพิมพ์วัตถุดิบ ให้เคลียร์สถานะ awaiting ออกเพื่อไม่ให้ค้าง
  if (action && (await isAwaitingIngredients(userId))) {
    await setAwaitingIngredients(userId, false);
  }

  // Rich Menu actions (UI Kit)
  if (action === 'cook_from_fridge') {
    await clearPendingIngredients(userId);
    await replyMessages(event.replyToken, [buildFridgePromptMessage()]);
    return;
  }

  if (action === 'change_ingredients') {
    await setAwaitingIngredients(userId, true);
    await replyText(
      event.replyToken,
      'ได้เลยครับ! คุณมีวัตถุดิบอะไรบ้างครับ? พิมพ์บอกเชฟมาได้เลย เช่น หมู ไก่ เนื้อ ไข่ ผักกาด (หรือส่งรูปวัตถุดิบมาก็ได้นะ)'
    );
    return;
  }

  if (action === 'random_challenge') {
    await handleRandomChallenge(event.replyToken, userId);
    return;
  }

  if (action === 'quick_10min') {
    await handleQuick10Min(event.replyToken, userId);
    return;
  }

  if (action === 'spoon_guide') {
    await replyMessages(event.replyToken, [buildSpoonGuideCard()]);
    return;
  }

  if (action === 'dorm_gear') {
    const gearAffiliate = await getAffiliateItemsByTags(['กระทะ', 'หม้อทอด', 'general'], 2);
    await replyMessages(event.replyToken, [buildDormGearCard(gearAffiliate)]);
    return;
  }

  if (action === 'budget_50') {
    await handleBudget50(event.replyToken, userId);
    return;
  }

  // Rich Menu v2: ปุ่ม "แคล & โปรตีน" + ตัวกรองแคลต่ำ / โปรตีนสูง
  if (action === 'cal_protein') {
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=cal_protein',
    });
    await replyMessages(event.replyToken, [buildCalorieProteinCard()]);
    return;
  }

  if (action === 'low_cal_recipes') {
    const equipment = await getUserEquipment(userId);
    const recipes = await getLowCalRecipes(350, equipment, 5);
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=low_cal_recipes',
    });
    if (recipes.length > 0) {
      await replyMessages(event.replyToken, [
        buildRecipeChoiceMessage('เมนูแคลต่ำ (< 350 kcal)', recipes),
      ]);
      return;
    }
    await handleRandomChallenge(event.replyToken, userId);
    return;
  }

  if (action === 'high_protein_recipes') {
    const equipment = await getUserEquipment(userId);
    const recipes = await getHighProteinRecipes(equipment, 5);
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=high_protein_recipes',
    });
    if (recipes.length > 0) {
      await replyMessages(event.replyToken, [
        buildRecipeChoiceMessage('เมนูโปรตีนสูงทำง่าย', recipes),
      ]);
      return;
    }
    await handleRandomChallenge(event.replyToken, userId);
    return;
  }

  // Rich Menu v3: ปุ่ม "เมนูง่ายๆ ท็อป 10"
  if (action === 'top_10_easy') {
    const equipment = await getUserEquipment(userId);
    const topRecipes = await getTopEasyRecipes(equipment, 10);
    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: 'action=top_10_easy',
    });
    if (topRecipes.length > 0) {
      await replyMessages(event.replyToken, [buildTop10EasyCarousel(topRecipes)]);
      return;
    }
    await handleRandomChallenge(event.replyToken, userId);
    return;
  }

  if (action === 'open_equipment') {
    const equipment = await getUserEquipment(userId);
    await replyMessages(event.replyToken, [buildEquipmentSettingsCard(equipment)]);
    return;
  }

  if (action === 'help_guide') {
    await replyMessages(event.replyToken, [buildHelpGuideCard()]);
    return;
  }

  // กดเลือกสูตรจากการ์ดตัวเลือก (0 AI cost)
  if (action === 'select') {
    const recipeId = params.get('recipeId');
    if (!recipeId) return;

    const recipe = await getRecipeById(recipeId);
    if (!recipe) {
      await replyText(
        event.replyToken,
        'ไม่พบสูตรอาหารนี้ในระบบแล้วครับ ลองพิมพ์ชื่อเมนูใหม่อีกครั้งนะ'
      );
      return;
    }

    rememberLastViewedRecipe(userId, recipe);
    await incrementSearchCount(recipe.id, recipe.search_count);
    const affiliateItems = await getAffiliateItemsByTags(recipe.tags, 2);

    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: rawData,
      matchedRecipeId: recipe.id,
    });

    const flexMessage = buildRecipeCarousel(recipe, affiliateItems);
    await replyMessages(event.replyToken, [flexMessage]);
    return;
  }

  // กดปุ่มให้ AI คิดสูตรใหม่แทนสูตรในคลัง
  if (action === 'ai_generate') {
    const query = params.get('q')?.trim();
    if (!query) return;

    const userEquipment = await getUserEquipment(userId);
    const equipmentNames = formatEquipmentNames(userEquipment);
    const generated = await generateRecipe(query, {
      fromIngredients: false,
      equipmentNames,
    });
    const savedRecipe = await saveCachedRecipe(generated);
    const affiliateItems = await getAffiliateItemsByTags(savedRecipe.tags, 2);

    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: query,
      matchedRecipeId: savedRecipe.id,
    });

    const flexMessage = buildRecipeCarousel(savedRecipe, affiliateItems);
    await replyMessages(event.replyToken, [flexMessage]);
    return;
  }

  // Flow C: ปรับจำนวนคนกิน (0 AI cost)
  if (action === 'scale') {
    const recipeId = params.get('recipeId');
    const servings = Number(params.get('servings'));

    if (!recipeId || !Number.isFinite(servings) || servings <= 0) {
      await replyText(
        event.replyToken,
        'ข้อมูลสำหรับปรับจำนวนคนกินไม่ถูกต้องครับ ลองค้นหาเมนูใหม่อีกครั้งนะ'
      );
      return;
    }

    const recipe = await getRecipeById(recipeId);
    if (!recipe) {
      await replyText(
        event.replyToken,
        'ไม่พบสูตรอาหารนี้ในระบบแล้วครับ ลองพิมพ์ชื่อเมนูใหม่อีกครั้งนะ'
      );
      return;
    }

    const scaledRecipe = scaleRecipe(recipe, servings);
    const affiliateItems = await getAffiliateItemsByTags(recipe.tags, 2);

    await logSearch({
      lineUserId: userId,
      inputType: 'postback',
      queryText: rawData,
      matchedRecipeId: recipe.id,
    });

    const flexMessage = buildRecipeCarousel(scaledRecipe, affiliateItems);
    await replyMessages(event.replyToken, [flexMessage]);
  }
}

async function handleEvent(event: WebhookEvent): Promise<void> {
  try {
    if (event.type === 'follow') {
      await replyMessages(event.replyToken, [buildOnboardingCarousel()]);
      return;
    }

    if (event.type === 'message') {
      if (event.message.type === 'text') {
        await handleTextMessage(event);
        return;
      }
      if (event.message.type === 'image') {
        await handleImageMessage(event);
        return;
      }
      await replyText(
        event.replyToken,
        'ตอนนี้รองรับข้อความและรูปภาพวัตถุดิบครับ ลองพิมพ์ชื่อเมนูหรือส่งรูปตู้เย็นมาได้เลย!'
      );
      return;
    }

    if (event.type === 'postback') {
      await handlePostback(event);
    }
  } catch (error) {
    console.error('Error handling LINE webhook event:', error);
    if ('replyToken' in event && event.replyToken) {
      try {
        await replyText(
          event.replyToken,
          'ขออภัยครับ ระบบขัดข้องชั่วคราว ลองส่งใหม่อีกครั้งในอีกสักครู่นะครับ 🙏'
        );
      } catch (replyError) {
        console.error('Failed to send fallback error reply:', replyError);
      }
    }
  }
}

// LINE Webhook endpoint: ใช้ LINE middleware ตรวจสอบ X-Line-Signature โดยตรง
// ห้ามใส่ express.json() ไว้ก่อนหน้า route นี้ เพื่อให้ middleware อ่าน raw body ได้ถูกต้อง
app.post(
  '/webhook',
  middleware(lineMiddlewareConfig),
  async (req: Request, res: Response) => {
    const events: WebhookEvent[] = Array.isArray(req.body?.events)
      ? req.body.events
      : [];

    await Promise.all(events.map((event) => handleEvent(event)));
    res.status(200).json({ status: 'ok' });
  }
);

// Error handler สำหรับ LINE Signature / JSON Parse Error
app.use(
  (err: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (err instanceof SignatureValidationFailed) {
      res.status(401).json({ error: 'Invalid LINE signature' });
      return;
    }
    if (err instanceof JSONParseError) {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
    next(err);
  }
);

app.listen(env.PORT, () => {
  console.log(`LINE Recipe Bot server is running on http://localhost:${env.PORT}`);
  console.log(`Webhook endpoint: POST http://localhost:${env.PORT}/webhook`);
});
