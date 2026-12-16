import { messagingApi } from '@line/bot-sdk';
import { env } from '../config/env';
import { formatAmount, scaleRecipe } from '../services/recipe.service';
import { AffiliateItem, Ingredient, RecipeRecord } from '../types/recipe';

interface IconSpec {
  file: string;
  aspectRatio: string;
  size: 'xxs' | 'xs';
  label: string;
}

const SPOON_KEY_ICON_FILES: Record<string, IconSpec> = {
  // Legacy spoon_key aliases
  '1_full': {
    file: 'spoon_full.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงเต็มช้อนกินข้าว',
  },
  '1_2': {
    file: 'spoon_half.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงครึ่งช้อนกินข้าว',
  },
  '1_3': {
    file: 'spoon_third.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวง 1/3 ช้อน (ปลายช้อน)',
  },
  '1_heap': {
    file: 'spoon_heaped.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงช้อนกินข้าวพูน',
  },
  // Direct icon_key names
  spoon_full: {
    file: 'spoon_full.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงเต็มช้อนกินข้าว',
  },
  spoon_half: {
    file: 'spoon_half.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงครึ่งช้อนกินข้าว',
  },
  spoon_third: {
    file: 'spoon_third.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวง 1/3 ช้อน (ปลายช้อน)',
  },
  spoon_heaped: {
    file: 'spoon_heaped.png',
    aspectRatio: '3:1',
    size: 'xs',
    label: '🥄 ตวงช้อนกินข้าวพูน',
  },
  hand_palm: {
    file: 'hand_palm.png',
    aspectRatio: '1:1',
    size: 'xxs',
    label: '✋ กะขนาดฝ่ามือ',
  },
  hand_fist: {
    file: 'hand_fist.png',
    aspectRatio: '1:1',
    size: 'xxs',
    label: '✊ กะขนาดกำมือ',
  },
};

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}

function isValidHttpsUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function inferSpoonKey(item: Ingredient): string | null {
  if (item.icon_key && SPOON_KEY_ICON_FILES[item.icon_key]) {
    return item.icon_key;
  }

  if (item.spoon_key && SPOON_KEY_ICON_FILES[item.spoon_key]) {
    // Re-evaluate spoon icon if amount was scaled down to a fraction (e.g. 1 -> 0.5)
    if (
      item.spoon_key === '1_full' ||
      item.spoon_key === '1_2' ||
      item.spoon_key === '1_3'
    ) {
      if (item.amount <= 0.36) return '1_3';
      if (item.amount <= 0.7) return '1_2';
      return '1_full';
    }
    return item.spoon_key;
  }

  const unit = (item.unit || '').toLowerCase();
  const name = (item.name || '').toLowerCase();

  if (unit.includes('ฝ่ามือ')) return 'hand_palm';
  if (unit.includes('กำมือ')) return 'hand_fist';

  if (unit.includes('พูน')) return '1_heap';
  if (
    unit.includes('ช้อน') ||
    unit.includes('ปลายช้อน') ||
    unit.includes('1/3') ||
    unit.includes('2/3')
  ) {
    if (item.amount <= 0.36) return '1_3';
    if (item.amount <= 0.7) return '1_2';
    return '1_full';
  }

  if (
    unit.includes('กรัม') &&
    /(หมู|ไก่|เนื้อ|ปลา|กุ้ง|สันใน|สันคอ|อกไก่|สามชั้น)/.test(name)
  ) {
    return 'hand_palm';
  }

  if (
    /(กะเพรา|โหระพา|ผักบุ้ง|ผักกาด|คะน้า|กะหล่ำ|ผักรวม)/.test(name) &&
    !unit.includes('ฟอง') &&
    !unit.includes('ตัว')
  ) {
    return 'hand_fist';
  }

  return null;
}

function formatIngredientAmountText(
  item: Ingredient,
  resolvedKey: string | null
): string {
  const unit = item.unit.trim();
  const amountStr = formatAmount(item.amount);

  // Convert raw gram meat entries into dorm-friendly palm measure with (~grams)
  if (
    resolvedKey === 'hand_palm' &&
    unit.startsWith('กรัม') &&
    !unit.includes('ฝ่ามือ')
  ) {
    const palms = Math.max(0.5, Math.round((item.amount / 150) * 2) / 2);
    return `${formatAmount(palms)} ฝ่ามือ (~${amountStr} ก.)`;
  }

  return `${amountStr} ${unit}`;
}

