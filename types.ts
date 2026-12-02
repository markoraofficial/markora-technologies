export type TabId = 'home' | 'categories' | 'cart' | 'profile';

export type WorkspaceMode = 'buyer' | 'seller' | 'admin';

export type Language = 'en' | 'ur';

export type MainCategoryId =
  | 'mobiles-tablets'
  | 'mobile-accessories'
  | 'computers-laptops'
  | 'electronics-gadgets'
  | 'mens-fashion'
  | 'womens-fashion'
  | 'kids-baby'
  | 'shoes-footwear'
  | 'watches'
  | 'bags-wallets'
  | 'beauty-personal-care'
  | 'skincare-makeup'
  | 'home-living'
  | 'kitchen-dining'
  | 'furniture-decor'
  | 'home-appliances'
  | 'grocery-food'
  | 'health-wellness'
  | 'sports-fitness'
  | 'toys-games'
  | 'books-stationery'
  | 'automotive-motorcycle'
  | 'jewelry-accessories'
  | 'pet-supplies'
  | 'tools-hardware'
  | 'travel-luggage';

export type CategoryId = 'all' | MainCategoryId;

export type CategoryIconName =
  | 'Layers'
  | 'Smartphone'
  | 'Headphones'
  | 'Laptop'
  | 'Cpu'
  | 'Shirt'
  | 'Sparkles'
  | 'Baby'
  | 'Footprints'
  | 'Watch'
  | 'Briefcase'
  | 'Droplets'
  | 'Palette'
  | 'Home'
  | 'UtensilsCrossed'
  | 'Lamp'
  | 'Refrigerator'
  | 'ShoppingBasket'
  | 'HeartPulse'
  | 'Dumbbell'
  | 'Gamepad2'
  | 'BookOpen'
  | 'Car'
  | 'Gem'
  | 'PawPrint'
  | 'Wrench'
  | 'Luggage';

export interface CategoryInfo {
  id: CategoryId;
  label: string;
  labelUr: string;
  subtitle: string;
  icon: CategoryIconName;
  subcategories: string[];
}

export type SvgArtType =
  | 'shawl'
  | 'lamp'
  | 'waistcoat'
  | 'belt'
  | 'pourover'
  | 'powerbank'
  | 'kurta';

export interface Seller {
  id: string;
  ownerUid?: string;
  name: string;
  city: string;
  area: string;
  tagline: string;
  category: MainCategoryId;
  verified: boolean;
  status: 'Active' | 'Pending' | 'Rejected' | 'Suspended';
  rating: number;
  totalSales: number;
  followers: number;
  joinedDate: string;
  isDemo?: boolean;
}

export interface SellerPrivateKyc {
  sellerId: string;
  ownerUid: string;
  cnicOrNtn: string;
  payoutMethod: 'Bank IBAN' | 'JazzCash' | 'Easypaisa';
  payoutAccount: string;
  contactPhone: string;
  contactEmail?: string;
  shopAddress?: string;
  submittedAt?: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  buyerUid?: string;
  buyerName: string;
  buyerCity: string;
  rating: number;
  comment: string;
  date: string;
  verifiedPurchase: boolean;
  isDemo?: boolean;
}

export interface Product {
  id: string;
  sellerId: string;
  sellerOwnerUid?: string;
  name: string;
  brand: string;
  category: MainCategoryId;
  categoryLabel: string;
  subcategory: string;
  pricePKR: number;
  originalPricePKR?: number;
  rating: number;
  reviewCount: number;
  stockCount: number;
  inStock: boolean;
  featured: boolean;
  trending?: boolean;
  bestSeller?: boolean;
  flashDeal?: boolean;
  soldCount: number;
  tag?: string;
  image?: string;
  svgArt?: SvgArtType;
  variants: string[];
  description: string;
  origin: string;
  deliveryEstimate: string;
  hiddenByAdmin?: boolean;
  isDemo?: boolean;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  type: 'percent' | 'fixed' | 'shipping';
  value: number;
  minOrderPKR: number;
  active: boolean;
  isDemo?: boolean;
}

export interface CartItem {
  productId: string;
  variant: string;
  quantity: number;
}

export type PaymentMethod = 'cod' | 'jazzcash' | 'card';

