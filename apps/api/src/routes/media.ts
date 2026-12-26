import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { env } from '../config/env';
import { requireAuth } from '../middleware/auth';

const MEDIA_DIR = path.resolve(process.cwd(), process.env.MEDIA_DIR || 'uploads/media');
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/3gpp': '.3gp',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/wav': '.wav',
  'audio/aac': '.aac',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt',
  'text/csv': '.csv',
};

const EXT_MIME_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_EXT_MAP).map(([mime, ext]) => [ext, mime])
);

export function mimeToMediaType(mimeType: string): 'image' | 'video' | 'audio' | 'document' {
  const m = String(mimeType || '').toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  return 'document';
}

export function saveMediaBuffer(
  buffer: Buffer,
  mimeType: string,
  originalName?: string
): { filename: string; relativeUrl: string; mediaType: 'image' | 'video' | 'audio' | 'document' } {
  const baseMime = String(mimeType || '').split(';')[0].trim().toLowerCase();
  let ext = MIME_EXT_MAP[baseMime] || '';
  if (!ext && originalName) {
    const rawExt = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, '');
    if (rawExt && rawExt.length <= 6) ext = rawExt;
  }
  if (!ext) ext = '.bin';

  const filename = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(MEDIA_DIR, filename);
  fs.writeFileSync(fullPath, buffer);

  return {
    filename,
    relativeUrl: `/api/v1/media/${filename}`,
    mediaType: mimeToMediaType(baseMime),
  };
}

export const mediaRouter = Router();

// Public GET so WhatsApp Cloud API & browser <img>/<video>/<audio> can load saved media
mediaRouter.get('/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName !== req.params.filename || safeName.includes('..')) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }

  const fullPath = path.join(MEDIA_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Media not found' });
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = EXT_MIME_MAP[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  fs.createReadStream(fullPath).pipe(res);
});

// Authenticated base64 data-URL upload for agents sending images, videos, PDFs, audio
mediaRouter.post('/upload', requireAuth, (req, res) => {
  try {
    const { dataUrl, fileName, mimeType } = req.body || {};
    if (typeof dataUrl !== 'string' || !dataUrl.includes(',')) {
      res.status(400).json({ error: 'Invalid upload payload (expected dataUrl)' });
      return;
    }

    const [meta, base64Data] = dataUrl.split(',', 2);
    const detectedMime =
      mimeType || (meta.match(/^data:([^;]+)/i)?.[1] || 'application/octet-stream');
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length === 0) {
      res.status(400).json({ error: 'Uploaded file is empty' });
      return;
    }
    if (buffer.length > 15 * 1024 * 1024) {
      res.status(413).json({ error: 'File too large (max 15 MB)' });
      return;
    }

    const saved = saveMediaBuffer(buffer, detectedMime, fileName);
    const baseUrl = (env.WEB_BASE_URL || env.APP_BASE_URL || '').replace(/\/$/, '');
    const publicUrl = baseUrl ? `${baseUrl}${saved.relativeUrl}` : saved.relativeUrl;

    res.status(201).json({
      filename: saved.filename,
      relativeUrl: saved.relativeUrl,
      url: publicUrl,
      mediaType: saved.mediaType,
      mimeType: detectedMime,
      fileName: fileName || saved.filename,
      size: buffer.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Media upload failed' });
  }
});