function buildSpoonVisualRow(
  item: Ingredient,
  resolvedKey: string | null
): messagingApi.FlexComponent | null {
  if (!resolvedKey) return null;
  const meta = SPOON_KEY_ICON_FILES[resolvedKey];
  if (!meta) return null;

  const iconUrl = `${env.ICON_BASE_URL}/${meta.file}`;
  if (env.ICON_BASE_URL && isValidHttpsUrl(iconUrl)) {
    const isRepeatable =
      resolvedKey === '1_full' ||
      resolvedKey === '1_heap' ||
      resolvedKey === 'spoon_full' ||
      resolvedKey === 'spoon_heaped' ||
      resolvedKey === 'hand_palm' ||
      resolvedKey === 'hand_fist';

    const explicitCount =
      typeof item.icon_count === 'number' && Number.isFinite(item.icon_count) && item.icon_count > 0
        ? Math.max(1, Math.min(4, Math.round(item.icon_count)))
        : null;

    const iconCount =
      explicitCount ??
      (isRepeatable
        ? Math.max(1, Math.min(4, Math.round(item.amount >= 50 ? item.amount / 150 : item.amount)))
        : 1);

    const icons: messagingApi.FlexComponent[] = Array.from(
      { length: iconCount },
      () => ({
        type: 'image',
        url: iconUrl,
        size: meta.size,
        aspectRatio: meta.aspectRatio,
        flex: 0,
      })
    );

    return {
      type: 'box',
      layout: 'horizontal',
      justifyContent: 'flex-end',
      spacing: 'xs',
      margin: 'xs',
      contents: icons,
    };
  }

  return {
    type: 'text',
    text: meta.label,
    size: 'xxs',
    color: '#94A3B8',
    align: 'end',
  };
}

export function buildConfirmIngredientsQuickReply(): messagingApi.QuickReply {
  return {
    items: [
      {
        type: 'action',
        action: {
          type: 'message',
          label: 'ยืนยันหาสูตร',
          text: 'ยืนยัน',
        },
      },
      {
        type: 'action',
        action: {
          type: 'message',
          label: 'ยกเลิก',
          text: 'ยกเลิก',
        },
      },
    ],
  };
}

export function buildConfirmIngredientsMessage(
  ingredients: string[]
): messagingApi.TextMessage {
  const listText = ingredients.join(', ');
  return {
    type: 'text',
    text: `ในตู้เย็นเห็น: ${listText} — ถูกต้องไหมครับ? กด 'ยืนยันหาสูตร' หรือพิมพ์เพิ่มของที่อยู่ในถุงได้เลย`,
    quickReply: buildConfirmIngredientsQuickReply(),
  };
}

