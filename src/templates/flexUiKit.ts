import { messagingApi } from '@line/bot-sdk';
import {
  AffiliateItem,
  EQUIPMENT_OPTIONS,
  EquipmentKey,
  RecipeRecord,
} from '../types/recipe';

export function buildOnboardingCarousel(): messagingApi.FlexMessage {
  const carousel: messagingApi.FlexCarousel = {
    type: 'carousel',
    contents: [
      {
        type: 'bubble',
        size: 'kilo',
        styles: {
          header: { backgroundColor: '#F59E0B' },
          body: { backgroundColor: '#F59E0B' },
          footer: { backgroundColor: '#F59E0B' },
        },
        header: {
          type: 'box',
          layout: 'vertical',
          paddingBottom: '8px',
          contents: [
            {
              type: 'text',
              text: 'ถ่ายรูปของที่มี',
              weight: 'bold',
              size: 'xl',
              color: '#78350F',
              align: 'center',
            },
            {
              type: 'text',
              text: 'เดี๋ยวจัดสูตรให้เลย!',
              weight: 'bold',
              size: 'lg',
              color: '#FFFFFF',
              align: 'center',
            },
          ],
        },
        body: {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#FFFFFF',
          cornerRadius: '18px',
          borderWidth: '2px',
          borderColor: '#1E293B',
          paddingAll: '14px',
          spacing: 'sm',
          contents: [
            {
              type: 'text',
              text: 'เชฟครับ • ChefKub',
              size: 'xs',
              weight: 'bold',
              color: '#B45309',
            },
            { type: 'separator', color: '#F1F5F9' },
            {
              type: 'box',
              layout: 'vertical',
              backgroundColor: '#FEF3C7',
              borderColor: '#F59E0B',
              borderWidth: '1px',
              cornerRadius: '10px',
              paddingAll: '10px',
              contents: [
                {
                  type: 'text',
                  text: '📸 รูปของในตู้เย็น',
                  size: 'xs',
                  weight: 'bold',
                  color: '#92400E',
                },
                {
                  type: 'text',
                  text: '(ส่งรูปหรือพิมพ์วัตถุดิบมาได้เลย)',
                  size: 'xxs',
                  color: '#64748B',
                  margin: 'xs',
                },
              ],
            },
            {
              type: 'text',
              text: 'บอทส่องเจอ: กุ้งสด • วุ้นเส้น • ผักกาด',
              size: 'xxs',
              weight: 'bold',
              color: '#065F46',
              wrap: true,
            },
            {
              type: 'box',
              layout: 'vertical',
              backgroundColor: '#F8FAFC',
              borderColor: '#E2E8F0',
              borderWidth: '1px',
              cornerRadius: '10px',
              paddingAll: '10px',
              contents: [
                {
                  type: 'text',
                  text: 'ได้เมนูแนะนำ:',
                  size: 'xxs',
                  weight: 'bold',
                  color: '#DF5200',
                },
                {
                  type: 'text',
                  text: 'สุกี้แห้งกุ้งทำง่าย',
                  size: 'sm',
                  weight: 'bold',
                  color: '#0F172A',
                },
                {
                  type: 'text',
                  text: '12 นาที • สูตรจริง YouTube',
                  size: 'xxs',
                  color: '#64748B',
                },
              ],
            },
          ],
        },
        footer: {
          type: 'box',
          layout: 'vertical',
          paddingTop: '10px',
          contents: [
            {
              type: 'button',
              style: 'secondary',
              color: '#FFFFFF',
              height: 'sm',
              action: {
                type: 'message',
                label: 'ลองพิมพ์วัตถุดิบ',
                text: 'มีหมู ไข่ กระเทียม',
              },
            },
          ],
        },
      },
      {
        type: 'bubble',
        size: 'kilo',
        styles: {
          header: { backgroundColor: '#F59E0B' },
          body: { backgroundColor: '#F59E0B' },
          footer: { backgroundColor: '#F59E0B' },
        },
        header: {
          type: 'box',
          layout: 'vertical',
          paddingBottom: '8px',
          contents: [
            {
              type: 'text',
              text: 'ไม่ง้อตาชั่ง!',
              weight: 'bold',
              size: 'xl',
              color: '#78350F',
              align: 'center',
            },
            {
              type: 'text',
              text: 'ตวงง่ายด้วยช้อน & มือ',
              weight: 'bold',
              size: 'lg',
              color: '#FFFFFF',
              align: 'center',
            },
          ],
        },
        body: {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#FFFFFF',
          cornerRadius: '18px',
          borderWidth: '2px',
          borderColor: '#1E293B',
          paddingAll: '14px',
          spacing: 'sm',
          contents: [
            {
              type: 'text',
              text: '4 มาตรวัดคู่ใจในครัว',
              size: 'sm',
              weight: 'bold',
              color: '#B45309',
              align: 'center',
            },
            {
              type: 'text',
              text: '✋ ฝ่ามือ — เนื้อหมู/ไก่หั่นชิ้น',
              size: 'xs',
              color: '#0F172A',
              wrap: true,
            },
            {
              type: 'text',
              text: '✊ กำมือ — ผักใบ / กะเพรา',
              size: 'xs',
              color: '#0F172A',
              wrap: true,
            },
            {
              type: 'text',
              text: '🥄 ช้อนกินข้าว — ครึ่ง / เต็ม / 1/3 ช้อน',
              size: 'xs',
              color: '#0F172A',
              wrap: true,
            },
            {
              type: 'text',
              text: '🥄 ช้อนพูน — หมูสับ / กระเทียมสับ',
              size: 'xs',
              color: '#0F172A',
              wrap: true,
            },
            { type: 'separator', color: '#F1F5F9' },
            {
              type: 'text',
              text: '+ มีเทียบ (~กรัม) ในวงเล็บทุกเมนู',
              size: 'xxs',
              weight: 'bold',
              color: '#059669',
              align: 'center',
            },
          ],
        },
        footer: {
          type: 'box',
          layout: 'vertical',
          paddingTop: '10px',
          contents: [
            {
              type: 'button',
              style: 'secondary',
              color: '#FFFFFF',
              height: 'sm',
              action: {
                type: 'postback',
                label: 'ดูวิธีตวงช้อน & ฝ่ามือ',
                data: 'action=spoon_guide',
                displayText: 'ดูวิธีตวงช้อน & ฝ่ามือ',
              },
            },
          ],
        },
      },
      {
        type: 'bubble',
        size: 'kilo',
        styles: {
          header: { backgroundColor: '#F59E0B' },
          body: { backgroundColor: '#F59E0B' },
          footer: { backgroundColor: '#F59E0B' },
        },
        header: {
          type: 'box',
          layout: 'vertical',
          paddingBottom: '8px',
          contents: [
            {
              type: 'text',
              text: 'ตั้งค่าอุปกรณ์ที่มี',
              weight: 'bold',
              size: 'xl',
              color: '#78350F',
              align: 'center',
            },
            {
              type: 'text',
              text: 'ระบบจำให้ ส่งเมนูตรงเตา!',
              weight: 'bold',
              size: 'lg',
              color: '#FFFFFF',
              align: 'center',
            },
          ],
        },
        body: {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#FFFFFF',
          cornerRadius: '18px',
          borderWidth: '2px',
          borderColor: '#1E293B',
          paddingAll: '14px',
          spacing: 'sm',
          contents: [
            {
              type: 'text',
              text: 'ในครัวคุณมีอุปกรณ์อะไรบ้าง?',
              size: 'xs',
              weight: 'bold',
              color: '#B45309',
              align: 'center',
            },
            {
              type: 'text',
              text: 'เลือกครั้งเดียว บอทคัดสูตรให้เข้ากับเตา',
              size: 'xxs',
              color: '#64748B',
              align: 'center',
            },
            {
              type: 'text',
              text: '• กระทะไฟฟ้า / เตาแก๊ส\n• หม้อหุงข้าว\n• ไมโครเวฟ\n• หม้อทอดไร้น้ำมัน',
              size: 'xs',
              color: '#334155',
              wrap: true,
            },
            {
              type: 'box',
              layout: 'vertical',
              backgroundColor: '#F0FDF4',
              cornerRadius: '8px',
              paddingAll: '6px',
              contents: [
                {
                  type: 'text',
                  text: 'ถ้ามีครบทุกอย่าง กดข้ามได้เลยครับ',
                  size: 'xxs',
                  weight: 'bold',
                  color: '#065F46',
                  align: 'center',
                },
              ],
            },
          ],
        },
        footer: {
          type: 'box',
          layout: 'vertical',
          paddingTop: '10px',
          contents: [
            {
              type: 'button',
              style: 'secondary',
              color: '#FFFFFF',
              height: 'sm',
              action: {
                type: 'postback',
                label: 'เลือกอุปกรณ์ที่มี (หรือข้าม)',
                data: 'action=open_equipment',
                displayText: 'ตั้งค่าเตาและอุปกรณ์ที่มี',
              },
            },
          ],
        },
      },
    ],
  };

  return {
    type: 'flex',
    altText: 'ยินดีต้อนรับสู่ เชฟครับ • ChefKub! ถ่ายรูปของที่มี หรือพิมพ์ชื่อเมนูได้เลยครับ',
    contents: carousel,
  };
}

