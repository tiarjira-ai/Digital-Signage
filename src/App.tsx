import React, { useState } from 'react';
import { Monitor, ShieldCheck, Store } from 'lucide-react';
import { AppShell, type NavTab } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StudioProvider, useStudio } from './context/StudioContext';
import { AiStudioPage } from './pages/AiStudioPage';
import { DashboardPage } from './pages/DashboardPage';
import { DesignStudioPage } from './pages/DesignStudioPage';
import { ExportCenterPage } from './pages/ExportCenterPage';
import { MediaLibraryPage } from './pages/MediaLibraryPage';
import { PlaylistDisplayPage } from './pages/PlaylistDisplayPage';
import { ProductsPage } from './pages/ProductsPage';
import { SystemPage } from './pages/SystemPage';

const StudioGate: React.FC = () => {
  const {
    authReady,
    user,
    needsOnboarding,
    loadingData,
    loginWithGoogle,
    initializeWorkspace,
    logout,
  } = useStudio();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [targetDesignId, setTargetDesignId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('Warung Daeng');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FCF9F2] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-[#737B75]">
          Memeriksa sesi studio...
        </div>
      </div>
    );
  }

  // Unauthenticated Landing / Sign-In Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-[#FCF9F2] flex items-center justify-center p-6">
        <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E5DEC9] rounded-2xl overflow-hidden">
          <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-[#C9A45C]">
                Digital Signage Studio · UMKM Indonesia
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-[#143B2B] text-balance leading-tight">
                Warung Daeng Digital Signage Studio
              </h1>
              <p className="mt-4 text-sm text-[#737B75] leading-relaxed">
                Buat materi iklan profesional dengan harga menu resmi dari database, susun scene video 1366×768 untuk TV Sharp LC-24LE175I, dan ekspor paket siap putar ke Flashdisk USB.
              </p>

              <div className="mt-6 space-y-2.5 text-xs text-[#222822]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#23865A]" />
                  <span>Isolasi Multi-Tenant & Kontrol Akses RBAC</span>
                </div>
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#143B2B]" />
                  <span>Render MP4 H.264 25fps Tervalidasi ffprobe</span>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E5DEC9]">
              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-[#143B2B] text-[#FCF9F2] text-sm font-semibold hover:bg-[#1D4A36] transition-colors cursor-pointer"
              >
                Masuk dengan Akun Google
              </button>
            </div>
          </div>

          <div className="md:col-span-5 bg-[#143B2B] relative min-h-[260px]">
            <img
              src="/src/assets/images/bakso_bakar_hero_1797257789454.jpg"
              alt="Menu Bakso Bakar Warung Daeng"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#143B2B]/90 via-transparent to-transparent flex items-end p-6">
              <div className="text-[#FCF9F2]">
                <div className="text-xs text-[#C9A45C] font-semibold">Sharp LC-24LE175I Ready</div>
                <div className="font-display font-bold text-lg">1366×768 · USB Media Player</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // First-Run Workspace Setup Gate
  if (needsOnboarding) {
    return (
      <div className="min-h-screen bg-[#FCF9F2] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E5DEC9] rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#143B2B] text-[#C9A45C] flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-[#222822]">
                Siapkan Studio Warung Anda
              </h1>
              <p className="text-xs text-[#737B75]">{user.email}</p>
            </div>
          </div>

          <p className="text-sm text-[#737B75]">
            Sistem akan membuat ruang kerja terisolasi lengkap dengan katalog menu awal Warung Daeng, aset foto, template 1366×768, dan profil TV Sharp LC-24LE175I.
          </p>

          <div>
            <label className="block text-xs font-medium text-[#222822] mb-1">
              Nama Usaha / Warung
            </label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => void logout()}
              className="px-4 py-2 rounded-lg border border-[#E5DEC9] text-xs font-medium text-[#737B75]"
            >
              Ganti Akun
            </button>
            <button
              type="button"
              disabled={loadingData}
              onClick={() => void initializeWorkspace(businessName)}
              className="px-5 py-2.5 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50 cursor-pointer"
            >
              {loadingData ? 'Menyiapkan...' : 'Buat Studio & Mulai'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AppShell activeTab={activeTab} onChangeTab={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardPage onNavigate={setActiveTab} />}
      {activeTab === 'products' && <ProductsPage />}
      {activeTab === 'media' && <MediaLibraryPage />}
      {activeTab === 'ai' && (
        <AiStudioPage
          onNavigate={setActiveTab}
          onOpenDesign={(id) => {
            setTargetDesignId(id);
            setActiveTab('studio');
          }}
        />
      )}
      {activeTab === 'studio' && <DesignStudioPage initialDesignId={targetDesignId} />}
      {activeTab === 'playlists' && <PlaylistDisplayPage />}
      {activeTab === 'exports' && <ExportCenterPage />}
      {activeTab === 'system' && <SystemPage />}
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StudioProvider>
        <StudioGate />
      </StudioProvider>
    </ErrorBoundary>
  );
}
