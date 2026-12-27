export type Language = 'ha' | 'en';
export type PatternKey = 'ankara' | 'damask' | 'lapa' | 'satin' | 'shadda' | 'voile';

export type AppView =
  | 'home'
  | 'new_request'
  | 'my_requests'
  | 'request_detail'
  | 'directory'
  | 'how_it_works'
  | 'notifications'
  | 'settings'
  | 'account'
  | 'seller'
  | 'admin';

export interface SafeUser {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  roles: Array<'buyer' | 'seller' | 'contributor' | 'admin'>;
  adminPrivileges: Array<'super_admin' | 'verifier' | 'moderator'>;
  preferredLanguage: Language;
  createdAt: string;
}

export interface Market {
  id: string;
  name: string;
  nameHa: string;
}

export interface MarketSection {
  id: string;
  marketId: string;
  name: string;
  nameHa: string;
  streetHint?: string;
}

export interface TextileCategory {
  id: string;
  slug: string;
  nameHa: string;
  nameEn: string;
  descriptionHa: string;
  descriptionEn: string;
  patternKey: PatternKey;
  accentColor: string;
}

export interface TextileSubcategory {
  id: string;
  categoryId: string;
  nameHa: string;
  nameEn: string;
  material?: string;
}

export interface ShopDTO {
  id: string;
  shopCode: string;
  name: string;
  marketId: string;
  marketName: string;
  sectionId: string;
  sectionName: string;
  streetAddress: string;
  landmark?: string;
  publicPhone?: string;
  descriptionHa: string;
  descriptionEn: string;
  categoryIds: string[];
  categories: Array<{ id: string; nameHa: string; nameEn: string; patternKey: PatternKey }>;
  patternKey: PatternKey;
  shopPhotoUrl?: string;
  ownershipStatus: 'unclaimed' | 'claimed';
  verificationStatus: 'listed' | 'pending_verification' | 'verified' | 'rejected' | 'suspended';
  available: boolean;
  viewCount: number;
  hasPendingClaim?: boolean;
  contributorCount?: number;
  createdAt: string;
}

export interface RequestDTO {
  id: string;
  requestCode: string;
  categoryId: string;
  categoryNameHa: string;
  categoryNameEn: string;
  patternKey: PatternKey;
  subcategoryId?: string;
  subcategoryNameHa?: string;
  fabricName?: string;
  description: string;
  color?: string;
  pattern?: string;
  material?: string;
  quantity: number;
  unit: string;
  marketId: string;
  marketName: string;
  sectionId?: string;
  sectionName?: string;
  additionalNote?: string;
  referenceImageUrl?: string;
  status: 'draft' | 'published' | 'matching' | 'responses_received' | 'seller_selected' | 'fulfilled' | 'cancelled' | 'expired';
  expiresAt: string;
  selectedResponseId?: string;
  selectedShopId?: string;
  responseCount: number;
  matchSummary: {
    totalMatched: number;
    verifiedActive: number;
    claimedUnverified: number;
    unclaimedCoverage: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SellerResponseDTO {
  id: string;
  requestId: string;
  shopId: string;
  shop: ShopDTO | null;
  matchType: 'exact' | 'alternative';
  description: string;
  priceNgn: number;
  priceUnit: string;
  availableQty: number;
  qtyUnit: string;
  additionalMessage?: string;
  productImageUrl?: string;
  status: 'submitted' | 'updated' | 'withdrawn' | 'selected' | 'not_selected';
  isSelected: boolean;
  contact?: {
    phone?: string;
    whatsappPhone?: string;
    whatsappUrl?: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AppNotificationDTO {
  id: string;
  category: 'request' | 'response' | 'claim' | 'system' | 'admin';
  titleHa: string;
  bodyHa: string;
  titleEn: string;
  bodyEn: string;
  relatedRequestId?: string;
  relatedShopId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface GuestRequestCredential {
  code: string;
  token: string;
  createdAt: string;
}

export interface BootstrapData {
  markets: Market[];
  sections: MarketSection[];
  categories: TextileCategory[];
  subcategories: TextileSubcategory[];
  featuredShops: ShopDTO[];
  publicDemand: RequestDTO[];
  stats: {
    totalShops: number;
    verifiedShops: number;
    unclaimedShops: number;
    totalRequests: number;
    totalResponses: number;
  };
  adminSetupAvailable: boolean;
  hasEnvAdminPasscode: boolean;
  whatsappConfigured: boolean;
  user: SafeUser | null;
}