export function buildEquipmentSettingsCard(
  selected: EquipmentKey[]
): messagingApi.FlexMessage {
  const selectedSet = new Set(selected);

  const buttons: messagingApi.FlexComponent[] = EQUIPMENT_OPTIONS.map((option) => {
    const isSelected = selectedSet.has(option.key);
    return {
      type: 'button',
      style: isSelected ? 'primary' : 'secondary',
      color: isSelected ? '#059669' : '#F1F5F9',
      height: 'sm',
      action: {
        type: 'postback',
        label: isSelected ? `✅ ${option.label}` : option.label,
        data: `toggle_equip=${option.key}`,
      },
    };
  });

  const statusText =
    selected.length > 0
      ? `เลือกแล้ว ${selected.length} อย่าง — กดซ้ำเพื่อยกเลิก หรือกด "บันทึก"`
      : 'แตะเลือกเครื่องครัวที่มี (เลือกได้หลายอย่าง)';

  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    size: 'kilo',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#F59E0B',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: '⚙️ ตั้งค่าเครื่องครัวที่มี',
          size: 'md',
          weight: 'bold',
          color: '#FFFFFF',
          align: 'center',
        },
        {
          type: 'text',
          text: 'ระบบจำให้และส่งเมนูที่ตรงกับเตาของคุณ',
          size: 'xxs',
          color: '#78350F',
          align: 'center',
          margin: 'xs',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: statusText,
          size: 'xxs',
          color: '#64748B',
          align: 'center',
          wrap: true,
        },
        ...buttons,
      ],
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#DF5200',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'บันทึก',
            data: 'save_equipment',
            displayText: 'บันทึกการตั้งค่าเตา',
          },
        },
        {
          type: 'button',
          style: 'secondary',
          height: 'sm',
          action: {
            type: 'postback',
            label: 'มีครบ (ข้าม)',
            data: 'skip_equipment',
            displayText: 'มีอุปกรณ์ครบทุกอย่าง',
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: '⚙️ ตั้งค่าเครื่องครัวที่มี — เลือกอุปกรณ์ที่มีได้เลยครับ',
    contents: bubble,
  };
}

