import React, { useMemo, useState } from 'react';
import {
  Archive,
  Edit3,
  History,
  Package,
  Plus,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { formatRupiah } from '../lib/seedData';
import { hasPermission, type PriceHistory, type Product } from '../types/wds';

export const ProductsPage: React.FC = () => {
  const {
    role,
    categories,
    products,
    mediaAssets,
    saveCategory,
    archiveCategory,
    saveProduct,
    loadPriceHistory,
  } = useStudio();

  const canWrite = hasPermission(role, 'products.write');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'archived' | 'all'>('active');

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [historyModal, setHistoryModal] = useState<{ product: Product; items: PriceHistory[] } | null>(null);

  // Product Form State
  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formPrice, setFormPrice] = useState('');
  const [formPromoPrice, setFormPromoPrice] = useState('');
  const [formUnit, setFormUnit] = useState('porsi');
  const [formSku, setFormSku] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImageAssetId, setFormImageAssetId] = useState('');
  const [formFeatured, setFormFeatured] = useState(false);
  const [formStatus, setFormStatus] = useState<'active' | 'inactive' | 'archived'>('active');
  const [formPriceReason, setFormPriceReason] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Category Form State
  const [newCatName, setNewCatName] = useState('');
  const [newCatOrder, setNewCatOrder] = useState('1');

  const activeCategories = useMemo(
    () => categories.filter((c) => c.status === 'active'),
    [categories]
  );

  const imageAssets = useMemo(
    () => mediaAssets.filter((m) => m.mediaType === 'image' && m.status === 'active'),
    [mediaAssets]
  );

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, statusFilter, categoryFilter, search]);

  const openNewProduct = () => {
    setEditingProduct(null);
    setFormName('');
    setFormCategoryId(activeCategories[0]?.id || '');
    setFormPrice('5000');
    setFormPromoPrice('');
    setFormUnit('porsi');
    setFormSku('');
    setFormDescription('');
    setFormImageAssetId(imageAssets[0]?.id || '');
    setFormFeatured(false);
    setFormStatus('active');
    setFormPriceReason('');
    setFormError('');
    setProductModalOpen(true);
  };

  const openEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setFormName(prod.name);
    setFormCategoryId(prod.categoryId);
    setFormPrice(String(prod.price));
    setFormPromoPrice(prod.promoPrice != null ? String(prod.promoPrice) : '');
    setFormUnit(prod.unit);
    setFormSku(prod.sku || '');
    setFormDescription(prod.description || '');
    setFormImageAssetId(prod.imageAssetIds[0] || '');
    setFormFeatured(prod.featured);
    setFormStatus(prod.status);
    setFormPriceReason('');
    setFormError('');
    setProductModalOpen(true);
  };

  const handleSubmitProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const priceNum = Number(formPrice);
    const promoNum = formPromoPrice.trim() ? Number(formPromoPrice) : null;

    if (!formName.trim()) {
      setFormError('Nama produk wajib diisi.');
      return;
    }
    if (!formCategoryId) {
      setFormError('Pilih kategori produk terlebih dahulu.');
      return;
    }
    if (!Number.isInteger(priceNum) || priceNum < 0) {
      setFormError('Harga harus berupa bilangan bulat IDR >= 0.');
      return;
    }
    if (promoNum !== null && (!Number.isInteger(promoNum) || promoNum < 0 || promoNum >= priceNum)) {
      setFormError('Harga promo harus bilangan bulat IDR dan lebih kecil dari harga normal.');
      return;
    }

    setSaving(true);
    try {
      await saveProduct({
        id: editingProduct?.id,
        categoryId: formCategoryId,
        name: formName,
        description: formDescription,
        sku: formSku,
        price: priceNum,
        promoPrice: promoNum,
        unit: formUnit || 'porsi',
        imageAssetIds: formImageAssetId ? [formImageAssetId] : [],
        featured: formFeatured,
        status: formStatus,
        priceReason: formPriceReason,
      });
      setProductModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenHistory = async (prod: Product) => {
    const items = await loadPriceHistory(prod.id);
    setHistoryModal({ product: prod, items });
  };

  const getCategoryName = (catId: string) =>
    categories.find((c) => c.id === catId)?.name || 'Tanpa Kategori';

  const getAssetUrl = (assetIds: string[]) =>
    mediaAssets.find((m) => m.id === assetIds[0])?.storagePath;

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[#222822]">Katalog Produk & Harga</h2>
          <p className="text-sm text-[#737B75]">
            Setiap perubahan harga tercatat otomatis ke riwayat harga (PriceHistory).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm font-medium text-[#222822] hover:bg-[#F5EBD8] cursor-pointer whitespace-nowrap"
              >
                <Tag className="w-4 h-4 text-[#143B2B]" />
                <span>Kelola Kategori</span>
              </button>
              <button
                type="button"
                onClick={openNewProduct}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#737B75] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama menu, SKU, atau deskripsi..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E5DEC9] bg-[#FCF9F2] text-sm focus:outline-none focus:ring-2 focus:ring-[#143B2B]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter kategori"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E5DEC9] bg-white text-sm text-[#222822]"
          >
            <option value="all">Semua Kategori</option>
            {activeCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#FCF9F2] border border-[#E5DEC9] rounded-lg">
            {(['active', 'inactive', 'archived', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#143B2B] text-white'
                    : 'text-[#737B75] hover:text-[#222822]'
                }`}
              >
                {st === 'active'
                  ? 'Aktif'
                  : st === 'inactive'
                  ? 'Nonaktif'
                  : st === 'archived'
                  ? 'Arsip'
                  : 'Semua'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product List (Empty / Desktop Table / Mobile Cards) */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white border border-[#E5DEC9] rounded-xl p-12 text-center">
          <Package className="w-10 h-10 text-[#737B75] mx-auto" />
          <h3 className="mt-3 font-display font-bold text-base text-[#222822]">
            Tidak Ada Produk Ditemukan
          </h3>
          <p className="mt-1 text-sm text-[#737B75]">
            Ubah filter pencarian atau tambahkan menu Warung Daeng baru.
          </p>
          {canWrite && (
            <button
              type="button"
              onClick={openNewProduct}
              className="mt-4 px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold"
            >
              Tambah Produk
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white border border-[#E5DEC9] rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FCF9F2] border-b border-[#E5DEC9] text-xs text-[#737B75]">
                <tr>
                  <th className="py-3 px-4 font-medium">Produk</th>
                  <th className="py-3 px-4 font-medium">Kategori</th>
                  <th className="py-3 px-4 font-medium text-right">Harga Normal</th>
                  <th className="py-3 px-4 font-medium text-right">Harga Promo</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DEC9]">
                {filteredProducts.map((prod) => {
                  const thumb = getAssetUrl(prod.imageAssetIds);
                  return (
                    <tr key={prod.id} className="hover:bg-[#FCF9F2]/60">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-lg object-cover border border-[#E5DEC9] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-[#F5EBD8] flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-[#143B2B]" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-[#222822]">{prod.name}</div>
                            <div className="text-xs text-[#737B75]">
                              {prod.sku ? `${prod.sku} · ` : ''}
                              per {prod.unit}
                              {prod.featured ? ' · Unggulan' : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#737B75]">{getCategoryName(prod.categoryId)}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#222822]">
                        {formatRupiah(prod.price)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#23865A]">
                        {prod.promoPrice != null ? formatRupiah(prod.promoPrice) : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#222822] capitalize">
                        {prod.status} · v{prod.version}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleOpenHistory(prod)}
                            title="Riwayat Harga"
                            className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#222822] hover:bg-[#F5EBD8] cursor-pointer"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => openEditProduct(prod)}
                              title="Ubah Produk"
                              className="p-1.5 rounded-lg border border-[#E5DEC9] text-[#143B2B] hover:bg-[#F5EBD8] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filteredProducts.map((prod) => {
              const thumb = getAssetUrl(prod.imageAssetIds);
              return (
                <div
                  key={prod.id}
                  className="bg-white border border-[#E5DEC9] rounded-xl p-4 flex gap-3"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={prod.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-[#E5DEC9] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-[#F5EBD8] flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5 text-[#143B2B]" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-sm text-[#222822] truncate">{prod.name}</div>
                    <div className="text-xs text-[#737B75]">
                      {getCategoryName(prod.categoryId)} · {prod.status}
                    </div>
                    <div className="mt-1.5 font-mono text-sm font-bold text-[#143B2B] tabular-nums">
                      {prod.promoPrice != null ? (
                        <>
                          <span>{formatRupiah(prod.promoPrice)}</span>
                          <span className="ml-2 text-xs text-[#737B75] line-through">
                            {formatRupiah(prod.price)}
                          </span>
                        </>
                      ) : (
                        formatRupiah(prod.price)
                      )}{' '}
                      <span className="font-sans text-xs font-normal text-[#737B75]">
                        / {prod.unit}
                      </span>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpenHistory(prod)}
                        className="px-2.5 py-1 rounded-md border border-[#E5DEC9] text-xs font-medium"
                      >
                        Riwayat
                      </button>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() => openEditProduct(prod)}
                          className="px-2.5 py-1 rounded-md bg-[#143B2B] text-white text-xs font-medium"
                        >
                          Ubah
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Product Create/Edit Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white border border-[#E5DEC9] rounded-xl max-w-xl w-full p-6 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
              <h3 className="font-display font-bold text-lg text-[#222822]">
                {editingProduct ? 'Ubah Produk' : 'Tambah Produk Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1.5 rounded-lg text-[#737B75] hover:bg-[#F5EBD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitProduct(e)} className="mt-4 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-[#C7473A]/10 border border-[#C7473A] text-xs font-medium text-[#C7473A]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Nama Produk
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Bakso Bakar"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Kategori
                  </label>
                  <select
                    required
                    value={formCategoryId}
                    onChange={(e) => setFormCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm bg-white"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Harga Normal (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    required
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Harga Promo (Opsional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={formPromoPrice}
                    onChange={(e) => setFormPromoPrice(e.target.value)}
                    placeholder="Kosongkan jika normal"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Satuan
                  </label>
                  <input
                    type="text"
                    required
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    placeholder="tusuk / porsi / cup"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Foto Produk (Media Library)
                  </label>
                  <select
                    value={formImageAssetId}
                    onChange={(e) => setFormImageAssetId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm bg-white"
                  >
                    <option value="">Tanpa Foto</option>
                    {imageAssets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fileName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Status & SKU
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={formStatus}
                      onChange={(e) =>
                        setFormStatus(e.target.value as 'active' | 'inactive' | 'archived')
                      }
                      className="px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm bg-white"
                    >
                      <option value="active">Aktif</option>
                      <option value="inactive">Nonaktif</option>
                      <option value="archived">Arsip</option>
                    </select>
                    <input
                      type="text"
                      value={formSku}
                      onChange={(e) => setFormSku(e.target.value)}
                      placeholder="SKU"
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#222822] mb-1">
                  Deskripsi Resmi
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                />
              </div>

              {editingProduct && (
                <div>
                  <label className="block text-xs font-medium text-[#222822] mb-1">
                    Alasan Perubahan Harga (jika harga berubah)
                  </label>
                  <input
                    type="text"
                    value={formPriceReason}
                    onChange={(e) => setFormPriceReason(e.target.value)}
                    placeholder="Contoh: Promo akhir pekan"
                    className="w-full px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-[#222822] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formFeatured}
                  onChange={(e) => setFormFeatured(e.target.checked)}
                  className="rounded border-[#E5DEC9]"
                />
                <span>Tandai sebagai Menu Unggulan Warung</span>
              </label>

              <div className="pt-3 border-t border-[#E5DEC9] flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E5DEC9] text-sm font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold hover:bg-[#1D4A36] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Manager Modal */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-[#E5DEC9] rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
              <h3 className="font-display font-bold text-lg text-[#222822]">Kelola Kategori</h3>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="p-1.5 rounded-lg text-[#737B75] hover:bg-[#F5EBD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCatName.trim()) return;
                void saveCategory(newCatName, Number(newCatOrder) || 1);
                setNewCatName('');
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori baru..."
                className="flex-1 px-3 py-2 rounded-lg border border-[#E5DEC9] text-sm"
              />
              <input
                type="number"
                min={1}
                value={newCatOrder}
                onChange={(e) => setNewCatOrder(e.target.value)}
                className="w-16 px-2 py-2 rounded-lg border border-[#E5DEC9] text-sm font-mono"
                title="Urutan"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[#143B2B] text-white text-sm font-semibold"
              >
                Tambah
              </button>
            </form>

            <div className="mt-4 divide-y divide-[#E5DEC9] max-h-64 overflow-y-auto">
              {activeCategories.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span>
                    <span className="font-mono text-xs text-[#737B75] mr-2">#{c.sortOrder}</span>
                    {c.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => void archiveCategory(c.id)}
                    className="p-1 text-[#737B75] hover:text-[#C7473A]"
                    title="Arsipkan kategori"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PriceHistory Modal */}
      {historyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-[#E5DEC9] rounded-xl max-w-lg w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
              <div>
                <h3 className="font-display font-bold text-base text-[#222822]">
                  Riwayat Harga · {historyModal.product.name}
                </h3>
                <p className="text-xs text-[#737B75]">Catatan audit harga tidak dapat diubah</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModal(null)}
                className="p-1.5 rounded-lg text-[#737B75] hover:bg-[#F5EBD8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {historyModal.items.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#737B75]">
                Belum ada perubahan harga tercatat setelah pembuatan awal.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#E5DEC9] max-h-80 overflow-y-auto">
                {historyModal.items.map((h) => (
                  <div key={h.id} className="py-3 text-sm">
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="text-[#737B75]">{formatRupiah(h.oldPrice)}</span>
                      <span className="text-[#143B2B] font-bold">→ {formatRupiah(h.newPrice)}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#737B75]">
                      {h.reason || 'Pembaruan harga'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
