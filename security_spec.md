# MARKORA Security Specification (Phase 0: Payload-First TDD)

## Core Data Invariants
1. **Non-Admin User Isolation**: Users can only read/write their own `/users/{uid}`, `/users/{uid}/addresses/{id}`, and `/users/{uid}/notifications/{id}` records. Self-assigning `role: 'Admin'` or modifying `role`/`status` is blocked.
2. **Seller Onboarding Gate**: Any authenticated user registering a storefront must set `ownerUid == request.auth.uid`, `status: 'Pending'`, and `verified: false`. Only verified Admins can set `status: 'Active'` or `verified: true`.
3. **Active-Store Catalog Guard**: Sellers can only publish new products under a storefront they own whose status is `'Active'`.
4. **PII Separation**: Seller CNIC/NTN, phone, and payout IBAN/wallet live in `/sellerPrivate/{sellerId}`, completely separated from public `/sellers/{sellerId}`.
5. **Atomic Order & Vendor Sub-Order Binding**: Buyers can only create orders owned by `request.auth.uid` and sub-orders tied atomically (`existsAfter`) to the parent order.
6. **Admin Authority**: Verified Admin (`malikibrar0021@gmail.com` with `email_verified == true` or `/admins/{uid}`) holds exclusive authority over coupons, commissions, seller verification, user suspension, and dispute resolution.

## Adversarial Payloads Verified Against Rules
1. Unauthenticated write to `/products/p1` -> `PERMISSION_DENIED`
2. Buyer self-promoting `/users/{uid}` with `role: 'Admin'` -> `PERMISSION_DENIED`
3. Unverified email spoofing `malikibrar0021@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`
4. New seller registering `/sellers/s1` with `verified: true` or `status: 'Active'` -> `PERMISSION_DENIED`
5. Pending seller attempting to create `/products/p2` -> `PERMISSION_DENIED`
6. Non-owner reading `/sellerPrivate/sel-horology` -> `PERMISSION_DENIED`
7. Shadow update injecting `{ hiddenByAdmin: true }` by seller on `/products/p1` -> `PERMISSION_DENIED`
8. Buyer updating `/orders/o1` `totalPKR` or `status: 'Delivered'` -> `PERMISSION_DENIED`
9. Buyer decrementing product `stockCount` below `0` or altering `pricePKR` -> `PERMISSION_DENIED`
10. Non-participant listing `/chats` without `buyerUid` / `sellerOwnerUid` constraint -> `PERMISSION_DENIED`
11. Injecting oversized >128 char document ID (`isValidId`) -> `PERMISSION_DENIED`
12. Client forging `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`