export function buildHelpGuideCard(): messagingApi.FlexMessage {
  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    size: 'kilo',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#059669',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: '📖 วิธีใช้งาน เชฟครับ • ChefKub',
          size: 'md',
          weight: 'bold',
          color: '#FFFFFF',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: '1. คิดเมนูจากของที่มี: พิมพ์ชื่อวัตถุดิบในแชท หรือส่งรูปของในตู้เย็นมาให้บอทส่องได้เลย',
          size: 'xs',
          wrap: true,
          color: '#1E293B',
        },
        {
          type: 'text',
          text: '2. กินอะไรดี? (สุ่มเมนู): คิดไม่ออกกดสุ่มเมนูชาเลนจ์บนเมนูด้านล่าง บอทจะสุ่มสูตรทำง่ายให้ทันที',
          size: 'xs',
          wrap: true,
          color: '#1E293B',
        },
        {
          type: 'text',
          text: '3. อ่านหน่วยตวงไม่ง้อตาชั่ง: เนื้อชิ้นดูเป็น ฝ่ามือ • ผักดูเป็น กำมือ • เครื่องปรุง/หมูสับดูเป็น ช้อนกินข้าว (มีเทียบ ~กรัม ในวงเล็บ)',
          size: 'xs',
          wrap: true,
          color: '#1E293B',
        },
        {
          type: 'text',
          text: '4. ตั้งค่าเตาที่มี: กด ตั้งค่าเตา เพื่อเลือกเครื่องครัวที่มี ระบบจะจำไว้และส่งแต่เมนูที่ทำได้จริง',
          size: 'xs',
          wrap: true,
          color: '#1E293B',
        },
      ],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      spacing: 'xs',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#DF5200',
          height: 'sm',
          action: {
            type: 'postback',
            label: '🎲 ลองสุ่มเมนูเลย',
            data: 'action=random_challenge',
            displayText: 'สุ่มเมนูให้หน่อย',
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: '📖 วิธีใช้งาน เชฟครับ • ChefKub',
    contents: bubble,
  };
}

