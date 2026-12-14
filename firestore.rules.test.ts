/**
 * Phase 0 Security Rules Verification Suite (Dirty Dozen)
 * Run against Firebase Emulator Suite when testing locally.
 */
export const DIRTY_DOZEN_CASES = [
  {
    id: 'DD-01',
    name: 'Cross-Tenant Read Blocked',
    collection: '/tenants/tenant-b/products/prod_1',
    actorTenant: 'warung-daeng',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Self-Privilege Escalation on Create Blocked',
    collection: '/tenants/warung-daeng/memberships/attacker_uid',
    payload: { role: 'owner', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Role Tampering on Self-Update Blocked',
    collection: '/tenants/warung-daeng/memberships/designer_uid',
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Ghost / Shadow Field Injection Blocked',
    collection: '/tenants/warung-daeng/products/prod_shadow',
    payload: { name: 'Test', price: 5000, isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Operator Price Manipulation Blocked',
    collection: '/tenants/warung-daeng/products/prod_bakso',
    actorRole: 'operator',
    payload: { price: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Designer Self-Approval Blocked',
    collection: '/tenants/warung-daeng/designs/design_1',
    actorRole: 'designer',
    payload: { status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Unverified Email Bypass Blocked',
    collection: '/tenants/warung-daeng/products/prod_unverified',
    emailVerified: false,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Backdated Timestamp Injection Blocked',
    collection: '/tenants/warung-daeng/products/prod_backdate',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Immutable Audit Log Update/Delete Blocked',
    collection: '/tenants/warung-daeng/auditLogs/log_1',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Immutable Price History Tampering Blocked',
    collection: '/tenants/warung-daeng/products/prod_bakso/priceHistory/h_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Oversized Document ID Poisoning Blocked',
    collection: `/tenants/warung-daeng/products/${'x'.repeat(200)}`,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Blanket List Scraping by Non-Member Blocked',
    collection: '/tenants/warung-daeng/products',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
] as const;
