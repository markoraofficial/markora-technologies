/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { doc, increment, updateDoc, serverTimestamp } from 'firebase/firestore';
import { Check, GitCompare, LogIn, Shield, ShoppingBag, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AlertsModal } from './components/AlertsModal';
import { AuthModal } from './components/AuthModal';
import { CartView } from './components/CartView';
import { CategoriesView } from './components/CategoriesView';
import { CityAreaModal } from './components/CityAreaModal';
import { CompareModal } from './components/CompareModal';
import { HomeView } from './components/HomeView';
import { MessagingModal } from './components/MessagingModal';
import { BottomNavigation, TopNavigation } from './components/Navigation';
import { ProductDetailSheet } from './components/ProductDetailSheet';
import { ProfileView } from './components/ProfileView';
import { ReportModal } from './components/ReportModal';
import { SellerDashboardView } from './components/SellerDashboardView';
import { SellerStorefrontView } from './components/SellerStorefrontView';
import {
  DEFAULT_COMMISSION_RATE,
  INITIAL_ADDRESSES,
  INITIAL_COUPONS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PRODUCTS,
  INITIAL_REVIEWS,
  INITIAL_SELLERS,
  PAKISTAN_CITY_AREAS,
  formatPKR,
} from './data/catalog';
import { migrateCategoryId } from './data/categories';
import { auth, db, googleAuthProvider } from './lib/firebase';
import {
  adminAwardUserPointsInDb,
  adminCreateCouponInDb,
  adminCreateExpenseInDb,
  adminDeleteExpenseInDb,
  adminMarkCommissionPaidInDb,
  adminRecordCodSettlementInDb,
  adminToggleCouponInDb,
  adminToggleProductFlashInDb,
  adminToggleProductHiddenInDb,
  adminToggleSellerVerifiedInDb,
  adminToggleUserStatusInDb,
  adminUpdateCommissionInDb,
  adminUpdateOrderStatusInDb,
  adminUpdateReturnStatusInDb,
  adminUpdateSellerStatusInDb,
  adminResolveReportInDb,
  dropSellerProductPrice,
  executeVerifiedCheckout,
  isVerifiedAdminAccount,
  markNotificationsReadInDb,
  publishSellerProduct,
  registerSellerWithKyc,
  saveUserAddressInDb,
  seedDemoCatalogIfNeeded,
  sendChatMessageInDb,
  setDefaultUserAddressInDb,
  submitProductReviewInDb,
  submitReportInDb,
  submitReturnInDb,
  subscribePublicCatalog,
  subscribeUserScopedData,
  updateCustomerProfileInDb,
  updateSellerProductInventory,
  updateVendorOrderStatusInDb,
  upsertSignedInUser,
  verifyBackendSession,
} from './services/marketplaceStore';
import {
  AlertNotification,
  AuthSessionUser,
  BusinessExpense,
  CartItem,
  CategoryId,
  ChatThread,
  Coupon,
  DeliveryAddress,
  ExpenseCategory,
  Language,
  MainCategoryId,
  MarketplaceUser,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductReview,
  ReportDispute,
  ReturnRequest,
  Seller,
  SellerPrivateKyc,
  TabId,
  VendorSubOrder,
  WorkspaceMode,
} from './types';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeProducts(list: Product[]): Product[] {
  return list.map((p) => ({
    ...p,
    category: migrateCategoryId(String(p.category)),
  }));
}