export function buildSpoonGuideCard(): messagingApi.FlexMessage {
  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    size: 'kilo',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#DF5200',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: '🥄 วิธีตวงไม่ง้อตาชั่ง',
          size: 'md',
          weight: 'bold',
          color: '#FFFFFF',
          align: 'center',
        },
        {
          type: 'text',
          text: 'ใช้ช้อนกินข้าวสแตนเลส + มือ ตวงได้ทุกเมนู!',
          size: 'xxs',
          color: '#FFEDD5',
          align: 'center',
          margin: 'xs',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      paddingAll: '14px',
      contents: [
        {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#FFF7ED',
          cornerRadius: '10px',
          paddingAll: '10px',
          spacing: 'xs',
          contents: [
            {
              type: 'text',
              text: '✋ 1 ฝ่ามือ ≈ 100–150 กรัม',
              size: 'sm',
              weight: 'bold',
              color: '#9A3412',
            },
            {
              type: 'text',
              text: 'ใช้กะเนื้อสัตว์หั่นชิ้น เช่น หมูชิ้น อกไก่ (ขนาดประมาณกลางฝ่ามือ หนา 1 ซม.)',
              size: 'xs',
              color: '#475569',
              wrap: true,
            },
          ],
        },
        {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#F0FDF4',
          cornerRadius: '10px',
          paddingAll: '10px',
          spacing: 'xs',
          contents: [
            {
              type: 'text',
              text: '✊ 1 กำมือ ≈ 30–50 กรัม',
              size: 'sm',
              weight: 'bold',
              color: '#065F46',
            },
            {
              type: 'text',
              text: 'ใช้กะผักใบ ใบกะเพรา กระเทียมไทย หรือวุ้นเส้นแช่น้ำ',
              size: 'xs',
              color: '#475569',
              wrap: true,
            },
          ],
        },
        {
          type: 'box',
          layout: 'vertical',
          backgroundColor: '#FEFCE8',
          cornerRadius: '10px',
          paddingAll: '10px',
          spacing: 'xs',
          contents: [
            {
              type: 'text',
              text: '🥄 ช้อนกินข้าว (ช้อนสั้น/ช้อนยาวปกติ)',
              size: 'sm',
              weight: 'bold',
              color: '#854D0E',
            },
            {
              type: 'text',
              text: '• 1/3 ช้อน (ปลายช้อน) ≈ 5 กรัม (น้ำตาล/ซีอิ๊วดำ)\n• ครึ่งช้อน ≈ 7–8 กรัม (น้ำปลา/ซอส)\n• 1 ช้อนเต็ม (ปาดเรียบ) ≈ 15 กรัม (น้ำมันหอย/ซอสผัด)\n• 1 ช้อนพูน ≈ 20–25 กรัม (กระเทียมสับ/หมูสับ)',
              size: 'xs',
              color: '#475569',
              wrap: true,
            },
          ],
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
          style: 'primary',
          color: '#DF5200',
          height: 'sm',
          action: {
            type: 'message',
            label: 'ลองดูสูตร หมูกระเทียมไข่ขยี้',
            text: 'หมูกระเทียมไข่ขยี้',
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: '🥄 วิธีตวงไม่ง้อตาชั่งด้วยช้อนกินข้าวและฝ่ามือ',
    contents: bubble,
  };
}

export function buildDormGearCard(
  affiliateItems: AffiliateItem[] = []
): messagingApi.FlexMessage {
  const gearRows: messagingApi.FlexComponent[] = [
    {
      type: 'text',
      text: '🍳 กระทะไฟฟ้า / กระทะเทฟลอน 24-28 ซม.\nทำได้ทั้งผัด ทอด ต้ม ใบเดียวจบใช้งานสะดวก',
      size: 'xs',
      color: '#1E293B',
      wrap: true,
    },
    {
      type: 'text',
      text: '🍚 หม้อหุงข้าวมินิ 0.8-1 ลิตร\nหุงข้าว + อุ่นแกง + ทำข้าวต้ม/ไข่ตุ๋นได้',
      size: 'xs',
      color: '#1E293B',
      wrap: true,
    },
    {
      type: 'text',
      text: '💨 หม้อทอดไร้น้ำมัน 3.5-4.5 ลิตร\nไร้ควัน ไม่เหม็นกลิ่นน้ำมัน ทำไก่ทอด/หมูกรอบง่ายมาก',
      size: 'xs',
      color: '#1E293B',
      wrap: true,
    },
  ];

  if (affiliateItems.length > 0) {
    gearRows.push({ type: 'separator', margin: 'md' });
    for (const item of affiliateItems.slice(0, 2)) {
      if (item.affiliate_url.startsWith('http')) {
        gearRows.push({
          type: 'button',
          style: 'primary',
          color: item.platform.toLowerCase() === 'shopee' ? '#EE4D2D' : '#0F146D',
          height: 'sm',
          action: {
            type: 'uri',
            label: item.title.slice(0, 36),
            uri: item.affiliate_url,
          },
        });
      }
    }
  }

  const bubble: messagingApi.FlexBubble = {
    type: 'bubble',
    size: 'kilo',
    header: {
      type: 'box',
      layout: 'vertical',
      backgroundColor: '#1E293B',
      paddingAll: '14px',
      contents: [
        {
          type: 'text',
          text: '🏠 อุปกรณ์ทำครัวคู่ใจ',
          size: 'md',
          weight: 'bold',
          color: '#FFFFFF',
          align: 'center',
        },
        {
          type: 'text',
          text: 'เลือกตั้งค่าเตาที่มี เพื่อให้เชฟคัดสูตรที่ทำได้จริง',
          size: 'xxs',
          color: '#CBD5E1',
          align: 'center',
          margin: 'xs',
          wrap: true,
        },
      ],
    },
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      paddingAll: '14px',
      contents: gearRows,
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '12px',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#F59E0B',
          height: 'sm',
          action: {
            type: 'postback',
            label: '⚙️ ตั้งค่าเตาและเครื่องครัวที่มี',
            data: 'action=open_equipment',
            displayText: 'ตั้งค่าเตา',
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: '🏠 แนะนำอุปกรณ์ทำครัวคู่ใจ และตั้งค่าเตาที่มี',
    contents: bubble,
  };
}

export function buildCalorieProteinCard(): messagingApi.FlexMessage {
  return {
    type: 'flex',
    altText: 'ตารางแคล & โปรตีน — เชฟครับ',
    contents: {
      type: 'carousel',
      contents: [
        {
          type: 'bubble',
          size: 'mega',
          header: {
            type: 'box',
            layout: 'vertical',
            backgroundColor: '#D97706',
            paddingAll: '16px',
            contents: [
              {
                type: 'text',
                text: 'การ์ด 1/3 • โปรตีนหลัก',
                size: 'xs',
                color: '#FEF3C7',
                weight: 'bold',
              },
              {
                type: 'text',
                text: 'เนื้อสัตว์ & ไข่ (ชั่งดิบ)',
                size: 'lg',
                color: '#FFFFFF',
                weight: 'bold',
                margin: 'xs',
              },
            ],
          },
          body: {
            type: 'box',
            layout: 'vertical',
            spacing: 'md',
            paddingAll: '16px',
            contents: [
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#FFFBEB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'อกไก่ดิบ 100 ก. (~ 1 ฝ่ามือ)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '110–120 kcal  |  โปรตีน 22–23 ก.',
                    size: 'xs',
                    color: '#B45309',
                    weight: 'bold',
                    margin: 'xs',
                  },
                  {
                    type: 'text',
                    text: '*ถ้าต้ม/ย่างสุก 100 ก. ~ 165 kcal / โปรตีน 31 ก.',
                    size: 'xxs',
                    color: '#6B7280',
                    margin: 'xs',
                    wrap: true,
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'หมูสันในดิบ 100 ก. (~ 1 ฝ่ามือ)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '120–125 kcal  |  โปรตีน ~21 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#FEF2F2',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'หมูสามชั้นดิบ 100 ก. (~ 1 ฝ่ามือ)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~518 kcal  |  โปรตีน ~9 ก.  |  ไขมัน ~53 ก.',
                    size: 'xs',
                    color: '#DC2626',
                    weight: 'bold',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'ไข่ไก่ 1 ฟอง (สุก)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~72 kcal  |  โปรตีน ~6.3 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'เต้าหู้ไข่ 1 หลอด (120 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~60–70 kcal  |  โปรตีน ~13 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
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
                style: 'primary',
                color: '#EA580C',
                height: 'sm',
                action: {
                  type: 'message',
                  label: 'ดูวิธีเทียบ 1 ฝ่ามือ / ช้อน',
                  text: 'วิธีตวงช้อน',
                },
              },
            ],
          },
        },
        {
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
                text: 'การ์ด 2/3 • แป้ง & เส้น',
                size: 'xs',
                color: '#D1FAE5',
                weight: 'bold',
              },
              {
                type: 'text',
                text: 'ข้าว & เส้น (พลังงานหลัก)',
                size: 'lg',
                color: '#FFFFFF',
                weight: 'bold',
                margin: 'xs',
              },
            ],
          },
          body: {
            type: 'box',
            layout: 'vertical',
            spacing: 'md',
            paddingAll: '16px',
            contents: [
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#ECFDF5',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'ข้าวสวย 100 ก. (~ 1 ทัพพีพูน)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '130 kcal  |  คาร์บ 28 ก.  |  โปรตีน 2.7 ก.',
                    size: 'xs',
                    color: '#047857',
                    weight: 'bold',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'ข้าวเหนียวนึ่ง 100 ก. (~ 1 กำมือ)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '97 kcal  |  คาร์บ 21 ก.  |  โปรตีน 2 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'วุ้นเส้นลวกสุก 100 ก. (~ 2 กำมือ)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '84 kcal  |  คาร์บ 20.7 ก.  |  โปรตีน 0 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                  {
                    type: 'text',
                    text: '*ระวัง! วุ้นเส้นแห้ง 100 ก. = 351 kcal',
                    size: 'xxs',
                    color: '#6B7280',
                    margin: 'xs',
                    wrap: true,
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#FEF2F2',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'มาม่า / บะหมี่กึ่งฯ 1 ซอง (60 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '270 kcal  |  คาร์บ 35 ก.  |  โปรตีน 7 ก.',
                    size: 'xs',
                    color: '#DC2626',
                    weight: 'bold',
                    margin: 'xs',
                  },
                  {
                    type: 'text',
                    text: 'โซเดียม ~1,640 มก. (เกินครึ่งของทั้งวัน)',
                    size: 'xxs',
                    color: '#B91C1C',
                    margin: 'xs',
                    wrap: true,
                  },
                ],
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
                style: 'primary',
                color: '#059669',
                height: 'sm',
                action: {
                  type: 'message',
                  label: 'สุ่มเมนูไม่ใส่ข้าว / เส้น',
                  text: 'สุ่มเมนูไม่ใส่ข้าวไม่ใส่เส้น',
                },
              },
            ],
          },
        },
        {
          type: 'bubble',
          size: 'mega',
          header: {
            type: 'box',
            layout: 'vertical',
            backgroundColor: '#DC2626',
            paddingAll: '16px',
            contents: [
              {
                type: 'text',
                text: 'การ์ด 3/3 • ตัวแสบซ่อนแคล',
                size: 'xs',
                color: '#FEE2E2',
                weight: 'bold',
              },
              {
                type: 'text',
                text: 'น้ำมัน & เครื่องปรุง (ช้อนกินข้าว)',
                size: 'lg',
                color: '#FFFFFF',
                weight: 'bold',
                margin: 'xs',
              },
            ],
          },
          body: {
            type: 'box',
            layout: 'vertical',
            spacing: 'md',
            paddingAll: '16px',
            contents: [
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#FEF2F2',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'น้ำมันพืช 1 ช้อนเต็ม (~14 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '120 kcal  |  ไขมัน 14 ก. (เกือบเท่าข้าว 1 ทัพพี!)',
                    size: 'xs',
                    color: '#DC2626',
                    weight: 'bold',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'น้ำตาลทราย 1/3 ช้อน (~5 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~19–20 kcal  |  คาร์บ 5 ก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#F9FAFB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'ซอสหอยนางรม 1 ช้อนเต็ม (~15–18 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~8–9 kcal  |  โซเดียม ~410–492 มก.',
                    size: 'xs',
                    color: '#374151',
                    margin: 'xs',
                  },
                ],
              },
              {
                type: 'box',
                layout: 'vertical',
                backgroundColor: '#FFFBEB',
                cornerRadius: '10px',
                paddingAll: '10px',
                contents: [
                  {
                    type: 'text',
                    text: 'น้ำปลา 1 ช้อนเต็ม (~15–18 ก.)',
                    weight: 'bold',
                    size: 'sm',
                    color: '#1F2937',
                  },
                  {
                    type: 'text',
                    text: '~5–6 kcal  |  โซเดียม ~1,178 มก.',
                    size: 'xs',
                    color: '#B45309',
                    weight: 'bold',
                    margin: 'xs',
                  },
                  {
                    type: 'text',
                    text: '*ค่าทั้งหมดเป็นค่าประมาณมาตรฐาน USDA/ฉลากไทย',
                    size: 'xxs',
                    color: '#6B7280',
                    margin: 'xs',
                    wrap: true,
                  },
                ],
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
                style: 'primary',
                color: '#DC2626',
                height: 'sm',
                action: {
                  type: 'message',
                  label: 'สุ่มเมนูปรุงน้อย ไม่ใช้น้ำมัน',
                  text: 'สุ่มเมนูปรุงน้อย ไม่ใช้น้ำมัน',
                },
              },
            ],
          },
        },
      ],
    },
  };
}

