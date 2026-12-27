import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { UploadedFileRecord } from './types.ts';

const DATA_ROOT = path.resolve(process.cwd(), '.data');
const PUBLIC_UPLOAD_DIR = path.resolve(DATA_ROOT, 'uploads', 'public');
const PRIVATE_UPLOAD_DIR = path.resolve(DATA_ROOT, 'uploads', 'private');

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function ensureDirectories(): void {
  fs.mkdirSync(PUBLIC_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
}

ensureDirectories();

export function parseAndSaveImageUpload(
  dataUrl: string,
  visibility: 'public' | 'private',
  ownerUserId?: string
): { record: UploadedFileRecord; publicUrl?: string } {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    throw new Error('INVALID_IMAGE_FORMAT');
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('INVALID_IMAGE_TYPE');
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new Error('UNSUPPORTED_IMAGE_TYPE');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('IMAGE_TOO_LARGE');
  }

  const id = crypto.randomUUID();
  const filename = `${id}${ext}`;
  const baseDir = visibility === 'public' ? PUBLIC_UPLOAD_DIR : PRIVATE_UPLOAD_DIR;
  const resolved = path.resolve(baseDir, filename);

  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('INVALID_FILE_PATH');
  }

  ensureDirectories();
  fs.writeFileSync(resolved, buffer);

  const record: UploadedFileRecord = {
    id,
    filename,
    visibility,
    mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
    sizeBytes: buffer.length,
    ownerUserId,
    createdAt: new Date().toISOString(),
  };

  return {
    record,
    publicUrl: visibility === 'public' ? `/api/files/public/${filename}` : undefined,
  };
}

export function resolveSafePublicFile(filename: string): string | null {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) return null;
  const resolved = path.resolve(PUBLIC_UPLOAD_DIR, filename);
  if (!resolved.startsWith(PUBLIC_UPLOAD_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

export function resolveSafePrivateFile(filename: string): string | null {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) return null;
  const resolved = path.resolve(PRIVATE_UPLOAD_DIR, filename);
  if (!resolved.startsWith(PRIVATE_UPLOAD_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}
