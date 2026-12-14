import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Film,
  HardDriveDownload,
  Image as ImageIcon,
  LayoutDashboard,
  ListVideo,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { PWAInstallButton } from './PWAInstallButton';

export type NavTab =
  | 'dashboard'
  | 'products'
  | 'media'
  | 'ai'
  | 'studio'
  | 'playlists'
  | 'exports'
  | 'system';

interface AppShellProps {
  activeTab: NavTab;
  onChangeTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

const NAV_GROUPS: Array<{
  group: string;
  items: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    group: 'Ringkasan',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    group: 'Konten & Aset',
    items: [
      { id: 'products', label: 'Produk & Harga', icon: Package },
      { id: 'media', label: 'Media Library', icon: ImageIcon },
    ],
  },
  {
    group: 'Kreatif & Video',
    items: [
      { id: 'ai', label: 'AI Advertising', icon: Sparkles },
      { id: 'studio', label: 'Desain & Video', icon: Film },
    ],
  },
  {
    group: 'Siaran & USB',
    items: [
      { id: 'playlists', label: 'Playlist & TV', icon: ListVideo },
      { id: 'exports', label: 'Export Center', icon: HardDriveDownload },
    ],
  },
  {
    group: 'Sistem',
    items: [{ id: 'system', label: 'Tim & Pengaturan', icon: Settings }],
  },
];

const MOBILE_PRIMARY_TABS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { id: 'products', label: 'Produk', icon: Package },
  { id: 'studio', label: 'Studio', icon: Film },
  { id: 'exports', label: 'USB', icon: HardDriveDownload },
];