export function buildTop10EasyCarousel(
  recipes: RecipeRecord[]
): messagingApi.FlexMessage {
  const firstHalf = recipes.slice(0, 5);
  const secondHalf = recipes.slice(5, 10);

  const buildPageBubble = (
    pageRecipes: RecipeRecord[],
    startRank: number,
    pageLabel: string
  ): messagingApi.FlexBubble => {
    const rows: messagingApi.FlexComponent[] = pageRecipes.map((recipe, idx) => {
      const rank = startRank + idx;
      const kcalPart =
        recipe.estimated_calories_per_serving && recipe.estimated_calories_per_serving > 0
          ? ` • 🔥 ~${recipe.estimated_calories_per_serving} kcal`
          : '';
      const ingCount = Array.isArray(recipe.ingredients)
        ? ` • 🧂 ${recipe.ingredients.length} อย่าง`
        : '';

      return {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#FFF8F3',
        cornerRadius: '10px',
        paddingAll: '10px',
        spacing: 'xs',
        contents: [
          {
            type: 'text',
            text: `${rank}. ${recipe.title}`,
            size: 'sm',
            weight: 'bold',
            color: '#1E293B',
            wrap: true,
          },
          {
            type: 'text',
            text: `⏱ ${recipe.prep_time_min} นาที${kcalPart}${ingCount}`,
            size: 'xxs',
            color: '#64748B',
            wrap: true,
          },
          {
            type: 'button',
            style: 'primary',
            color: '#DF5200',
            height: 'sm',
            margin: 'xs',
            action: {
              type: 'postback',
              label: 'ดูสูตรนี้',
              data: `action=select&recipeId=${recipe.id}`,
              displayText: `ดูสูตร ${recipe.title}`,
            },
          },
        ],
      };
    });

    return {
      type: 'bubble',
      size: 'mega',
      header: {
        type: 'box',
        layout: 'vertical',
        backgroundColor: '#92400E',
        paddingAll: '16px',
        contents: [
          {
            type: 'text',
            text: `🏆 เมนูง่ายๆ ท็อป 10 (${pageLabel})`,
            size: 'md',
            weight: 'bold',
            color: '#FFFFFF',
          },
          {
            type: 'text',
            text: 'วัตถุดิบน้อย ทำไว มือใหม่ทำตามได้แน่นอน',
            size: 'xs',
            color: '#FEF3C7',
            margin: 'xs',
          },
        ],
      },
      body: {
        type: 'box',
        layout: 'vertical',
        spacing: 'sm',
        paddingAll: '12px',
        contents: rows,
      },
      footer: {
        type: 'box',
        layout: 'vertical',
        paddingAll: '10px',
        contents: [
          {
            type: 'text',
            text:
              startRank === 1 && secondHalf.length > 0
                ? 'เลื่อนขวาเพื่อดูอันดับ 6–10 →'
                : 'แตะ "ดูสูตรนี้" เพื่อเปิดวิธีทำพร้อมรูปตวงช้อนได้เลย!',
            size: 'xs',
            color: '#64748B',
            align: 'center',
            wrap: true,
          },
        ],
      },
    };
  };

  const bubbles: messagingApi.FlexBubble[] = [];
  if (firstHalf.length > 0) {
    bubbles.push(buildPageBubble(firstHalf, 1, 'อันดับ 1–5'));
  }
  if (secondHalf.length > 0) {
    bubbles.push(buildPageBubble(secondHalf, 6, 'อันดับ 6–10'));
  }

  return {
    type: 'flex',
    altText: '🏆 เมนูง่ายๆ ท็อป 10 ยอดฮิต — แตะเลือกดูสูตรได้เลยครับ',
    contents: {
      type: 'carousel',
      contents: bubbles,
    },
  };
}

