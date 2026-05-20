
import { Level, Region, PricingResult, ArticleType, MasterCategory, ReverseLogisticsMode, Marketplace, Brand, ManualRateCard, ManualRateRule, BusinessBuffers, MarginType } from '../types';
import { 
  PLATFORM_LOGISTICS_FEES, 
  REVERSE_LOGISTICS_FEES, 
  GST_RATE, 
  PRODUCT_GST_RATE,
  TCS_RATE_VAL,
  TDS_RATE_VAL,
  BRAND_FIXED_FEE_SLABS,
  BRAND_COMMISSION_SLABS,
  ARTICLE_SPECIFICATIONS,
  FREE_ITEMS_COMMISSION_SLABS
} from '../constants';

export const calculateBaseCost = (
  tp: number,
  brand: Brand,
  articleType: ArticleType,
  buffers: BusinessBuffers
): number => {
  // 1. Get Fixed Fee
  const brandConfig = BRAND_FIXED_FEE_SLABS[brand] || BRAND_FIXED_FEE_SLABS.default;
  const slabs = brandConfig[articleType] || brandConfig.ALL || BRAND_FIXED_FEE_SLABS.default.ALL;
  const slab = slabs.find(s => tp >= s.lower && tp < s.upper) || (tp >= slabs[slabs.length-1].lower ? slabs[slabs.length-1] : slabs[0]);
  const fixedFee = slab?.fee || 0;

  return tp + fixedFee;
};

export const calculateTargetFromTP = (
  tp: number,
  brand: Brand,
  articleType: ArticleType,
  buffers: BusinessBuffers
): number => {
  if (buffers.marginType === MarginType.PERCENT) {
    return tp * (1 + buffers.marginAdjustment / 100);
  } else {
    return tp + buffers.marginAdjustment;
  }
};

const getCommissionRate = (price: number, articleType: ArticleType, brand: Brand): number => {
  const spec = ARTICLE_SPECIFICATIONS[articleType];
  if (spec.category === MasterCategory.FREE_ITEMS) {
    const slab = FREE_ITEMS_COMMISSION_SLABS.find(s => price >= s.lower && price <= s.upper) || FREE_ITEMS_COMMISSION_SLABS[0];
    return slab.rate;
  }

  const brandRules = BRAND_COMMISSION_SLABS[brand] || BRAND_COMMISSION_SLABS.default;
  const articleRules = brandRules[articleType] || brandRules.ALL || BRAND_COMMISSION_SLABS.default.ALL;
  
  const slab = articleRules.find(s => price >= s.lower && price < s.upper) || articleRules[articleRules.length - 1];
  return slab.rate;
};

const getFixedFee = (aisp: number, articleType: ArticleType, brand: Brand): number => {
  const brandRules = BRAND_FIXED_FEE_SLABS[brand] || BRAND_FIXED_FEE_SLABS.default;
  const articleRules = brandRules[articleType] || brandRules.ALL || BRAND_FIXED_FEE_SLABS.default.ALL;
  
  const slab = articleRules.find(s => aisp >= s.lower && aisp < s.upper) || articleRules[articleRules.length - 1];
  return slab.fee;
};

const findManualRule = (rules: ManualRateRule[], aisp: number, articleType: ArticleType, level: Level): ManualRateRule | undefined => {
  const sorted = [...rules].sort((a, b) => {
    let scoreA = 0;
    if (a.articleType !== 'ALL') scoreA += 10;
    if (a.level !== 'ALL') scoreA += 5;
    let scoreB = 0;
    if (b.articleType !== 'ALL') scoreB += 10;
    if (b.level !== 'ALL') scoreB += 5;
    return scoreB - scoreA;
  });

  return sorted.find(r => {
    const articleMatch = r.articleType === 'ALL' || r.articleType === articleType;
    const levelMatch = r.level === 'ALL' || r.level === level;
    const priceMatch = aisp >= r.minPrice && aisp < r.maxPrice;
    return articleMatch && levelMatch && priceMatch;
  });
};