export const AppShell: React.FC<AppShellProps> = ({ activeTab, onChangeTab, children }) => {
  const {
    tenant,
    membership,
    user,
    syncStatus,
    pendingOps,
    syncNow,
    resolveSyncConflict,
    logout,
    toastMessage,
  } = useStudio();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [swUpdateAvailable, setSwUpdateAvailable] = useState(false);

  useEffect(() => {
    const handler = () => setSwUpdateAvailable(true);
    window.addEventListener('wds:sw-refresh-available', handler);
    return () => window.removeEventListener('wds:sw-refresh-available', handler);
  }, []);

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label || 'Studio';

  const conflictOps = pendingOps.filter((op) => op.status === 'conflict');

  const handleSelectTab = (tab: NavTab) => {
    onChangeTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#FCF9F2] text-[#222822]">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#143B2B] text-[#FCF9F2] border-r border-[#0E2B1F]">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <span className="font-display font-bold text-base tracking-tight text-[#FCF9F2] truncate">
            {tenant?.name || 'Warung Daeng'}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Navigasi utama">
          {NAV_GROUPS.map((group) => (
            <div key={group.group}>
              <p className="px-3 mb-2 text-xs font-medium text-[#F5EBD8]/60">{group.group}</p>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#1D4A36] text-[#C9A45C]'
                            : 'text-[#FCF9F2]/85 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="text-xs text-[#F5EBD8]/75 truncate">
            {membership?.displayName || user?.displayName || user?.email}
          </div>
          <div className="mt-0.5 text-xs text-[#C9A45C] capitalize">
            Peran: {membership?.role || 'operator'}
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-[#FCF9F2] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header Bar (64px) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E5DEC9] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-lg text-[#222822] hover:bg-[#F5EBD8]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#737B75] whitespace-nowrap">
                {tenant?.name || 'Studio'}
              </span>
              <span className="hidden sm:inline text-[#737B75]" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-bold text-[#222822] truncate">{activeLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Offline & Sync Status */}
            {syncStatus === 'offline' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C58A2B] whitespace-nowrap">
                <CloudOff className="w-3.5 h-3.5" />
                <span>Offline ({pendingOps.length} tertunda)</span>
              </span>
            )}
            {syncStatus === 'pending' && (
              <button
                type="button"
                onClick={() => void syncNow()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5EBD8] text-[#143B2B] text-xs font-semibold hover:bg-[#E8D9BC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sinkronkan ({pendingOps.length})</span>
              </button>
            )}
            {syncStatus === 'syncing' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#143B2B] whitespace-nowrap">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Menyinkronkan...</span>
              </span>
            )}
            {syncStatus === 'conflict' && (
              <button
                type="button"
                onClick={() => setConflictModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C7473A] text-white text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Konflik Versi ({conflictOps.length})</span>
              </button>
            )}
            {syncStatus === 'synced' && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-[#23865A] whitespace-nowrap">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Online · Tersinkron</span>
              </span>
            )}

            <PWAInstallButton />
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {swUpdateAvailable && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#143B2B] text-[#FCF9F2] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>Versi baru Warung Daeng Studio tersedia untuk pembaruan offline.</span>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 rounded-lg bg-[#C9A45C] text-[#143B2B] font-semibold cursor-pointer"
              >
                Muat Ulang Versi Baru
              </button>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] bg-[#143B2B] text-[#FCF9F2] flex flex-col h-full p-4">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <span className="font-display font-bold text-base">{tenant?.name || 'Warung Daeng'}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-lg text-[#FCF9F2]/80 hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.group}>
                  <p className="px-2 mb-1.5 text-xs text-[#F5EBD8]/60">{group.group}</p>
                  <ul className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectTab(item.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                              active ? 'bg-[#1D4A36] text-[#C9A45C]' : 'text-[#FCF9F2]/90'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{item.label}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
            <div className="pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-white/10 text-xs font-medium"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (Compact <= 64px height) */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white border-t border-[#E5DEC9] grid grid-cols-4"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? 'text-[#143B2B] font-semibold' : 'text-[#737B75]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Conflict Resolution Dialog */}
      {conflictModalOpen && conflictOps.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-[#E5DEC9] rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#222822]">Konflik Sinkronisasi Offline</h2>
              <button
                type="button"
                onClick={() => setConflictModalOpen(false)}
                className="p-1.5 rounded-lg text-[#737B75] hover:bg-[#F5EBD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-[#737B75]">
              Versi data di server lebih baru daripada draf lokal Anda. Pilih tindakan untuk menjaga
              keakuratan data:
            </p>
            <div className="mt-4 space-y-3 max-h-72 overflow-y-auto">
              {conflictOps.map((op) => (
                <div
                  key={op.id}
                  className="p-3 rounded-lg border border-[#E5DEC9] bg-[#FCF9F2]"
                >
                  <div className="font-semibold text-sm text-[#222822]">{op.title}</div>
                  <div className="mt-1 text-xs text-[#C7473A]">{op.errorMessage}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void resolveSyncConflict(op.id, 'reload_server')}
                      className="px-3 py-1.5 rounded-lg border border-[#E5DEC9] bg-white text-xs font-medium text-[#222822] hover:bg-[#F5EBD8]"
                    >
                      Muat Ulang Versi Server
                    </button>
                    {op.entityType === 'designDraft' && (
                      <button
                        type="button"
                        onClick={() => void resolveSyncConflict(op.id, 'duplicate_draft')}
                        className="px-3 py-1.5 rounded-lg bg-[#143B2B] text-white text-xs font-medium hover:bg-[#1D4A36]"
                      >
                        Simpan Sebagai Draf Baru
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm px-4 py-3 rounded-xl border text-sm font-medium shadow-md ${
            toastMessage.type === 'error'
              ? 'bg-[#C7473A] text-white border-[#a8382c]'
              : toastMessage.type === 'success'
              ? 'bg-[#143B2B] text-[#FCF9F2] border-[#0E2B1F]'
              : 'bg-white text-[#222822] border-[#E5DEC9]'
          }`}
        >
          {toastMessage.text}
        </div>
      )}
    </div>
  );
};