export function buildRandomChoiceCard(
  recipes: RecipeRecord[]
): messagingApi.FlexMessage {
  const optionCards: messagingApi.FlexComponent[] = recipes
    .slice(0, 3)
    .map((recipe, index) => {
      const metaParts = [`⏱ ${recipe.prep_time_min} นาที`];
      if (
        recipe.estimated_calories_per_serving &&
        recipe.estimated_calories_per_serving > 0
      ) {
        metaParts.push(`🔥 ~${recipe.estimated_calories_per_serving} kcal`);
      }
      if (recipe.source_url && recipe.source_url.startsWith('http')) {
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
            text: `${index + 1}. ${recipe.title}`,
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
              displayText: `ดูสูตร ${recipe.title}`,
            },
          },
        ],
      };
    });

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
          text: '🎲 กินอะไรดี? เลือกเลย 3 เมนู!',
          size: 'lg',
          weight: 'bold',
          color: '#FFFFFF',
          wrap: true,
        },
        {
          type: 'text',
          text: 'เชฟคัดมาให้ 3 ตัวเลือก แตะดูสูตรเมนูที่อยากทานได้เลยครับ',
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
      contents: optionCards,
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
            type: 'postback',
            label: '🔄 สุ่มใหม่อีก 3 เมนู',
            data: 'action=random_challenge',
            displayText: 'สุ่มใหม่อีก 3 เมนู',
          },
        },
        {
          type: 'button',
          style: 'secondary',
          color: '#F1F5F9',
          height: 'sm',
          action: {
            type: 'message',
            label: '🍳 สุ่มเมนูจากสิ่งที่คุณมี',
            text: 'สุ่มเมนูจากสิ่งที่คุณมี',
          },
        },
      ],
    },
  };

  return {
    type: 'flex',
    altText: `🎲 กินอะไรดี? เลือกเลย 3 เมนู: ${recipes.map((r) => r.title).join(', ')}`.slice(
      0,
      390
    ),
    contents: bubble,
  };
}

