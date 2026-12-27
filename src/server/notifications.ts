import crypto from 'node:crypto';
import type {
  AppNotification,
  KantinkwariDatabase,
  NotificationCategory,
  NotificationDeliveryLog,
} from './types.ts';
import { normalizeNigerianPhone } from './security.ts';

interface CreateNotificationInput {
  recipientScope: 'user' | 'guest_request' | 'admin';
  recipientId: string;
  category: NotificationCategory;
  titleHa: string;
  bodyHa: string;
  titleEn: string;
  bodyEn: string;
  recipientPhone?: string;
  relatedRequestId?: string;
  relatedShopId?: string;
  relatedClaimId?: string;
}

export function createNotification(
  db: KantinkwariDatabase,
  input: CreateNotificationInput
): AppNotification {
  const now = new Date().toISOString();
  const notification: AppNotification = {
    id: crypto.randomUUID(),
    recipientScope: input.recipientScope,
    recipientId: input.recipientId,
    category: input.category,
    titleHa: input.titleHa,
    bodyHa: input.bodyHa,
    titleEn: input.titleEn,
    bodyEn: input.bodyEn,
    relatedRequestId: input.relatedRequestId,
    relatedShopId: input.relatedShopId,
    relatedClaimId: input.relatedClaimId,
    isRead: false,
    createdAt: now,
  };

  db.notifications.unshift(notification);

  // Always record in-app delivery log
  const pref = db.notificationPreferences.find((p) => p.ownerId === input.recipientId);
  const inAppEnabled = pref ? pref.inAppEnabled : true;
  const whatsappEnabled = pref ? pref.whatsappEnabled : true;

  if (inAppEnabled) {
    const inAppLog: NotificationDeliveryLog = {
      id: crypto.randomUUID(),
      notificationId: notification.id,
      channel: 'in_app',
      status: 'delivered',
      attempts: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.notificationDeliveryLogs.unshift(inAppLog);
  }

  // Record WhatsApp delivery log honestly: do NOT assume delivered without live API confirmation
  if (whatsappEnabled && input.recipientPhone) {
    const normalizedPhone = normalizeNigerianPhone(input.recipientPhone);
    const hasWhatsAppCredentials = Boolean(
      process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );
    const waLog: NotificationDeliveryLog = {
      id: crypto.randomUUID(),
      notificationId: notification.id,
      channel: 'whatsapp',
      recipientPhone: normalizedPhone,
      status: hasWhatsAppCredentials ? 'queued_whatsapp' : 'pending',
      attempts: hasWhatsAppCredentials ? 1 : 0,
      lastError: hasWhatsAppCredentials
        ? undefined
        : 'WhatsApp API key not configured; retained in database for delivery.',
      createdAt: now,
      updatedAt: now,
    };
    db.notificationDeliveryLogs.unshift(waLog);
  }

  return notification;
}