function buildIngredientsBubble(recipe: RecipeRecord): messagingApi.FlexBubble {
  // แปลงปริมาณทุกสูตรให้แสดงเป็น "ปริมาณต่อ 1 คน (1 จาน)" เสมอตาม UI Kit
  const oneServingRecipe =
    recipe.servings > 1 ? scaleRecipe(recipe, 1) : { ...recipe, servings: 1 };

  const ingredientRows: messagingApi.FlexComponent[] = [];

  oneServingRecipe.ingredients.forEach((item, index) => {
    const resolvedKey = inferSpoonKey(item);
    const visualRow = buildSpoonVisualRow(item, resolvedKey);
    const amountText = formatIngredientAmountText(item, resolvedKey);

    const rowContents: messagingApi.FlexComponent[] = [
      {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        contents: [
          {
            type: 'text',
            text: `• ${item.name}`,
            size: 'sm',
            color: '#1E293B',
            weight: 'bold',
            wrap: true,
            flex: 5,
          },
          {
            type: 'text',
            text: amountText,
            size: 'sm',
            color: '#DF5200',
            weight: 'bold',
            align: 'end',
            wrap: true,
            flex: 5,
          },
        ],
      },
    ];

    if (visualRow) {
      rowContents.push(visualRow);
    }

    ingredientRows.push({
      type: 'box',
      layout: 'vertical',
      contents: rowContents,
    });

    if (index < oneServingRecipe.ingredients.length - 1) {
      ingredientRows.push({ type: 'separator', color: '#F1F5F9' });
    }
  });

  if (ingredientRows.length > 0) {
    ingredientRows.push({
      type: 'text',
      text: '* สัดส่วนทั้งหมดคำนวณสำหรับ 1 จาน (1 คน)',
      size: 'xxs',
      color: '#B45309',
      weight: 'bold',
      align: 'center',
      margin: 'md',
    });
  }

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#DF5200',
      paddingAll: '16px',
      contents: [
        {
          type: 'text',
          text: 'วัตถุดิบ • ปริมาณต่อ 1 คน',
          size: 'xs',
          color: '#FFEDD5',
          weight: 'bold',
        },
        {
          type: 'text',
          text: truncate(oneServingRecipe.title, 80),
          size: 'xl',
          color: '#FFFFFF',
          weight: 'bold',
          wrap: true,
          margin: 'xs',
        },
        {
          type: 'text',
          text:
            oneServingRecipe.estimated_calories_per_serving &&
            oneServingRecipe.estimated_calories_per_serving > 0
              ? `⏱ ${oneServingRecipe.prep_time_min} นาที • 🍽 ปริมาณต่อ 1 คน • 🔥 ~${oneServingRecipe.estimated_calories_per_serving} kcal`
              : `⏱ ${oneServingRecipe.prep_time_min} นาที • 🍽 ปริมาณต่อ 1 คน`,
          size: 'xs',
          color: '#FFF7ED',
          margin: 'sm',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '16px',
      contents:
        ingredientRows.length > 0
          ? ingredientRows
          : [
              {
                type: 'text',
                text: 'ไม่มีข้อมูลวัตถุดิบ',
                size: 'sm',
                color: '#888888',
              },
            ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'secondary',
          color: '#FFF7ED',
          height: 'sm',
          action: {
            type: 'postback',
            label: '🥄 ดูวิธีตวงช้อน & ฝ่ามือ',
            data: 'action=spoon_guide',
            displayText: 'ดูวิธีตวงช้อน & ฝ่ามือ',
          },
        },
      ],
    },
  };
}

