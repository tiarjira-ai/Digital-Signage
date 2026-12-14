# Security Specification — Warung Daeng Digital Signage Studio

## 1. Data Invariants
1. Every business document resides under `/tenants/{tenantId}/...` and is accessible ONLY to active members of `{tenantId}` (`/tenants/{tenantId}/memberships/{request.auth.uid}` with `status == 'active'`).
2. Users cannot self-assign `owner` or `admin` roles on an existing tenant owned by another user.
3. Operators (`role == 'operator'`) cannot modify products, prices, media, designs, playlists, or team roles.
4. `marketing` and `designer` roles cannot approve designs (`status == 'approved'`) or modify product prices.
5. `priceHistory` and `auditLogs` are append-only (`allow update, delete: if false`).
6. `DesignVersion` snapshots are immutable once created (`allow update, delete: if false`).
7. All timestamps (`createdAt`, `updatedAt`, `changedAt`) must match `request.time`.
8. Every document ID must pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, length `<= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-Tenant Read**: User A (member of `tenant-a`) attempts `get(/tenants/tenant-b/products/prod_1)`.
2. **Self-Privilege Escalation on Create**: Operator attempts `create(/tenants/warung-daeng/memberships/{uid})` with `role: "owner"`.
3. **Role Tampering on Self-Update**: Designer attempts `update(/tenants/warung-daeng/memberships/{uid})` changing `role` to `"admin"`.
4. **Ghost / Shadow Field Injection**: Owner attempts `create(/tenants/warung-daeng/products/p1)` adding `"isVerified": true`.
5. **Operator Price Manipulation**: Operator attempts `update(/tenants/warung-daeng/products/p1)` setting `price: 100`.
6. **Designer Self-Approval**: Designer attempts `update(/tenants/warung-daeng/designs/d1)` setting `status: "approved"`.
7. **Unverified Email Bypass**: User with `email_verified: false` (even matching admin email) attempts write to `/tenants/warung-daeng/products/p1`.
8. **Backdated Timestamp Injection**: Owner attempts `create(/tenants/warung-daeng/products/p1)` with client-supplied past `createdAt`.
9. **Immutable Audit Log Tampering**: Owner attempts `update` or `delete` on `/tenants/warung-daeng/auditLogs/log1`.
10. **Immutable Price History Tampering**: Admin attempts `delete` on `/tenants/warung-daeng/products/p1/priceHistory/h1`.
11. **Oversized ID Poisoning**: Member attempts `create` with a 300-character document ID.
12. **Blanket List Query Scraping**: Signed-in non-member attempts `list(/tenants/warung-daeng/products)`.