export const calculateBreakdown = (
  aisp: number, 
  level: Level,
  articleType: ArticleType,
  isReverseLogistics: boolean,
  reverseRegion: Region,
  reverseMode: ReverseLogisticsMode = ReverseLogisticsMode.FIXED,
  reversePercent: number = 0,
  marketplace: Marketplace = Marketplace.MYNTRA,
  brand: Brand = Brand.BELLSTONE,
  manualRateCard?: ManualRateCard,
  buffers?: BusinessBuffers
): PricingResult => {
  let gtaFee = 0;
  let commissionRate = 0;
  let fixedFee = 0;

  const rule = manualRateCard?.enabled && marketplace === Marketplace.MYNTRA 
    ? findManualRule(manualRateCard.rules, aisp, articleType, level)
    : undefined;

  if (rule) {
    gtaFee = rule.gtaFee;
    commissionRate = rule.commissionPercent;
    fixedFee = rule.fixedFee;
  } else {
    const gtaFees = PLATFORM_LOGISTICS_FEES[level];
    const LOGISTICS_SLABS = [ { min: 0, max: 299 }, { min: 300, max: 499 }, { min: 500, max: 999 }, { min: 1000, max: 1999 }, { min: 2000, max: Infinity } ];
    
    gtaFee = gtaFees[1]; 
    for (let i = 0; i < LOGISTICS_SLABS.length; i++) {
      const feeCandidate = gtaFees[i + 1]; 
      const range = LOGISTICS_SLABS[i];
      const potentialCP = aisp + feeCandidate;
      if (potentialCP >= range.min && potentialCP <= range.max) {
        gtaFee = feeCandidate;
        break;
      }
    }
    const sellerPrice = aisp - gtaFee;
    commissionRate = getCommissionRate(sellerPrice, articleType, brand);
    fixedFee = getFixedFee(sellerPrice, articleType, brand);
  }

  const customerPrice = aisp + gtaFee;
  const sellerPrice = aisp - gtaFee; 

  const productGstRate = aisp >= 1000 ? 0.18 : 0.12;
  const taxableValue = aisp / (1 + productGstRate);
  const tcs = sellerPrice * TCS_RATE_VAL;
  const tds = sellerPrice * TDS_RATE_VAL;
  
  // Myntra commission is calculated on Seller Price (aisp - gtaFee).
  // The rate card specifies the BASE commission % exclusive of GST.
  // We calculate base commission, then add 18% GST on top.
  const baseCommission = (sellerPrice * commissionRate) / 100;
  const gstOnCommission = baseCommission * GST_RATE;
  const totalCommission = baseCommission + gstOnCommission;

  const baseFixedFee = fixedFee;
  const gstOnFixedFee = baseFixedFee * GST_RATE;
  const totalFixedFee = baseFixedFee + gstOnFixedFee;

  let reverseLogisticsBaseFee = 0;
  if (isReverseLogistics || (buffers && buffers.returnPercent > 0)) {
    if (reverseMode === ReverseLogisticsMode.FIXED) {
      reverseLogisticsBaseFee = REVERSE_LOGISTICS_FEES[level][reverseRegion];
      if (buffers && buffers.returnPercent > 0) {
        reverseLogisticsBaseFee = reverseLogisticsBaseFee * (buffers.returnPercent / 100);
      }
    } else {
      const percent = buffers ? buffers.returnPercent : reversePercent;
      reverseLogisticsBaseFee = (aisp * percent) / 100;
    }
  }
  const gstOnReverse = reverseLogisticsBaseFee * GST_RATE;
  const totalReverseFee = reverseLogisticsBaseFee + gstOnReverse;
  
  // New buffers logic
  let adsCost = 0;
  let dealDiscountCost = 0;
  let reviewCost = 0;
  if (buffers) {
    adsCost = (aisp * buffers.adsPercent) / 100;
    dealDiscountCost = (aisp * buffers.dealDiscountPercent) / 100;
    reviewCost = buffers.reviewValue;
  }

  const totalActualSettlement = aisp - totalCommission - totalFixedFee - tcs - tds - totalReverseFee - adsCost - dealDiscountCost - reviewCost;

  // Derive MRP for display purposes (just an estimate or mock for the format)
  const mrp = Math.round(aisp / 0.35); // Example: assuming 65% trade discount as per screenshot
  const tradePercent = 65;

  return {
    aisp, 
    customerPrice, 
    mrp,
    tradePercent,
    commissionRate, 
    commission: totalCommission, 
    baseCommission,
    fixedFee: totalFixedFee, 
    baseFixedFee,
    logisticsFee: gtaFee,
    reverseLogisticsFee: totalReverseFee, 
    reverseMode, 
    reversePercent, 
    gstOnFees: gstOnCommission + gstOnFixedFee + gstOnReverse,
    productGst: aisp - taxableValue,
    tcs, 
    tds, 
    totalActualSettlement, 
    marketplace: Marketplace.MYNTRA, 
    brand, 
    articleType, 
    level
  };
};

export const findAISPForTarget = (
  target: number,
  level: Level,
  articleType: ArticleType,
  isReverseLogistics: boolean,
  reverseRegion: Region,
  reverseMode: ReverseLogisticsMode = ReverseLogisticsMode.FIXED,
  reversePercent: number = 0,
  marketplace: Marketplace = Marketplace.MYNTRA,
  brand: Brand = Brand.BELLSTONE,
  manualRateCard?: ManualRateCard,
  buffers?: BusinessBuffers
): number => {
  // PLATFORM FEE SOLVER 2.0
  // Since payout is piecewise linear with jumps, we use a robust search
  
  // Optimized Search: 
  // AISP is generally between target and target * 2 (with fees and commissions)
  // We use a wider bracket to be safe.
  let left = target;
  let right = target * 10; // Extremely safe upper bound

  for (let i = 0; i < 60; i++) {
    const mid = (left + right) / 2;
    const res = calculateBreakdown(mid, level, articleType, isReverseLogistics, reverseRegion, reverseMode, reversePercent, Marketplace.MYNTRA, brand, manualRateCard, buffers);
    
    if (res.totalActualSettlement < target) {
      left = mid;
    } else {
      right = mid;
    }
  }

  return (left + right) / 2;
};
