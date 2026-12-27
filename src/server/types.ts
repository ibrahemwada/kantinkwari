export type Language = 'ha' | 'en';

export type UserRole = 'buyer' | 'seller' | 'contributor' | 'admin';
export type AdminPrivilege = 'super_admin' | 'verifier' | 'moderator';

export type ShopOwnershipStatus = 'unclaimed' | 'claimed';
export type ShopVerificationStatus =
  | 'listed'
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'suspended';

export type ClaimStatus = 'pending' | 'approved' | 'rejected' | 'needs_info';

export type RequestStatus =
  | 'draft'
  | 'published'
  | 'matching'
  | 'responses_received'
  | 'seller_selected'
  | 'fulfilled'
  | 'cancelled'
  | 'expired';

export type MatchClassification =
  | 'verified_active'
  | 'claimed_unverified'
  | 'unclaimed_coverage';

export type ResponseMatchType = 'exact' | 'alternative';

export type ResponseStatus =
  | 'submitted'
  | 'updated'
  | 'withdrawn'
  | 'selected'
  | 'not_selected';

export type NotificationCategory = 'request' | 'response' | 'claim' | 'system' | 'admin';
export type DeliveryChannel = 'in_app' | 'whatsapp';
export type DeliveryStatus = 'pending' | 'queued_whatsapp' | 'delivered' | 'failed';

export interface Country {
  id: string;
  name: string;
  code: string;
}

export interface StateEntity {
  id: string;
  countryId: string;
  name: string;
}

export interface City {
  id: string;
  stateId: string;
  name: string;
}

export interface Market {
  id: string;
  cityId: string;
  name: string;
  nameHa: string;
  active: boolean;
}

export interface MarketSection {
  id: string;
  marketId: string;
  name: string;
  nameHa: string;
  streetHint?: string;
  active: boolean;
}

export interface TextileCategory {
  id: string;
  slug: string;
  nameHa: string;
  nameEn: string;
  descriptionHa: string;
  descriptionEn: string;
  patternKey: 'ankara' | 'damask' | 'lapa' | 'satin' | 'shadda' | 'voile';
  accentColor: string;
  active: boolean;
  sortOrder: number;
}

export interface TextileSubcategory {
  id: string;
  categoryId: string;
  nameHa: string;
  nameEn: string;
  material?: string;
  active: boolean;
}