export function buildFridgePromptMessage(): messagingApi.TextMessage {
  return {
    type: 'text',
    text: `ถ่ายรูปวัตถุดิบที่คุณมีในตู้เย็นส่งมาได้เลยครับ 📸 หรือพิมพ์มาบอกเชฟก็ได้ เช่น
• มีไข่ไก่ หมูสับ ใบกะเพรา
• มีอกไก่ 1 ชิ้น กับมาม่า
• มีหมูสามชั้น กับกระเทียม

เดี๋ยวเชฟช่วยคิดเมนูพร้อมวิธีตวงแบบช้อน-ฝ่ามือให้เลยครับ!`,
    quickReply: {
      items: [
        {
          type: 'action',
          action: {
            type: 'message',
            label: 'หมูสับ ไข่ กะเพรา',
            text: 'มีหมูสับ ไข่ ใบกะเพรา',
          },
        },
        {
          type: 'action',
          action: {
            type: 'message',
            label: 'มีอกไก่ มาม่า',
            text: 'มีอกไก่ มาม่า',
          },
        },
        {
          type: 'action',
          action: {
            type: 'message',
            label: 'หมูสามชั้น กระเทียม',
            text: 'มีหมูสามชั้น กับกระเทียม',
          },
        },
        {
          type: 'action',
          action: {
            type: 'postback',
            label: '🎲 สุ่มเมนูเลย',
            data: 'action=random_challenge',
            displayText: 'สุ่มเมนูให้หน่อย',
          },
        },
      ],
    },
  };
}
