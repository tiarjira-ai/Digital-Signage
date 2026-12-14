# WDS_DS_05 --- SECURITY, FIRESTORE RULES & RBAC

**Versi 1.0.0**

## 1. Tujuan

Menjaga confidentiality, integrity, availability, tenant isolation,
least privilege, dan auditability. Route guard frontend hanya UX; bukan
kontrol keamanan.

## 2. Identity dan membership

Firebase Auth mengautentikasi user. Membership tenant disimpan pada
sumber yang dikelola server. Backend memverifikasi token, membership
aktif, role, permission, dan resource ownership pada setiap operasi
sensitif. Custom claims dapat menjadi cache, tetapi perubahan role harus
memiliki mekanisme refresh/revocation.

## 3. RBAC matrix

  Permission               Owner   Admin   Marketing   Designer   Operator
  ---------------------- ------- ------- ----------- ---------- ----------
  dashboard.read               ✓       ✓           ✓          ✓          ✓
  products.read                ✓       ✓           ✓          ✓          ✓
  products.write               ✓       ✓          --         --         --
  products.price.write         ✓     ✓\*          --         --         --
  media.read                   ✓       ✓           ✓          ✓          ✓
  media.write                  ✓       ✓           ✓          ✓         --
  ai.generate                  ✓       ✓           ✓          ✓         --
  designs.write                ✓       ✓           ✓          ✓         --
  designs.approve              ✓       ✓          --         --         --
  renders.create               ✓       ✓           ✓          ✓         --
  playlists.write              ✓       ✓          --         --         --
  exports.create               ✓       ✓           ✓          ✓          ✓
  users.manage                 ✓     ✓\*          --         --         --
  settings.manage              ✓     ✓\*          --         --         --
  audit.read                   ✓     ✓\*          --         --         --

`*` Admin dapat dibatasi policy tenant. Operator tidak boleh mengubah
harga/desain. Owner tidak dapat dihapus oleh admin.

## 4. Authorization flow

Verify token → resolve membership → check active status → resolve
permission → validate resource tenant → validate branch scope → execute
→ write audit event. TenantId dari body bukan bukti akses.

## 5. Firestore Rules baseline (ilustratif)

``` javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }
    function member(tenantId) {
      return signedIn()
        && exists(/databases/$(database)/documents/tenants/$(tenantId)/memberships/$(request.auth.uid))
        && get(/databases/$(database)/documents/tenants/$(tenantId)/memberships/$(request.auth.uid)).data.status == 'active';
    }
    function role(tenantId) {
      return get(/databases/$(database)/documents/tenants/$(tenantId)/memberships/$(request.auth.uid)).data.role;
    }
    match /tenants/{tenantId} {
      allow read: if member(tenantId);
      allow write: if false;
      match /memberships/{userId} {
        allow read: if member(tenantId)
          && (request.auth.uid == userId || role(tenantId) in ['owner','admin']);
        allow write: if false;
      }
      match /products/{productId} {
        allow read: if member(tenantId);
        allow write: if false;
      }
      match /{document=**} {
        allow read, write: if false;
      }
    }
  }
}
```

Rules ini baseline ilustratif, bukan rules final. Tambahkan match
spesifik untuk setiap collection dan uji dengan Emulator Suite. Admin
SDK melewati Firestore Rules; backend wajib melakukan authorization
sendiri.

## 6. Storage security

Tenant-scoped path, membership/ownership check, MIME allowlist, size
limit, short-lived upload/download authorization, private source assets,
lifecycle policy, dan file validation. Path bukan security boundary.

## 7. Secrets

AI keys, service credentials, signing keys, webhook secrets hanya di
Secret Manager/backend environment. Jangan commit `.env`, service
account JSON, atau secret. Frontend Firebase config yang bersifat public
tetap harus dilindungi Rules dan backend.

## 8. Audit logs

Catat actorId, tenantId, action, resourceType/id, timestamp, requestId,
outcome, serta field perubahan minimum. Jangan log password, token,
secret, atau prompt sensitif secara berlebihan. Client tidak boleh
mengubah audit log.

## 9. Abuse control

Rate limit, quota per user/tenant, concurrency cap, batas
dimensi/durasi/ukuran file, spend alert, approval untuk job mahal, dan
timeout worker.

## 10. Threat model

  Ancaman                Kontrol
  ---------------------- ------------------------------------------------------
  Cross-tenant access    Membership checks + scoped query + tests
  Privilege escalation   Server-side role management
  Malicious upload       MIME/size validation, isolated processing
  Prompt abuse           Policy, validation, review
  Cost exhaustion        Quota, spend cap
  Leaked URL             Short expiry, scoped object
  Worker compromise      Non-root, resource limits, least privilege
  XSS                    Escape text, sanitize rich text, no arbitrary script

## 11. Release gate

Rules tests, API permission tests, tenant isolation tests, storage
tests, IDOR tests, dependency/secret scan, upload abuse tests, backup
restore test, dan review admin flow wajib lulus.