export interface UserProfile {
  id: string;
  fullName: string;
  phone: string;
  normalizedPhone: string;
  email?: string;
  passwordHash: string;
  roles: UserRole[];
  adminPrivileges: AdminPrivilege[];
  preferredLanguage: Language;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafeUser {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  roles: UserRole[];
  adminPrivileges: AdminPrivilege[];
  preferredLanguage: Language;
  createdAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface Shop {
  id: string;
  shopCode: string;
  name: string;
  marketId: string;
  sectionId: string;
  streetAddress: string;
  landmark?: string;
  publicPhone?: string;
  whatsappPhone?: string;
  descriptionHa: string;
  descriptionEn: string;
  categoryIds: string[];
  subcategoryIds: string[];
  patternKey: 'ankara' | 'damask' | 'lapa' | 'satin' | 'shadda' | 'voile';
  shopPhotoUrl?: string;
  ownershipStatus: ShopOwnershipStatus;
  verificationStatus: ShopVerificationStatus;
  available: boolean;
  isActive: boolean;
  mergedIntoShopId?: string;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShopOwner {
  id: string;
  shopId: string;
  userId: string;
  approvedByUserId: string;
  approvedAt: string;
  active: boolean;
}

export interface ShopClaim {
  id: string;
  shopId: string;
  claimantUserId: string;
  claimantName: string;
  claimantPhone: string;
  phoneVerified: boolean;
  ownershipNote: string;
  gpsLat?: number;
  gpsLng?: number;
  gpsAccuracyMeters?: number;
  gpsCapturedAt?: string;
  privateEvidenceFileId?: string;
  status: ClaimStatus;
  reviewNote?: string;
  reviewedByUserId?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopVerificationLog {
  id: string;
  shopId: string;
  previousStatus: ShopVerificationStatus;
  newStatus: ShopVerificationStatus;
  actorUserId: string;
  reason: string;
  createdAt: string;
}

export interface ShopContribution {
  id: string;
  shopId: string;
  contributorUserId?: string;
  contributorName: string;
  contributorPhone?: string;
  note?: string;
  createdAt: string;
}

export interface RequestImage {
  id: string;
  requestId: string;
  url: string;
  createdAt: string;
}

export interface BuyerRequest {
  id: string;
  requestCode: string;
  categoryId: string;
  subcategoryId?: string;
  fabricName?: string;
  description: string;
  color?: string;
  pattern?: string;
  material?: string;
  quantity: number;
  unit: string;
  marketId: string;
  sectionId?: string;
  additionalNote?: string;
  referenceImageUrl?: string;
  status: RequestStatus;
  expiresAt: string;
  selectedResponseId?: string;
  selectedShopId?: string;
  buyerUserId?: string;
  guestTokenHash: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Strictly separated private buyer contact table.
 * NEVER returned on public or un-selected seller endpoints.
 */
export interface BuyerRequestPrivateContact {
  requestId: string;
  buyerName?: string;
  buyerPhone?: string;
  whatsappPhone?: string;
  allowSelectedSellerContact: boolean;
  createdAt: string;
}

export interface RequestMatch {
  id: string;
  requestId: string;
  shopId: string;
  classification: MatchClassification;
  score: number;
  reasons: string[];
  createdAt: string;
}

export interface SellerResponse {
  id: string;
  requestId: string;
  shopId: string;
  sellerId: string;
  matchType: ResponseMatchType;
  description: string;
  priceNgn: number;
  priceUnit: string;
  availableQty: number;
  qtyUnit: string;
  additionalMessage?: string;
  productImageUrl?: string;
  status: ResponseStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BuyerSelection {
  id: string;
  requestId: string;
  responseId: string;
  shopId: string;
  sellerId: string;
  shareBuyerContactWithSeller: boolean;
  selectedAt: string;
}

export interface ContactAccessLog {
  id: string;
  requestId: string;
  actorType: 'buyer' | 'seller' | 'admin';
  actorId: string;
  targetType: 'seller_contact' | 'buyer_contact';
  createdAt: string;
}

export interface AppNotification {
  id: string;
  recipientScope: 'user' | 'guest_request' | 'admin';
  recipientId: string; // userId, requestId, or 'admins'
  category: NotificationCategory;
  titleHa: string;
  bodyHa: string;
  titleEn: string;
  bodyEn: string;
  relatedRequestId?: string;
  relatedShopId?: string;
  relatedClaimId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPreference {
  ownerId: string; // userId or requestId
  inAppEnabled: boolean;
  whatsappEnabled: boolean;
  updatedAt: string;
}

export interface NotificationDeliveryLog {
  id: string;
  notificationId: string;
  channel: DeliveryChannel;
  recipientPhone?: string;
  status: DeliveryStatus;
  attempts: number;
  lastError?: string;
  providerMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformReport {
  id: string;
  targetType: 'shop' | 'request' | 'response';
  targetId: string;
  reason: string;
  reporterName?: string;
  reporterUserId?: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  resolvedByUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface IdempotencyRecord {
  key: string;
  scope: string;
  statusCode: number;
  responseBody: unknown;
  createdAt: string;
}

export interface UploadedFileRecord {
  id: string;
  filename: string;
  visibility: 'public' | 'private';
  mimeType: string;
  sizeBytes: number;
  ownerUserId?: string;
  createdAt: string;
}

export interface KantinkwariDatabase {
  version: number;
  adminSetupClaimed: boolean;
  adminPasswordHash?: string;
  adminUserId?: string;
  countries: Country[];
  states: StateEntity[];
  cities: City[];
  markets: Market[];
  marketSections: MarketSection[];
  textileCategories: TextileCategory[];
  textileSubcategories: TextileSubcategory[];
  users: UserProfile[];
  sessions: SessionRecord[];
  shops: Shop[];
  shopOwners: ShopOwner[];
  shopClaims: ShopClaim[];
  shopVerificationLogs: ShopVerificationLog[];
  shopContributions: ShopContribution[];
  buyerRequests: BuyerRequest[];
  buyerPrivateContacts: BuyerRequestPrivateContact[];
  requestImages: RequestImage[];
  requestMatches: RequestMatch[];
  sellerResponses: SellerResponse[];
  buyerSelections: BuyerSelection[];
  contactAccessLogs: ContactAccessLog[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreference[];
  notificationDeliveryLogs: NotificationDeliveryLog[];
  reports: PlatformReport[];
  auditLogs: AuditLog[];
  idempotencyRecords: IdempotencyRecord[];
  uploadedFiles: UploadedFileRecord[];
}
