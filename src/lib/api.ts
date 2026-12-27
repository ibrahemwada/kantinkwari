import type { GuestRequestCredential } from '../types.ts';

// Keep auth token strictly in JS/React memory (never localStorage/sessionStorage).
let authToken: string | null = null;
let guestCredentialsInMemory: GuestRequestCredential[] = [];

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setGuestCredentialsRef(list: GuestRequestCredential[]): void {
  guestCredentialsInMemory = list;
}

export function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export class ApiError extends Error {
  status: number;
  code: string;
  messageHa?: string;
  messageEn?: string;

  constructor(status: number, code: string, message: string, messageHa?: string, messageEn?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.messageHa = messageHa;
    this.messageEn = messageEn;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { idempotencyKey?: string; retryCount?: number } = {}
): Promise<T> {
  const { idempotencyKey, retryCount = 1, ...init } = options;
  const headers = new Headers(init.headers);

  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (idempotencyKey) {
    headers.set('Idempotency-Key', idempotencyKey);
  }
  if (guestCredentialsInMemory.length > 0 && path.startsWith('/api/notifications')) {
    headers.set('X-Guest-Requests', JSON.stringify(guestCredentialsInMemory.slice(0, 15)));
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let attempt = 0;
  while (true) {
    try {
      const response = await fetch(path, { ...init, headers });
      const text = await response.text();
      let payload: Record<string, unknown> = {};
      try {
        payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        payload = {};
      }
      if (!response.ok) {
        throw new ApiError(
          response.status,
          String(payload.error || 'REQUEST_FAILED'),
          String(payload.messageEn || payload.error || 'Request failed'),
          typeof payload.messageHa === 'string' ? payload.messageHa : undefined,
          typeof payload.messageEn === 'string' ? payload.messageEn : undefined
        );
      }
      return payload as T;
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        throw err;
      }
      attempt += 1;
      if (attempt > retryCount) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
}

/**
 * Compresses photos on-device before uploading to save mobile data on Nigerian networks.
 */
export async function compressImageFile(file: File, maxDimension = 1000, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('CANVAS_UNAVAILABLE'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