function buildStepsBubble(recipe: RecipeRecord): messagingApi.FlexBubble {
  const stepComponents: messagingApi.FlexComponent[] = recipe.steps.map(
    (step, index) => {
      const normalizedStep = /^\d+\./.test(step.trim())
        ? step.trim()
        : `${index + 1}. ${step.trim()}`;

      return {
        type: 'box',
        layout: 'vertical',
        backgroundColor: index % 2 === 0 ? '#FFF8F3' : '#FFFFFF',
        cornerRadius: '8px',
        paddingAll: '10px',
        contents: [
          {
            type: 'text',
            text: normalizedStep,
            size: 'sm',
            color: '#1E293B',
            wrap: true,
          },
        ],
      };
    }
  );

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#059669',
      paddingAll: '16px',
      contents: [
        {
          type: 'text',
          text: 'ขั้นตอนการทำ',
          size: 'xs',
          color: '#D1FAE5',
          weight: 'bold',
        },
        {
          type: 'text',
          text: truncate(recipe.title, 80),
          size: 'lg',
          color: '#FFFFFF',
          weight: 'bold',
          wrap: true,
          margin: 'xs',
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '16px',
      contents:
        stepComponents.length > 0
          ? stepComponents
          : [
              {
                type: 'text',
                text: 'ไม่มีข้อมูลขั้นตอนการทำ',
                size: 'sm',
                color: '#888888',
              },
            ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '12px',
      contents: [
        ...(isValidHttpsUrl(recipe.source_url)
          ? ([
              {
                type: 'button',
                style: 'primary',
                color: '#D32F2F',
                height: 'sm',
                action: {
                  type: 'uri',
                  label: '▶ ดูคลิปวิธีทำบน YouTube',
                  uri: recipe.source_url,
                },
              },
            ] as messagingApi.FlexComponent[])
          : []),
        {
          type: 'text',
          text: 'เลื่อนขวาเพื่อดูเคล็ดลับเชฟ →',
          size: 'xs',
          color: '#64748B',
          align: 'center',
        },
      ],
    },
  };
}

function buildAffiliateSection(
  affiliateItems: AffiliateItem[]
): messagingApi.FlexComponent[] {
  if (affiliateItems.length === 0) {
    return [];
  }

  const components: messagingApi.FlexComponent[] = [
    {
      type: 'separator',
      margin: 'lg',
    },
    {
      type: 'text',
      text: 'ตัวช่วยทำเมนูนี้ให้อร่อยง่ายขึ้น',
      size: 'sm',
      weight: 'bold',
      color: '#1E293B',
      margin: 'md',
    },
  ];

  for (const item of affiliateItems) {
    const platformLabel =
      item.platform.toLowerCase() === 'shopee'
        ? 'Shopee'
        : item.platform.toLowerCase() === 'lazada'
          ? 'Lazada'
          : item.platform;
    const buttonColor =
      item.platform.toLowerCase() === 'shopee' ? '#EE4D2D' : '#0F146D';

    const itemRowContents: messagingApi.FlexComponent[] = [];

    if (isValidHttpsUrl(item.image_url)) {
      itemRowContents.push({
        type: 'image',
        url: item.image_url,
        size: 'sm',
        aspectMode: 'cover',
        aspectRatio: '1:1',
        flex: 2,
      });
    }

    itemRowContents.push({
      type: 'box',
      layout: 'vertical',
      flex: 5,
      spacing: 'xs',
      contents: [
        {
          type: 'text',
          text: truncate(item.title, 60),
          size: 'xs',
          weight: 'bold',
          color: '#1E293B',
          wrap: true,
        },
        {
          type: 'text',
          text: `${item.price_display || 'ดูราคาโปรโมชัน'} • ${platformLabel}`,
          size: 'xs',
          color: '#DF5200',
          weight: 'bold',
        },
      ],
    });

    const cardContents: messagingApi.FlexComponent[] = [
      {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        contents: itemRowContents,
      },
    ];

    if (isValidHttpsUrl(item.affiliate_url)) {
      cardContents.push({
        type: 'button',
        style: 'primary',
        color: buttonColor,
        height: 'sm',
        margin: 'sm',
        action: {
          type: 'uri',
          label: truncate(`ดูสินค้าใน ${platformLabel}`, 38),
          uri: item.affiliate_url,
        },
      });
    }

    components.push({
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#FAFAFA',
      cornerRadius: '8px',
      paddingAll: '10px',
      margin: 'sm',
      contents: cardContents,
    });
  }

  return components;
}

function buildTipsAndAffiliateBubble(
  recipe: RecipeRecord,
  affiliateItems: AffiliateItem[]
): messagingApi.FlexBubble {
  const tipsText =
    recipe.tips && recipe.tips.trim().length > 0
      ? recipe.tips.trim()
      : 'ชิมรสชาติระหว่างทำและปรับเพิ่ม-ลดเครื่องปรุงตามชอบได้เลยครับ';

  const bodyContents: messagingApi.FlexComponent[] = [
    {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#FFFDE7',
      cornerRadius: '8px',
      paddingAll: '12px',
      contents: [
        {
          type: 'text',
          text: '💡 เคล็ดลับเชฟ',
          size: 'sm',
          weight: 'bold',
          color: '#B45309',
        },
        {
          type: 'text',
          text: tipsText,
          size: 'sm',
          color: '#1E293B',
          wrap: true,
          margin: 'sm',
        },
      ],
    },
    ...buildAffiliateSection(affiliateItems),
  ];

  return {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#F59E0B',
      paddingAll: '16px',
      contents: [
        {
          type: 'text',
          text:
            affiliateItems.length > 0
              ? 'เคล็ดลับ & สินค้าแนะนำ'
              : 'เคล็ดลับเชฟ',
          size: 'xs',
          color: '#78350F',
          weight: 'bold',
        },
        {
          type: 'text',
          text: truncate(recipe.title, 80),
          size: 'lg',
          color: '#FFFFFF',
          weight: 'bold',
          wrap: true,
          margin: 'xs',
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '16px',
      contents: bodyContents,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'secondary',
          color: '#FEF3C7',
          height: 'sm',
          action: {
            type: 'message',
            label: '🍳 สุ่มเมนูจากสิ่งที่คุณมี',
            text: 'สุ่มเมนูจากสิ่งที่คุณมี',
          },
        },
        {
          type: 'button',
          style: 'primary',
          color: '#DF5200',
          height: 'sm',
          action: {
            type: 'postback',
            label: '🎲 สุ่มเมนูอื่นต่อ',
            data: 'action=random_challenge',
            displayText: 'สุ่มเมนูอื่นให้หน่อย',
          },
        },
      ],
    },
  };
}

