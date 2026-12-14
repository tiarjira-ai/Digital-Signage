import React, { useState } from 'react';
import { ShieldCheck, Store, Users } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { hasPermission, ROLE_PERMISSIONS, type Role } from '../types/wds';

export const SystemPage: React.FC = () => {
  const {
    tenant,
    role,
    memberships,
    auditLogs,
    updateTenantBrand,
    inviteOrUpdateMember,
  } = useStudio();

  const canManageSettings = hasPermission(role, 'settings.manage');
  const canManageUsers = hasPermission(role, 'users.manage');
  const canReadAudit = hasPermission(role, 'audit.read');

  const [brandName, setBrandName] = useState(tenant?.name || 'Warung Daeng');
  const [tagline, setTagline] = useState(tenant?.tagline || '');
  const [primaryColor, setPrimaryColor] = useState(tenant?.primaryColor || '#143B2B');
  const [accentColor, setAccentColor] = useState(tenant?.accentColor || '#C9A45C');
  const [timezone, setTimezone] = useState(tenant?.timezone || 'Asia/Makassar');
  const [savingBrand, setSavingBrand] = useState(false);

  React.useEffect(() => {
    if (tenant) {
      setBrandName(tenant.name || 'Warung Daeng');
      setTagline(tenant.tagline || '');
      setPrimaryColor(tenant.primaryColor || '#143B2B');
      setAccentColor(tenant.accentColor || '#C9A45C');
      setTimezone(tenant.timezone || 'Asia/Makassar');
    }
  }, [tenant]);

  const [inviteUid, setInviteUid] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('operator');

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    try {
      await updateTenantBrand({
        name: brandName,
        tagline,
        primaryColor,
        accentColor,
        timezone,
      });
    } finally {
      setSavingBrand(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUid.trim()) return;
    await inviteOrUpdateMember({
      targetUid: inviteUid,
      displayName: inviteName || inviteEmail,
      email: inviteEmail,
      role: inviteRole,
      status: 'active',
      isNew: true,
    });
    setInviteUid('');
    setInviteName('');
    setInviteEmail('');
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-xl font-bold text-[#222822]">
          Pengaturan Brand, Tim & Audit Log
        </h2>
        <p className="text-sm text-[#737B75]">
          Isolasi multi-tenant, kontrol akses berbasis peran (RBAC), dan catatan audit tidak dapat diubah.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Brand Settings */}
        <section className="lg:col-span-5 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E5DEC9]">
            <Store className="w-5 h-5 text-[#143B2B]" />
            <h3 className="font-display font-bold text-base text-[#222822]">
              Identitas Brand & Tenant
            </h3>
          </div>

          <form onSubmit={(e) => void handleSaveBrand(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#222822] mb-1">
                Nama Usaha / Tenant
              </label>
              <input
                type="text"
                disabled={!canManageSettings}
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#222822] mb-1">
                Tagline Warung
              </label>
              <input
                type="text"
                disabled={!canManageSettings}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Warna Utama
                </label>
                <input
                  type="color"
                  disabled={!canManageSettings}
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-full h-9 rounded border border-[#E5DEC9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Warna Aksen
                </label>
                <input
                  type="color"
                  disabled={!canManageSettings}
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="w-full h-9 rounded border border-[#E5DEC9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#222822] mb-1">
                Zona Waktu & Mata Uang
              </label>
              <select
                disabled={!canManageSettings}
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm"
              >
                <option value="Asia/Makassar">WITA (Asia/Makassar) · IDR</option>
                <option value="Asia/Jakarta">WIB (Asia/Jakarta) · IDR</option>
                <option value="Asia/Jayapura">WIT (Asia/Jayapura) · IDR</option>
              </select>
            </div>

            {canManageSettings && (
              <button
                type="submit"
                disabled={savingBrand}
                className="px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36]"
              >
                {savingBrand ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            )}
          </form>
        </section>

        {/* Team & RBAC */}
        <section className="lg:col-span-7 bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E5DEC9]">
            <Users className="w-5 h-5 text-[#143B2B]" />
            <h3 className="font-display font-bold text-base text-[#222822]">
              Anggota Tim & Kontrol Akses (RBAC)
            </h3>
          </div>

          {!canManageUsers ? (
            <p className="text-sm text-[#737B75]">
              Peran Anda saat ini: <strong className="capitalize text-[#222822]">{role}</strong>. Manajemen pengguna hanya tersedia untuk Owner atau Admin.
            </p>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleAddMember(e)}
                className="grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  required
                  value={inviteUid}
                  onChange={(e) => setInviteUid(e.target.value)}
                  placeholder="Firebase UID..."
                  className="px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs font-mono"
                />
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Nama Lengkap"
                  className="px-2.5 py-2 rounded-lg border border-[#E5DEC9] text-xs"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Role)}
                  className="px-2.5 py-2 rounded-lg border border-[#E5DEC9] bg-white text-xs"
                >
                  <option value="admin">Admin</option>
                  <option value="marketing">Marketing</option>
                  <option value="designer">Designer</option>
                  <option value="operator">Operator</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-[#143B2B] text-white text-xs font-semibold"
                >
                  Tambah Akses
                </button>
              </form>

              <div className="divide-y divide-[#E5DEC9]">
                {memberships.map((m) => (
                  <div
                    key={m.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-[#222822]">
                        {m.displayName || m.email || m.userId}
                      </div>
                      <div className="text-xs font-mono text-[#737B75]">
                        {m.email || m.userId} · {m.status}
                      </div>
                    </div>
                    {m.role === 'owner' ? (
                      <span className="text-xs font-bold text-[#143B2B] uppercase">Owner</span>
                    ) : (
                      <select
                        value={m.role}
                        onChange={(e) =>
                          void inviteOrUpdateMember({
                            targetUid: m.userId,
                            displayName: m.displayName || '',
                            email: m.email || '',
                            role: e.target.value as Role,
                            status: m.status,
                            isNew: false,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E5DEC9] bg-white text-xs"
                      >
                        <option value="admin">Admin</option>
                        <option value="marketing">Marketing</option>
                        <option value="designer">Designer</option>
                        <option value="operator">Operator</option>
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* RBAC Policy Summary Table */}
          <div className="pt-3 border-t border-[#E5DEC9]">
            <div className="text-xs font-bold text-[#222822] mb-2">Matriks Izin RBAC Aktif</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DEC9] text-[#737B75]">
                    <th className="py-1.5 pr-3">Peran</th>
                    <th className="py-1.5">Izin Terotorisasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DEC9]">
                  {(Object.keys(ROLE_PERMISSIONS) as Role[]).map((r) => (
                    <tr key={r}>
                      <td className="py-2 pr-3 font-semibold capitalize text-[#143B2B]">{r}</td>
                      <td className="py-2 text-[#737B75] font-mono">
                        {ROLE_PERMISSIONS[r].length} izin ({ROLE_PERMISSIONS[r].slice(0, 4).join(', ')}
                        {ROLE_PERMISSIONS[r].length > 4 ? '...' : ''})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* Immutable Audit Logs */}
      {canReadAudit && (
        <section className="bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-[#E5DEC9]">
            <ShieldCheck className="w-5 h-5 text-[#143B2B]" />
            <h3 className="font-display font-bold text-base text-[#222822]">
              Activity & Audit Logs (Tidak Dapat Diubah)
            </h3>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-sm text-[#737B75]">Belum ada entri audit tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DEC9] text-[#737B75]">
                    <th className="py-2 pr-4">Aktor</th>
                    <th className="py-2 pr-4">Aksi</th>
                    <th className="py-2 pr-4">Ringkasan</th>
                    <th className="py-2">Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DEC9]">
                  {auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4 font-mono text-[#737B75]">
                        {log.actorEmail || log.actorId}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-[#143B2B]">
                        {log.action}
                      </td>
                      <td className="py-2.5 pr-4 text-[#222822]">{log.summary}</td>
                      <td className="py-2.5 uppercase font-mono text-[#23865A]">
                        {log.outcome}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