export interface DeliveryAddress {
  id: string;
  label: string;
  fullName: string;
  phone: string;
  city: string;
  area: string;
  streetAddress: string;
  isDefault: boolean;
  isDemo?: boolean;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export type CommissionStatus = 'Pending' | 'Earned' | 'Paid' | 'Reversed';

export type CodSettlementStatus =
  | 'Not Applicable'
  | 'Pending Collection'
  | 'Settled'
  | 'Cancelled';

export interface Order {
  id: string;
  buyerUid?: string;
  buyerName: string;
  phone?: string;
  date: string;
  status: OrderStatus;
  city: string;
  area: string;
  streetAddress: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: 'Pending COD' | 'Paid' | 'Refunded';
  paymentRef?: string;
  couponCode?: string;
  subtotalPKR?: number;
  discountPKR?: number;
  shippingPKR?: number;
  totalPKR: number;
  commissionRate?: number;
  commissionPKR: number;
  originalCommissionPKR?: number;
  reversedCommissionPKR?: number;
  commissionStatus?: CommissionStatus;
  commissionPaidAt?: string;
  commissionPayoutRef?: string;
  commissionPaidBy?: string;
  codSettlementStatus?: CodSettlementStatus;
  codCourierRef?: string;
  codCollectedAmountPKR?: number;
  codSettledAt?: string;
  codVerifiedBy?: string;
  pointsUsed?: number;
  pointsEarned?: number;
  sellerIds?: string[];
  items: {
    productId: string;
    sellerId: string;
    name: string;
    variant: string;
    quantity: number;
    pricePKR: number;
  }[];
  createdAtMs?: number;
  isDemo?: boolean;
}

export interface VendorSubOrder {
  id: string;
  orderId: string;
  sellerId: string;
  sellerOwnerUid: string;
  buyerUid: string;
  buyerName: string;
  date?: string;
  city: string;
  area: string;
  status: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: 'Pending COD' | 'Paid' | 'Refunded';
  paymentRef?: string;
  items: {
    productId: string;
    sellerId: string;
    name: string;
    variant: string;
    quantity: number;
    pricePKR: number;
  }[];
  subtotalPKR: number;
  commissionRate?: number;
  commissionPKR: number;
  originalCommissionPKR?: number;
  reversedCommissionPKR?: number;
  netPayoutPKR: number;
  commissionStatus?: CommissionStatus;
  commissionPaidAt?: string;
  commissionPayoutRef?: string;
  codSettlementStatus?: CodSettlementStatus;
  codCourierRef?: string;
  codSettledAt?: string;
  createdAtMs?: number;
  isDemo?: boolean;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  buyerUid?: string;
  productName: string;
  reason: string;
  refundMethod: 'Wallet Credit' | 'JazzCash / Easypaisa' | 'Bank Transfer';
  amountPKR: number;
  status: 'Pending Review' | 'Approved' | 'Refunded' | 'Rejected';
  date: string;
  notes: string;
  isDemo?: boolean;
}

export interface ReportDispute {
  id: string;
  targetType: 'product' | 'seller' | 'order';
  targetId: string;
  targetName: string;
  reason: string;
  details: string;
  reporterUid?: string;
  reporterName: string;
  date: string;
  status: 'Open' | 'Investigating' | 'Resolved' | 'Dismissed';
  isDemo?: boolean;
}

export interface ChatMessage {
  id: string;
  senderUid?: string;
  sender: 'buyer' | 'seller';
  text: string;
  timestamp: string;
}

export interface ChatThread {
  id?: string;
  sellerId: string;
  sellerName?: string;
  sellerOwnerUid?: string;
  buyerUid?: string;
  buyerName?: string;
  productId?: string;
  lastMessage?: string;
  messages: ChatMessage[];
}

export interface AlertNotification {
  id: string;
  type: 'price_drop' | 'restock' | 'order' | 'reward';
  title: string;
  body: string;
  productId?: string;
  date: string;
  read: boolean;
}

export interface MarketplaceUser {
  id: string;
  uid?: string;
  name: string;
  email: string;
  phone?: string;
  city: string;
  area?: string;
  defaultAddress?: string;
  joinedDate?: string;
  referralCode?: string;
  referralCount?: number;
  role: 'Buyer' | 'Buyer & Seller' | 'Seller' | 'Admin';
  status: 'Active' | 'Suspended';
  rewardPoints: number;
  ordersCount: number;
  isDemo?: boolean;
}

export interface AuthSessionUser {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  city?: string;
  area?: string;
  defaultAddress?: string;
  joinedDate?: string;
  emailVerified: boolean;
  role: 'Buyer' | 'Seller' | 'Admin';
  status: 'Active' | 'Suspended';
  rewardPoints: number;
  referralCode: string;
  referralCount: number;
  ordersCount: number;
  isAdmin: boolean;
}

export type ExpenseCategory =
  | 'Marketing & Ads'
  | 'Logistics & Packaging'
  | 'Staff & Operations'
  | 'Tech & Hosting'
  | 'Office & Misc';

export interface BusinessExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amountPKR: number;
  date: string;
  notes?: string;
  recordedBy: string;
  createdAtMs?: number;
}