export function buildRecipeChoiceMessage(
  query: string,
  recipes: RecipeRecord[]
): messagingApi.FlexMessage {
  const choiceCards: messagingApi.FlexComponent[] = recipes
    .slice(0, 5)
    .map((recipe) => {
      const metaParts = [`⏱ ${recipe.prep_time_min} นาที`, '🍽 ต่อ 1 คน'];
      if (
        recipe.estimated_calories_per_serving &&
        recipe.estimated_calories_per_serving > 0
      ) {
        metaParts.push(`🔥 ~${recipe.estimated_calories_per_serving} kcal`);
      }
      if (isValidHttpsUrl(recipe.source_url)) {
        metaParts.push('▶ คลิป YouTube');
      }

      return {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#FFF8F3',
        cornerRadius: '10px',
        paddingAll: '12px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: truncate(recipe.title, 70),
            size: 'md',
            weight: 'bold',
            color: '#1E293B',
            wrap: true,
          },
          {
            type: 'text',
            text: metaParts.join(' • '),
            size: 'xs',
            color: '#64748B',
            wrap: true,
          },
          {
            type: 'button',
            style: 'primary',
            color: '#DF5200',
            height: 'sm',
            margin: 'sm',
            action: {
              type: 'postback',
              label: 'ดูสูตรนี้',
              data: `action=select&recipeId=${recipe.id}`,
              displayText: truncate(`ดูสูตร ${recipe.title}`, 280),
            },
          },
        ],
      };
    });

  const safeQueryForPostback = truncate(query.trim(), 40);
  const aiPostbackData = `action=ai_generate&q=${encodeURIComponent(safeQueryForPostback)}`;

  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    size: 'mega',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#DF5200',
      paddingAll: '16px',
      contents: [
        {
          type: 'text',
          text: `พบ ${recipes.length} สูตรในคลัง`,
          size: 'lg',
          color: '#FFFFFF',
          weight: 'bold',
        },
        {
          type: 'text',
          text: truncate(`คำค้น: "${query}" — เลือกสูตรที่อยากทำได้เลยครับ`, 90),
          size: 'xs',
          color: '#FFF7ED',
          wrap: true,
          margin: 'xs',
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      paddingAll: '14px',
      contents: choiceCards,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'secondary',
          color: '#EFEFEF',
          height: 'sm',
          action: {
            type: 'postback',
            label: '✨ ให้ AI คิดสูตรใหม่แทน',
            data: aiPostbackData.slice(0, 300),
            displayText: truncate(`ให้ AI คิดสูตร "${query}" ใหม่`, 280),
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: truncate(
      `พบ ${recipes.length} สูตรสำหรับ "${query}": ${recipes.map((r) => r.title).join(', ')}`,
      390
    ),
    contents: bubble,
  };
}

export function buildRecipeCarousel(
  recipe: RecipeRecord,
  affiliateItems: AffiliateItem[]
): messagingApi.FlexMessage {
  const carousel: messagingApi.FlexCarousel = {
    type: 'carousel',
    contents: [
      buildIngredientsBubble(recipe),
      buildStepsBubble(recipe),
      buildTipsAndAffiliateBubble(recipe, affiliateItems),
    ],
  };

  return {
    type: 'flex',
    altText: truncate(`สูตรอาหาร: ${recipe.title} (ปริมาณต่อ 1 คน)`, 390),
    contents: carousel,
  };
}
