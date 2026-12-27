import crypto from 'node:crypto';
import type {
  BuyerRequest,
  MatchClassification,
  RequestMatch,
  Shop,
} from './types.ts';

export interface MatchingResult {
  matches: RequestMatch[];
  verifiedActiveCount: number;
  claimedUnverifiedCount: number;
  unclaimedCoverageCount: number;
}

/**
 * Deterministic matching engine prioritizing category, subcategory, market, and section.
 * Strictly separates verified_active (can respond) from claimed_unverified and unclaimed_coverage (cannot respond).
 * Prevents duplicate (requestId, shopId) records.
 */
export function runMatchingEngine(
  request: BuyerRequest,
  allShops: Shop[],
  existingMatches: RequestMatch[]
): MatchingResult {
  const existingKeys = new Set(
    existingMatches.map((m) => `${m.requestId}:${m.shopId}`)
  );

  const newMatches: RequestMatch[] = [];
  let verifiedActiveCount = 0;
  let claimedUnverifiedCount = 0;
  let unclaimedCoverageCount = 0;

  for (const shop of allShops) {
    if (!shop.isActive || shop.mergedIntoShopId) continue;
    if (shop.verificationStatus === 'suspended' || shop.verificationStatus === 'rejected') {
      continue;
    }

    const key = `${request.id}:${shop.id}`;
    if (existingKeys.has(key)) continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Textile category match (primary factor)
    const categoryMatch = shop.categoryIds.includes(request.categoryId);
    if (categoryMatch) {
      score += 50;
      reasons.push('category');
    }

    // 2. Subcategory match
    if (request.subcategoryId && shop.subcategoryIds.includes(request.subcategoryId)) {
      score += 20;
      reasons.push('subcategory');
    }

    // 3. Market match
    if (shop.marketId === request.marketId) {
      score += 15;
      reasons.push('market');
    }

    // 4. Market section / street match
    if (request.sectionId && shop.sectionId === request.sectionId) {
      score += 15;
      reasons.push('section');
    }

    // Require at least category match OR same section match inside the target market
    if (!categoryMatch && !(shop.marketId === request.marketId && request.sectionId && shop.sectionId === request.sectionId)) {
      continue;
    }

    let classification: MatchClassification;
    if (
      shop.ownershipStatus === 'claimed' &&
      shop.verificationStatus === 'verified' &&
      shop.available
    ) {
      classification = 'verified_active';
      score += 10;
      verifiedActiveCount += 1;
    } else if (shop.ownershipStatus === 'claimed') {
      classification = 'claimed_unverified';
      claimedUnverifiedCount += 1;
    } else {
      classification = 'unclaimed_coverage';
      unclaimedCoverageCount += 1;
    }

    newMatches.push({
      id: crypto.randomUUID(),
      requestId: request.id,
      shopId: shop.id,
      classification,
      score,
      reasons,
      createdAt: new Date().toISOString(),
    });
    existingKeys.add(key);
  }

  newMatches.sort((a, b) => b.score - a.score);

  return {
    matches: newMatches,
    verifiedActiveCount,
    claimedUnverifiedCount,
    unclaimedCoverageCount,
  };
}