export default function App() {
  // Authentication & Session State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthSessionUser | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingWorkspaceRef = useRef<WorkspaceMode | null>(null);

  // Navigation & Preferences
  const [workspace, setWorkspace] = useState<WorkspaceMode>('buyer');
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [language, setLanguage] = useState<Language>(() => readStorage('mk_lang', 'en'));
  const [selectedCity, setSelectedCity] = useState<string>(() =>
    readStorage('mk_city', 'Karachi')
  );
  const [selectedArea, setSelectedArea] = useState<string>(() =>
    readStorage('mk_area', PAKISTAN_CITY_AREAS['Karachi'][0])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoriesFilter, setCategoriesFilter] = useState<CategoryId>('all');

  // Public Catalog State (Firestore synced + initial fallback before first seed)
  const [sellers, setSellers] = useState<Seller[]>(INITIAL_SELLERS);
  const [activeSellerId, setActiveSellerId] = useState<string>('');
  const [products, setProducts] = useState<Product[]>(() =>
    normalizeProducts(INITIAL_PRODUCTS)
  );
  const [reviews, setReviews] = useState<ProductReview[]>(INITIAL_REVIEWS);
  const [coupons, setCoupons] = useState<Coupon[]>(INITIAL_COUPONS);
  const [commissionRate, setCommissionRate] = useState<number>(DEFAULT_COMMISSION_RATE);

  // Local Guest Shopping Preferences
  const [followedSellerIds, setFollowedSellerIds] = useState<string[]>(() =>
    readStorage('mk_followed_sellers', ['sel-horology'])
  );
  const [claimedCoupons, setClaimedCoupons] = useState<string[]>(() =>
    readStorage('mk_claimed_coupons', [])
  );
  const [promoCode, setPromoCode] = useState('');
  const [cart, setCart] = useState<CartItem[]>(() =>
    readStorage('mk_cart', [{ productId: 'mk-foot-01', variant: 'EU 42', quantity: 1 }])
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    readStorage('mk_wishlist', ['mk-watch-01', 'mk-frag-01'])
  );
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [priceAlertIds, setPriceAlertIds] = useState<string[]>(() =>
    readStorage('mk_price_alerts', ['mk-watch-01'])
  );
  const [restockAlertIds, setRestockAlertIds] = useState<string[]>(() =>
    readStorage('mk_restock_alerts', ['mk-app-02'])
  );

  // User-Scoped & Admin Firestore State
  const [orders, setOrders] = useState<Order[]>([]);
  const [vendorOrders, setVendorOrders] = useState<VendorSubOrder[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [reports, setReports] = useState<ReportDispute[]>([]);
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [notifications, setNotifications] = useState<AlertNotification[]>(INITIAL_NOTIFICATIONS);
  const [users, setUsers] = useState<MarketplaceUser[]>([]);
  const [sellerPrivateMap, setSellerPrivateMap] = useState<Record<string, SellerPrivateKyc>>({});
  const [customerAddresses, setCustomerAddresses] = useState<Record<string, DeliveryAddress[]>>({});
  const [expenses, setExpenses] = useState<BusinessExpense[]>([]);
  const [addresses, setAddresses] = useState<DeliveryAddress[]>(INITIAL_ADDRESSES);
  const [preferredPayment] = useState<PaymentMethod>('cod');

  // Modals / Sheets
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [storefrontSellerId, setStorefrontSellerId] = useState<string | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [isAlertsModalOpen, setIsAlertsModalOpen] = useState(false);
  const [chatTarget, setChatTarget] = useState<{ sellerId: string; productId?: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: 'product' | 'seller';
    id: string;
    name: string;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const openAuthModal = (reason?: string) => {
    setAuthReason(reason);
    setAuthError(null);
    setIsAuthModalOpen(true);
  };

  // Persist non-sensitive buyer shopping preferences locally
  useEffect(() => {
    writeStorage('mk_lang', language);
    writeStorage('mk_city', selectedCity);
    writeStorage('mk_area', selectedArea);
    writeStorage('mk_followed_sellers', followedSellerIds);
    writeStorage('mk_claimed_coupons', claimedCoupons);
    writeStorage('mk_cart', cart);
    writeStorage('mk_wishlist', wishlistIds);
    writeStorage('mk_price_alerts', priceAlertIds);
    writeStorage('mk_restock_alerts', restockAlertIds);
  }, [
    language,
    selectedCity,
    selectedArea,
    followedSellerIds,
    claimedCoupons,
    cart,
    wishlistIds,
    priceAlertIds,
    restockAlertIds,
  ]);

  // Always subscribe to public marketplace catalog
  useEffect(() => {
    const unsubPublic = subscribePublicCatalog({
      onSellers: (list) => setSellers(list),
      onProducts: (list) => setProducts(normalizeProducts(list)),
      onReviews: (list) => setReviews(list),
      onCoupons: (list) => setCoupons(list),
      onCommission: (rate) => setCommissionRate(rate),
    });
    return () => unsubPublic();
  }, []);

  // Auth listener + User-scoped Firestore listeners
  useEffect(() => {
    let unsubUserData: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserData) {
        unsubUserData();
        unsubUserData = null;
      }

      setFirebaseUser(fbUser);

      if (!fbUser) {
        setCurrentUser(null);
        setOrders([]);
        setVendorOrders([]);
        setReturns([]);
        setReports([]);
        setChats([]);
        setUsers([]);
        setSellerPrivateMap({});
        setCustomerAddresses({});
        setExpenses([]);
        setAddresses(INITIAL_ADDRESSES);
        setNotifications(INITIAL_NOTIFICATIONS);
        setWorkspace('buyer');
        return;
      }

      try {
        const [profile, backendSession] = await Promise.all([
          upsertSignedInUser(fbUser),
          verifyBackendSession(fbUser),
        ]);
        const isAdmin =
          profile.isAdmin ||
          Boolean(backendSession?.isAdmin) ||
          isVerifiedAdminAccount(fbUser);

        const resolvedUser: AuthSessionUser = {
          ...profile,
          isAdmin,
          role: isAdmin ? 'Admin' : profile.role,
        };
        setCurrentUser(resolvedUser);

        if (isVerifiedAdminAccount(fbUser)) {
          await seedDemoCatalogIfNeeded(fbUser).catch(() => false);
        }

        if (pendingWorkspaceRef.current === 'seller') {
          setWorkspace('seller');
          pendingWorkspaceRef.current = null;
        } else if (pendingWorkspaceRef.current === 'admin' && isAdmin) {
          setWorkspace('admin');
          pendingWorkspaceRef.current = null;
        }

        unsubUserData = subscribeUserScopedData(fbUser, isAdmin, {
          onProfile: (partial) =>
            setCurrentUser((prev) => (prev ? { ...prev, ...partial } : prev)),
          onOrders: (list) => setOrders(list),
          onVendorOrders: (list) => setVendorOrders(list),
          onAddresses: (list) => setAddresses(list),
          onNotifications: (list) =>
            setNotifications(list.length > 0 ? list : INITIAL_NOTIFICATIONS),
          onReturns: (list) => setReturns(list),
          onReports: (list) => setReports(list),
          onAdminUsers: (list) => setUsers(list),
          onAdminSellerPrivate: (records) => setSellerPrivateMap(records),
          onAdminCustomerAddresses: (records) => setCustomerAddresses(records),
          onAdminExpenses: (list) => setExpenses(list),
          onChats: (list) => setChats(list),
        });
      } catch (err) {
        console.error('Session bootstrap error:', err);
      }
    });

    return () => {
      unsubAuth();
      if (unsubUserData) unsubUserData();
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab, workspace]);

  // Derived seller ownership for Seller Hub RBAC
  const ownedSellers = currentUser?.isAdmin
    ? sellers
    : firebaseUser
      ? sellers.filter((s) => s.ownerUid === firebaseUser.uid)
      : [];
  const hasSellerAccount = ownedSellers.length > 0;

  useEffect(() => {
    if (ownedSellers.length > 0 && !ownedSellers.some((s) => s.id === activeSellerId)) {
      setActiveSellerId(ownedSellers[0].id);
    } else if (ownedSellers.length === 0 && activeSellerId) {
      setActiveSellerId('');
    }
  }, [ownedSellers, activeSellerId]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setIsAuthModalOpen(false);
      showToast('Signed in to MARKORA');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      setAuthError(msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setWorkspace('buyer');
    showToast('Signed out');
  };

  const handleChangeWorkspace = (next: WorkspaceMode) => {
    if (next === 'seller' && !firebaseUser) {
      pendingWorkspaceRef.current = 'seller';
      openAuthModal('Sign in with Google to apply for a MARKORA Seller Storefront or manage your store.');
      return;
    }
    if (next === 'admin' && !firebaseUser) {
      pendingWorkspaceRef.current = 'admin';
    }
    setWorkspace(next);
  };

  // Cart Handlers
  const handleAddToCart = (product: Product, variant: string, quantity = 1) => {
    if (!product.inStock) {
      showToast('Item is currently out of stock');
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.variant === variant
      );
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
        return updated;
      }
      return [...prev, { productId: product.id, variant, quantity }];
    });
    showToast(`Added ${product.name} to cart`);
  };

  const handleQuickAdd = (product: Product) => {
    handleAddToCart(product, product.variants[0] || 'Standard', 1);
  };

  const handleUpdateQuantity = (productId: string, variant: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.variant === variant
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (productId: string, variant: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variant === variant))
    );
  };

  // Wishlist, Compare, Alerts
  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleToggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) {
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 3) {
        showToast('Compare up to 3 products at a time');
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleTogglePriceAlert = (productId: string) => {
    setPriceAlertIds((prev) => {
      const exists = prev.includes(productId);
      showToast(exists ? 'Price-drop alert disabled' : 'Price-drop alert enabled');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleToggleRestockAlert = (productId: string) => {
    setRestockAlertIds((prev) => {
      const exists = prev.includes(productId);
      showToast(exists ? 'Restock alert disabled' : 'We will notify you when restocked');
      return exists ? prev.filter((id) => id !== productId) : [...prev, productId];
    });
  };

  const handleClaimCoupon = (code: string) => {
    setClaimedCoupons((prev) => (prev.includes(code) ? prev : [...prev, code]));
    setPromoCode(code);
    showToast(`Voucher ${code} claimed & applied to Cart`);
  };

  // Verified Atomic Checkout & Multi-Vendor Order Creation
  const handlePlaceOrder = async (details: {
    fullName: string;
    phone: string;
    city: string;
    area: string;
    streetAddress: string;
    paymentMethod: PaymentMethod;
    paymentVerificationCode?: string;
    useRewardPoints: boolean;
    totalPKR: number;
    pointsUsed: number;
  }): Promise<Order> => {
    if (!firebaseUser) {
      openAuthModal('Sign in with Google to place your verified MARKORA order.');
      throw new Error('Authentication required for checkout.');
    }
    const createdOrder = await executeVerifiedCheckout(firebaseUser, {
      cart,
      catalogFallback: products,
      couponsFallback: coupons,
      fullName: details.fullName,
      phone: details.phone,
      city: details.city,
      area: details.area,
      streetAddress: details.streetAddress,
      paymentMethod: details.paymentMethod,
      paymentVerificationCode: details.paymentVerificationCode,
      promoCode,
      useRewardPoints: details.useRewardPoints,
      commissionRateFallback: commissionRate,
    });
    setCart([]);
    setPromoCode('');
    showToast(`Order #${createdOrder.id} confirmed!`);
    return createdOrder;
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to manage orders.');
      return;
    }
    try {
      await adminUpdateOrderStatusInDb(orderId, status, Boolean(currentUser?.isAdmin));
      showToast(`Order #${orderId} → ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order status.');
    }
  };

  const handleRecordCodSettlement = async (
    order: Order,
    payload: { courierRef: string; collectedAmountPKR: number }
  ) => {
    if (!firebaseUser || !currentUser?.isAdmin) {
      throw new Error('Verified Admin authentication required.');
    }
    await adminRecordCodSettlementInDb(firebaseUser, order, payload);
    showToast(`COD settled for #${order.id} (${payload.courierRef})`);
  };

  const handleMarkCommissionPaid = async (
    order: Order,
    payload: { payoutRef: string }
  ) => {
    if (!firebaseUser || !currentUser?.isAdmin) {
      throw new Error('Verified Admin authentication required.');
    }
    await adminMarkCommissionPaidInDb(firebaseUser, order, payload);
    showToast(`Commission marked Paid for #${order.id}`);
  };

  const handleUpdateVendorOrderStatus = async (vendorOrderId: string, status: OrderStatus) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to update fulfillment status.');
      return;
    }
    try {
      await updateVendorOrderStatusInDb(vendorOrderId, status);
      showToast(`Sub-order #${vendorOrderId} → ${status}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update sub-order.');
    }
  };

  const handleSubmitReturnRequest = async (req: {
    orderId: string;
    productName: string;
    reason: string;
    refundMethod: 'Wallet Credit' | 'JazzCash / Easypaisa' | 'Bank Transfer';
    amountPKR: number;
    notes: string;
  }) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to submit a return or refund request.');
      return;
    }
    try {
      const returnId = await submitReturnInDb(firebaseUser, req);
      showToast(`Return request ${returnId} submitted`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit return request.');
    }
  };

  const handleSubmitReview = async (productId: string, rating: number, comment: string) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to publish a buyer review.');
      return;
    }
    const product = products.find((p) => p.id === productId);
    if (!product) return;

    const verifiedPurchase = orders.some((o) =>
      o.items.some((item) => item.productId === productId)
    );
    try {
      await submitProductReviewInDb(firebaseUser, product, {
        buyerName: currentUser?.displayName || firebaseUser.displayName || 'MARKORA Buyer',
        buyerCity: selectedCity,
        rating,
        comment,
        verifiedPurchase,
      });
      showToast('Review published');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to post review.');
    }
  };

  const handleSendMessage = async (sellerId: string, text: string, productId?: string) => {
    if (!firebaseUser) {
      openAuthModal('Sign in with Google to message MARKORA sellers directly.');
      return;
    }
    const seller = sellers.find((s) => s.id === sellerId);
    if (!seller) return;
    try {
      await sendChatMessageInDb(firebaseUser, {
        seller,
        sender: 'buyer',
        text,
        productId,
        buyerUid: firebaseUser.uid,
        buyerName: currentUser?.displayName || firebaseUser.displayName || 'Shopper',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const handleSellerReplyChat = async (sellerId: string, text: string) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to reply to buyer inquiries.');
      return;
    }
    const seller = sellers.find((s) => s.id === sellerId);
    if (!seller) return;
    const thread = chats.find((c) => c.sellerId === sellerId);
    try {
      await sendChatMessageInDb(firebaseUser, {
        seller,
        sender: 'seller',
        text,
        buyerUid: thread?.buyerUid || firebaseUser.uid,
        buyerName: thread?.buyerName || 'Buyer',
      });
      showToast('Reply sent to buyer');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send reply.');
    }
  };

  const handleSubmitReport = async (payload: {
    targetType: 'product' | 'seller';
    targetId: string;
    targetName: string;
    reason: string;
    details: string;
  }) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to submit a Buyer Protection report.');
      return;
    }
    try {
      const reportId = await submitReportInDb(firebaseUser, {
        ...payload,
        reporterName: currentUser?.displayName || firebaseUser.displayName || 'Shopper',
      });
      showToast(`Report ${reportId} filed for Admin review`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to file report.');
    }
  };

  // Seller Dashboard Handlers
  const handleRegisterSeller = async (payload: {
    name: string;
    city: string;
    area: string;
    category: MainCategoryId;
    tagline: string;
    cnicOrNtn: string;
    payoutMethod: SellerPrivateKyc['payoutMethod'];
    payoutAccount: string;
    contactPhone: string;
    contactEmail?: string;
    shopAddress?: string;
  }) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to register a MARKORA storefront.');
      return;
    }
    const created = await registerSellerWithKyc(firebaseUser, payload);
    setActiveSellerId(created.id);
    showToast(`Store "${created.name}" submitted — Pending Admin KYC approval.`);
  };

  const handleAddSellerProduct = async (payload: {
    sellerId: string;
    name: string;
    category: MainCategoryId;
    subcategory: string;
    pricePKR: number;
    stockCount: number;
    variant: string;
    description: string;
    flashDeal: boolean;
  }) => {
    if (!firebaseUser) {
      openAuthModal('Sign in to publish products.');
      return;
    }
    const seller = ownedSellers.find((s) => s.id === payload.sellerId);
    if (!seller) {
      throw new Error('Selected storefront not found.');
    }
    const created = await publishSellerProduct(firebaseUser, seller, payload);
    showToast(`${created.name} published to marketplace`);
  };

  const handleUpdateProductInventory = async (productId: string, stockCount: number) => {
    if (!firebaseUser) return;
    try {
      await updateSellerProductInventory(productId, stockCount);
      showToast('Inventory updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update inventory.');
    }
  };

  const handleDropProductPrice = async (productId: string, newPricePKR: number) => {
    if (!firebaseUser) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    try {
      await dropSellerProductPrice(prod, newPricePKR);
      showToast(`Price updated to ${formatPKR(newPricePKR)}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update price.');
    }
  };

  const handleSimulateReferral = async () => {
    if (!firebaseUser) {
      openAuthModal('Sign in to earn and track referral rewards.');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        referralCount: increment(1),
        rewardPoints: increment(250),
        updatedAt: serverTimestamp(),
      });
      showToast('+250 reward points credited from referral!');
    } catch {
      showToast('Could not credit referral bonus.');
    }
  };

  const handleSeedDemoCatalog = async () => {
    if (!firebaseUser || !currentUser?.isAdmin) {
      showToast('Only verified Admins can sync the demo catalog.');
      return;
    }
    try {
      await seedDemoCatalogIfNeeded(firebaseUser, true);
      showToast('Firestore demo catalog synced');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Demo catalog sync failed.');
    }
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const unreadAlerts = notifications.filter((n) => !n.read).length;
  const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0] || INITIAL_ADDRESSES[0];
  const compareProducts = products.filter((p) => compareIds.includes(p.id));
  const storefrontSeller = sellers.find((s) => s.id === storefrontSellerId) || null;
  const chatSeller = chatTarget ? sellers.find((s) => s.id === chatTarget.sellerId) || null : null;
  const chatProduct = chatTarget?.productId
    ? products.find((p) => p.id === chatTarget.productId) || null
    : null;
  const activeChatMessages = chatTarget
    ? chats.find((c) => c.sellerId === chatTarget.sellerId)?.messages || []
    : [];

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#F8F8F9] text-[#18181B] flex flex-col"
    >
      <TopNavigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={cartCount}
        selectedCity={selectedCity}
        selectedArea={selectedArea}
        onOpenLocationPicker={() => setIsLocationModalOpen(true)}
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ur' : 'en'))}
        unreadAlerts={unreadAlerts}
        onOpenAlerts={() => setIsAlertsModalOpen(true)}
        workspace={workspace}
        onChangeWorkspace={handleChangeWorkspace}
        currentUser={currentUser}
        hasSellerAccount={hasSellerAccount}
        onOpenAuth={() => openAuthModal()}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 pb-24 md:pb-8">
        {workspace === 'seller' && firebaseUser && (
          <SellerDashboardView
            sellers={ownedSellers}
            activeSellerId={activeSellerId}
            onSelectActiveSeller={setActiveSellerId}
            products={products}
            vendorOrders={vendorOrders}
            chats={chats}
            commissionRate={commissionRate}
            isAdmin={Boolean(currentUser?.isAdmin)}
            ownerEmail={currentUser?.email || firebaseUser.email || ''}
            onBackToMarketplace={() => setWorkspace('buyer')}
            onRegisterSeller={handleRegisterSeller}
            onAddProduct={handleAddSellerProduct}
            onUpdateProductInventory={handleUpdateProductInventory}
            onDropProductPrice={handleDropProductPrice}
            onUpdateVendorOrderStatus={handleUpdateVendorOrderStatus}
            onSellerReplyChat={handleSellerReplyChat}
          />
        )}

        {workspace === 'admin' && !currentUser?.isAdmin && (
          <div className="max-w-2xl mx-auto px-4 md:px-6 py-10">
            <div className="p-6 sm:p-8 rounded-2xl bg-white border border-[#E4E4E7] space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#18181B] text-[#F97316] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#18181B]">
                    MARKORA Admin Dashboard
                  </h1>
                  <p className="text-xs text-[#71717A] mt-0.5">
                    Protected marketplace operations, seller approvals, COD orders, and 10% commission records
                  </p>
                </div>
              </div>

              {!firebaseUser ? (
                <div className="p-4 rounded-xl bg-[#F8F8F9] border border-[#E4E4E7] space-y-3">
                  <p className="text-sm text-[#18181B]">
                    Sign in with the authorized MARKORA administrator account to load live Firestore customer, seller, product, order, and commission data.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        pendingWorkspaceRef.current = 'admin';
                        openAuthModal('Sign in with your authorized MARKORA Admin Google account.');
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Sign In as Admin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkspace('buyer')}
                      className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E4E4E7] text-xs font-semibold text-[#18181B] cursor-pointer"
                    >
                      Back to Marketplace
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] space-y-3">
                  <p className="text-sm text-[#9A3412]">
                    Signed in as <strong>{currentUser?.email || firebaseUser.email}</strong>. Private customer, seller KYC, and commission records are restricted to authorized MARKORA administrators.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await signOut(auth);
                        pendingWorkspaceRef.current = 'admin';
                        openAuthModal('Sign in with your authorized MARKORA Admin Google account.');
                      }}
                      className="min-h-[44px] px-5 rounded-xl bg-[#18181B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Switch to Admin Account
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkspace('buyer')}
                      className="min-h-[44px] px-4 rounded-xl bg-white border border-[#E4E4E7] text-xs font-semibold text-[#18181B] cursor-pointer"
                    >
                      Back to Marketplace
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {workspace === 'admin' && currentUser?.isAdmin && (
          <AdminDashboardView
            users={users}
            sellers={sellers}
            sellerPrivateMap={sellerPrivateMap}
            customerAddresses={customerAddresses}
            products={products}
            orders={orders}
            vendorOrders={vendorOrders}
            coupons={coupons}
            reports={reports}
            returns={returns}
            expenses={expenses}
            commissionRate={commissionRate}
            onChangeCommissionRate={(rate) => {
              setCommissionRate(rate);
              adminUpdateCommissionInDb(rate).catch(() => {});
            }}
            onBackToMarketplace={() => setWorkspace('buyer')}
            onToggleUserStatus={(userId) => {
              const target = users.find((u) => u.id === userId || u.uid === userId);
              if (target) adminToggleUserStatusInDb(target).catch(() => {});
            }}
            onAwardUserPoints={(userId, pts) => {
              const target = users.find((u) => u.id === userId || u.uid === userId);
              if (target) adminAwardUserPointsInDb(target, pts).catch(() => {});
            }}
            onToggleSellerVerified={(sellerId) => {
              const target = sellers.find((s) => s.id === sellerId);
              if (target) adminToggleSellerVerifiedInDb(target).catch(() => {});
            }}
            onUpdateSellerStatus={(sellerId, status) => {
              adminUpdateSellerStatusInDb(sellerId, status).catch(() => {});
            }}
            onToggleProductHidden={(productId) => {
              const target = products.find((p) => p.id === productId);
              if (target) adminToggleProductHiddenInDb(target).catch(() => {});
            }}
            onToggleProductFlash={(productId) => {
              const target = products.find((p) => p.id === productId);
              if (target) adminToggleProductFlashInDb(target).catch(() => {});
            }}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onRecordCodSettlement={handleRecordCodSettlement}
            onMarkCommissionPaid={handleMarkCommissionPaid}
            onCreateExpense={async (payload) => {
              if (!firebaseUser) return;
              await adminCreateExpenseInDb(firebaseUser, payload);
              showToast(`Expense "${payload.title}" recorded in Firestore`);
            }}
            onDeleteExpense={async (expenseId) => {
              await adminDeleteExpenseInDb(expenseId);
              showToast('Expense removed from ledger');
            }}
            onToggleCoupon={(code) => {
              const target = coupons.find((c) => c.code === code);
              if (target) adminToggleCouponInDb(target).catch(() => {});
            }}
            onCreateCoupon={(c) => {
              adminCreateCouponInDb(c).catch(() => {});
            }}
            onResolveReport={(reportId, status) => {
              adminResolveReportInDb(reportId, status).catch(() => {});
            }}
            onUpdateReturnStatus={(returnId, status) => {
              adminUpdateReturnStatusInDb(returnId, status)
                .then(() => showToast(`Return ${returnId} → ${status}`))
                .catch(() => showToast('Unable to update return status.'));
            }}
            onSeedDemoCatalog={handleSeedDemoCatalog}
          />
        )}

        {workspace === 'buyer' && activeTab === 'home' && (
          <HomeView
            products={products}
            sellers={sellers}
            coupons={coupons}
            claimedCoupons={claimedCoupons}
            language={language}
            selectedCity={selectedCity}
            selectedArea={selectedArea}
            onOpenLocationPicker={() => setIsLocationModalOpen(true)}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            restockAlertIds={restockAlertIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
            onToggleRestockAlert={handleToggleRestockAlert}
            onSelectProduct={setSelectedProduct}
            onSelectSeller={setStorefrontSellerId}
            onQuickAdd={handleQuickAdd}
            onOpenCategories={(cat) => {
              if (cat) setCategoriesFilter(cat);
              setActiveTab('categories');
            }}
            onClaimCoupon={handleClaimCoupon}
          />
        )}

        {workspace === 'buyer' && activeTab === 'categories' && (
          <CategoriesView
            products={products}
            sellers={sellers}
            language={language}
            selectedCity={selectedCity}
            selectedArea={selectedArea}
            onOpenLocationPicker={() => setIsLocationModalOpen(true)}
            activeCategory={categoriesFilter}
            onChangeCategory={setCategoriesFilter}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            wishlistIds={wishlistIds}
            compareIds={compareIds}
            restockAlertIds={restockAlertIds}
            onToggleWishlist={handleToggleWishlist}
            onToggleCompare={handleToggleCompare}
            onToggleRestockAlert={handleToggleRestockAlert}
            onSelectProduct={setSelectedProduct}
            onSelectSeller={setStorefrontSellerId}
            onQuickAdd={handleQuickAdd}
          />
        )}

        {workspace === 'buyer' && activeTab === 'cart' && (
          <CartView
            cart={cart}
            products={products}
            coupons={coupons}
            language={language}
            selectedCity={selectedCity}
            selectedArea={selectedArea}
            onChangeLocation={(c, a) => {
              setSelectedCity(c);
              setSelectedArea(a);
            }}
            promoCode={promoCode}
            onApplyPromoCode={setPromoCode}
            rewardPoints={currentUser?.rewardPoints ?? 0}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveCartItem}
            addresses={addresses}
            defaultAddress={defaultAddress}
            preferredPayment={preferredPayment}
            isSignedIn={Boolean(firebaseUser)}
            onOpenAuth={() => openAuthModal('Sign in with Google to verify payment and place your order.')}
            onPlaceOrder={handlePlaceOrder}
            onBrowseHome={() => setActiveTab('home')}
            onViewProfileOrders={() => setActiveTab('profile')}
          />
        )}

        {workspace === 'buyer' && activeTab === 'profile' && (
          <ProfileView
            currentUser={currentUser}
            hasSellerAccount={hasSellerAccount}
            onOpenAuth={() => openAuthModal()}
            onSignOut={handleSignOut}
            language={language}
            onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'ur' : 'en'))}
            orders={orders}
            returns={returns}
            wishlistIds={wishlistIds}
            products={products}
            sellers={sellers}
            chats={chats}
            addresses={addresses}
            rewardPoints={currentUser?.rewardPoints ?? 0}
            referralCode={currentUser?.referralCode || 'SIGN-IN-FOR-CODE'}
            referralCount={currentUser?.referralCount ?? 0}
            onSimulateReferral={handleSimulateReferral}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onSubmitReturnRequest={handleSubmitReturnRequest}
            onSetDefaultAddress={(id) => {
              const found = addresses.find((a) => a.id === id);
              if (found) {
                setSelectedCity(found.city);
                setSelectedArea(found.area);
              }
              if (firebaseUser) {
                setDefaultUserAddressInDb(firebaseUser, addresses, id).catch(() => {});
              } else {
                setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
              }
            }}
            onAddAddress={(addr) => {
              if (!firebaseUser) {
                openAuthModal('Sign in to save delivery addresses to your account.');
                return;
              }
              saveUserAddressInDb(firebaseUser, addr)
                .then(() => showToast('Address saved'))
                .catch(() => showToast('Could not save address'));
            }}
            onUpdateProfile={async (payload) => {
              if (!firebaseUser) {
                openAuthModal('Sign in to update your customer profile.');
                return;
              }
              await updateCustomerProfileInDb(firebaseUser, payload);
              setSelectedCity(payload.city);
              setSelectedArea(payload.area);
              showToast('Customer contact profile saved');
            }}
            onToggleWishlist={handleToggleWishlist}
            onQuickAdd={handleQuickAdd}
            onOpenChat={(sellerId) => setChatTarget({ sellerId })}
            onSwitchWorkspace={handleChangeWorkspace}
            onSeedDemoData={currentUser?.isAdmin ? handleSeedDemoCatalog : undefined}
          />
        )}
      </main>

      <BottomNavigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cartCount={cartCount}
        language={language}
        workspace={workspace}
        onChangeWorkspace={handleChangeWorkspace}
      />

      {/* Modals & Sheets */}
      <AuthModal
        isOpen={isAuthModalOpen}
        reason={authReason}
        isSigningIn={isSigningIn}
        errorMessage={authError}
        onClose={() => setIsAuthModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
      />

      <CityAreaModal
        isOpen={isLocationModalOpen}
        selectedCity={selectedCity}
        selectedArea={selectedArea}
        addresses={addresses}
        onClose={() => setIsLocationModalOpen(false)}
        onConfirmLocation={(c, a) => {
          setSelectedCity(c);
          setSelectedArea(a);
          showToast(`Delivering to ${c} · ${a}`);
        }}
      />

      <ProductDetailSheet
        product={selectedProduct}
        seller={selectedProduct ? sellers.find((s) => s.id === selectedProduct.sellerId) : undefined}
        reviews={reviews}
        city={selectedCity}
        area={selectedArea}
        onOpenLocationPicker={() => setIsLocationModalOpen(true)}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        isCompared={selectedProduct ? compareIds.includes(selectedProduct.id) : false}
        hasPriceAlert={selectedProduct ? priceAlertIds.includes(selectedProduct.id) : false}
        hasRestockAlert={selectedProduct ? restockAlertIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onTogglePriceAlert={handleTogglePriceAlert}
        onToggleRestockAlert={handleToggleRestockAlert}
        onAddToCart={handleAddToCart}
        onOpenStorefront={(sellerId) => setStorefrontSellerId(sellerId)}
        onOpenChat={(sellerId, productId) => {
          if (!firebaseUser) {
            openAuthModal('Sign in with Google to chat directly with MARKORA sellers.');
            return;
          }
          setChatTarget({ sellerId, productId });
        }}
        onOpenReport={(type, id, name) => {
          if (!firebaseUser) {
            openAuthModal('Sign in with Google to file a Buyer Protection report.');
            return;
          }
          setReportTarget({ type, id, name });
        }}
        onSubmitReview={handleSubmitReview}
      />

      <SellerStorefrontView
        seller={storefrontSeller}
        products={products}
        language={language}
        isFollowing={storefrontSeller ? followedSellerIds.includes(storefrontSeller.id) : false}
        wishlistIds={wishlistIds}
        compareIds={compareIds}
        restockAlertIds={restockAlertIds}
        onClose={() => setStorefrontSellerId(null)}
        onToggleFollow={(sellerId) =>
          setFollowedSellerIds((prev) =>
            prev.includes(sellerId) ? prev.filter((id) => id !== sellerId) : [...prev, sellerId]
          )
        }
        onMessageSeller={(sellerId) => {
          if (!firebaseUser) {
            openAuthModal('Sign in with Google to message this store.');
            return;
          }
          setChatTarget({ sellerId });
        }}
        onReportSeller={(s) => {
          if (!firebaseUser) {
            openAuthModal('Sign in with Google to report a store.');
            return;
          }
          setReportTarget({ type: 'seller', id: s.id, name: s.name });
        }}
        onToggleWishlist={handleToggleWishlist}
        onToggleCompare={handleToggleCompare}
        onToggleRestockAlert={handleToggleRestockAlert}
        onSelectProduct={setSelectedProduct}
        onQuickAdd={handleQuickAdd}
      />

      <CompareModal
        isOpen={isCompareModalOpen}
        products={compareProducts}
        sellers={sellers}
        onClose={() => setIsCompareModalOpen(false)}
        onRemoveProduct={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onQuickAdd={handleQuickAdd}
      />

      <MessagingModal
        isOpen={!!chatTarget}
        seller={chatSeller}
        product={chatProduct}
        messages={activeChatMessages}
        onClose={() => setChatTarget(null)}
        onSendMessage={handleSendMessage}
      />

      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitReport={handleSubmitReport}
      />

      <AlertsModal
        isOpen={isAlertsModalOpen}
        notifications={notifications}
        onClose={() => setIsAlertsModalOpen(false)}
        onMarkAllRead={() => {
          if (firebaseUser) {
            markNotificationsReadInDb(firebaseUser, notifications).catch(() => {});
          } else {
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          }
        }}
        onSelectProductById={(productId) => {
          const found = products.find((p) => p.id === productId);
          if (found) setSelectedProduct(found);
        }}
      />

      {/* Floating Compare Pill Bar */}
      {compareIds.length > 0 && workspace === 'buyer' && (
        <div className="fixed bottom-[68px] md:bottom-6 right-4 z-40 bg-[#18181B] text-white border border-[#EA580C] rounded-2xl px-3.5 py-2.5 shadow-xl flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsCompareModalOpen(true)}
            className="text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <GitCompare className="w-4 h-4 text-[#F97316]" />
            <span>Compare ({compareIds.length}/3)</span>
          </button>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            aria-label="Clear comparison"
            className="text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-sm bg-[#18181B] text-white border border-[#EA580C]/60 rounded-xl px-4 py-3 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Check className="w-4 h-4 text-[#F97316] shrink-0" />
            <span className="text-xs sm:text-sm font-medium truncate">{toastMessage}</span>
          </div>
          {activeTab !== 'cart' && workspace === 'buyer' && (
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setActiveTab('cart');
              }}
              className="text-xs font-semibold text-[#FB923C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>View Cart</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
