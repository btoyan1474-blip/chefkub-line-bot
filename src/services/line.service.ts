import { messagingApi, MiddlewareConfig } from '@line/bot-sdk';
import { Readable } from 'stream';
import { env } from '../config/env';

export const lineMiddlewareConfig: MiddlewareConfig = {
  channelSecret: env.LINE_CHANNEL_SECRET,
};

export const lineClient = new messagingApi.MessagingApiClient({
  channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN,
});

export const lineBlobClient = new messagingApi.MessagingApiBlobClient({
  channelAccessToken: env.LINE_CHANNEL_ACCESS_TOKEN,
});

export async function replyMessages(
  replyToken: string,
  messages: messagingApi.Message[]
): Promise<void> {
  if (messages.length === 0) return;
  await lineClient.replyMessage({
    replyToken,
    messages: messages.slice(0, 5),
  });
}

export async function replyText(
  replyToken: string,
  text: string,
  quickReply?: messagingApi.QuickReply
): Promise<void> {
  const message: messagingApi.TextMessage = {
    type: 'text',
    text,
    ...(quickReply ? { quickReply } : {}),
  };
  await replyMessages(replyToken, [message]);
}

function detectImageMimeType(buffer: Buffer): string {
  if (buffer.length >= 4) {
    // PNG: 89 50 4E 47
    if (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    ) {
      return 'image/png';
    }
    // GIF: 47 49 46 38
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return 'image/gif';
    }
    // WEBP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
  }
  return 'image/jpeg';
}

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function downloadImageAsBase64(
  messageId: string
): Promise<{ base64: string; mimeType: string }> {
  const stream = await lineBlobClient.getMessageContent(messageId);
  const buffer = await streamToBuffer(stream);
  const mimeType = detectImageMimeType(buffer);
  return {
    base64: buffer.toString('base64'),
    mimeType,
  };
}
