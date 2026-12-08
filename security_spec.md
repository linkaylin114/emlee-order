# Security Specification — Emlee Order Firestore Catalog

## 1. Data Invariants
1. Only authenticated, email-verified admins (`linkaylin411@gmail.com`, `kaylinn114@gmail.com`, or an existing `/admins/{uid}` record) can create, update, or delete `/categories`, `/products`, `/variants`, or `/admins`.
2. Unauthenticated storefront visitors and non-admin signed-in users can read (`get` / `list`) **only** documents where `is_active == true`. Hidden/draft categories, products, and variants (`is_active == false`) and `/admins` are never readable by non-admins.
3. Every `/products/{productId}` document must reference an existing `/categories/{categoryId}` via `category_id` (`existsAfter`).
4. Every `/variants/{variantId}` document must reference an existing `/products/{productId}` via `product_id` (`existsAfter`), enforce `price_vnd > 0`, and preserve `product_id` immutably on update.
5. Every `create` and `update` validates exact schema keys (`hasAll` / `hasOnly`), string lengths, regex IDs (`^[a-zA-Z0-9_-]+$`), bounded arrays (`size() <= 10`), immutable `created_at`, and server timestamps (`request.time`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated category write:** Unauthenticated `create` on `/categories/cat_hack`.
2. **Non-admin authenticated product write:** Signed-in non-admin user attempts `create` on `/products/prod_hack`.
3. **Spoofed unverified admin email:** Signed-in user with `email: 'linkaylin411@gmail.com'` and `email_verified: false` attempts write.
4. **Shadow/Ghost field injection:** Admin payload on `/products/prod_1` includes unexpected key `extraFlag: true`.
5. **Orphan product without existing category:** Admin creates `/products/prod_orphan` with non-existent `category_id: 'cat_missing'`.
6. **Orphan variant without existing product:** Admin creates `/variants/var_orphan` with non-existent `product_id: 'prod_missing'`.
7. **Zero or negative VND price:** Admin creates `/variants/var_free` with `price_vnd: 0` or `-5000`.
8. **Oversized image_urls array (> 10 items) or base64 > 1000 chars:** Admin sets `image_urls` with 11 items or a >1000 char string.
9. **ID poisoning (> 80 chars or invalid chars):** Document ID `../bad_id` or 200-char string.
10. **Client-forged timestamp:** Payload sets `created_at` or `updated_at` to a past timestamp instead of `request.time`.
11. **Self-assigned admin privilege escalation:** Non-admin attempts `setDoc` on `/admins/{theirUid}`.
12. **Blanket list query for inactive drafts:** Non-admin runs `list` on `/products` without `where('is_active', '==', true)`.
