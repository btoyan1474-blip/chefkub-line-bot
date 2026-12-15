import fs from 'fs';
import path from 'path';
import { messagingApi } from '@line/bot-sdk';
import { lineBlobClient, lineClient } from '../services/line.service';

const RICH_MENU_SPEC: messagingApi.RichMenuRequest = {
  size: {
    width: 2500,
    height: 1686,
  },
  selected: true,
  name: 'ChefKub Main Rich Menu v1',
  chatBarText: 'เมนูเชฟครับ 🍳',
  areas: [
    {
      bounds: { x: 44, y: 44, width: 1186, height: 976 },
      action: { type: 'message', text: 'คิดเมนูจากของในตู้เย็น' },
    },
    {
      bounds: { x: 1268, y: 44, width: 1188, height: 470 },
      action: {
        type: 'postback',
        data: 'action=random_challenge',
        displayText: 'กินอะไรดี? สุ่มเมนูให้หน่อย',
      },
    },
    {
      bounds: { x: 1268, y: 550, width: 576, height: 470 },
      action: {
        type: 'postback',
        data: 'action=quick_10min',
        displayText: 'ขอเมนู 10 นาที',
      },
    },
    {
      bounds: { x: 1880, y: 550, width: 576, height: 470 },
      action: {
        type: 'postback',
        data: 'action=spoon_guide',
        displayText: 'ดูวิธีตวงช้อน & ฝ่ามือ',
      },
    },
    {
      bounds: { x: 44, y: 1058, width: 576, height: 442 },
      action: {
        type: 'postback',
        data: 'action=dorm_gear',
        displayText: 'แนะนำอุปกรณ์เด็กหอ',
      },
    },
    {
      bounds: { x: 654, y: 1058, width: 576, height: 442 },
      action: {
        type: 'postback',
        data: 'action=budget_50',
        displayText: 'ขอเมนูประหยัดงบ 50฿',
      },
    },
    {
      bounds: { x: 1268, y: 1058, width: 576, height: 442 },
      action: {
        type: 'postback',
        data: 'action=open_equipment',
        displayText: 'ตั้งค่าเตา',
      },
    },
    {
      bounds: { x: 1880, y: 1058, width: 576, height: 442 },
      action: {
        type: 'postback',
        data: 'action=help_guide',
        displayText: 'วิธีใช้งาน เชฟครับ',
      },
    },
  ],
};

async function main(): Promise<void> {
  const imageArg = process.argv[2];
  if (!imageArg) {
    throw new Error(
      'Please provide the Rich Menu image path (2500x1686 PNG/JPEG), e.g.: npm run richmenu path/to/chefkub_rich_menu.png'
    );
  }

  const imagePath = path.resolve(process.cwd(), imageArg);
  if (!fs.existsSync(imagePath)) {
    throw new Error(`Rich Menu image file not found: ${imagePath}`);
  }

  const ext = path.extname(imagePath).toLowerCase();
  const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';

  console.log('1. Creating Rich Menu on LINE...');
  const created = await lineClient.createRichMenu(RICH_MENU_SPEC);
  console.log('   Created richMenuId:', created.richMenuId);

  console.log('2. Uploading Rich Menu image...');
  const buffer = fs.readFileSync(imagePath);
  const blob = new Blob([buffer], { type: mimeType });
  await lineBlobClient.setRichMenuImage(created.richMenuId, blob);
  console.log('   Image uploaded successfully.');

  console.log('3. Setting as default Rich Menu for all users...');
  await lineClient.setDefaultRichMenu(created.richMenuId);
  console.log('Done! ChefKub Rich Menu is now live for all LINE OA users.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
