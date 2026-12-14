# WDS_DS_06 --- UI/UX DESIGN SYSTEM

**Versi 1.0.0**

## 1. Arah visual

Premium, hangat, modern, mudah dipakai UMKM. Warna utama Forest Green,
Warm Cream, Elegant Gold. Hindari dekorasi berlebihan yang mengurangi
keterbacaan.

## 2. Design tokens

  Token          Hex       Pemakaian
  -------------- --------- -----------------
  forest-900     #143B2B   Sidebar/primary
  forest-800     #1D4A36   Hover/secondary
  cream-100      #F5EBD8   Surface
  cream-50       #FCF9F2   Canvas
  gold-500       #C9A45C   Accent
  charcoal-900   #222822   Main text
  gray-500       #737B75   Secondary text
  success        #23865A   Success
  warning        #C58A2B   Warning
  danger         #C7473A   Error

Typography: Plus Jakarta Sans untuk heading; Inter untuk
body/form/table; harga memakai tabular numerals.

## 3. Layout

Desktop: sidebar 240--264px, header 64--72px, main content fleksibel,
editor workspace luas. Mobile: app bar, bottom navigation untuk tujuan
utama, drawer untuk menu tambahan, form satu kolom, tombol mudah
dijangkau, editor simplified. Dukung portrait dan landscape tanpa fixed
height yang memotong konten.

Breakpoints awal: mobile \<640px; tablet 640--1023px; desktop ≥1024px.
Validasi melalui perangkat nyata.

## 4. Information architecture

-   Overview: Dashboard.
-   Content: Products, Categories, Media Library, Templates.
-   Creative: AI Studio, Design Studio, Video Studio, My Designs.
-   Advertising: Playlists, Displays, Schedule.
-   Distribution: Export Center, Export History.
-   System: Users & Roles, Brand Settings, General Settings, Activity
    Logs.

## 5. Page specifications

**Dashboard:** KPI produk aktif, draft desain, render jobs, playlist
aktif, recent exports, quick actions. Jangan menampilkan audience
metrics karena USB tidak memberi telemetri.

**Product List:** search, category/status filter, sort, pagination,
thumbnail, nama, harga, promo, status, actions. Mobile memakai card
list.

**Product Form:** nama, kategori, harga integer IDR, promo price, unit,
description, images, featured, status, validasi harga promo.

**Media Library:** grid/list, thumbnail, media type, dimensions, size,
duration, tags, upload progress, filter, preview, archive.

**AI Studio:** pilih produk/aset → tujuan → gaya → output → estimasi
penggunaan/biaya → generate. Hasil draft, bukan auto-publish.

**Design Editor:** canvas tengah, panel asset/layer, inspector
properties, toolbar, scene strip, undo/redo, autosave state. Sediakan
numeric position/size fields dan keyboard access.

**Video Studio:** preview, timeline scene, duration, transition, audio,
render profile. Mobile menggunakan scene list dan property sheet.

**Playlist:** urutan item, durasi, schedule, repeat, assigned display.
Drag reorder harus punya alternatif tombol naik/turun.

**Export Center:** target display/profile, konten, kualitas, audio,
estimasi ukuran, render status, preview, download, USB checklist.

## 6. Component library

Button, IconButton, Input, Select, Textarea, Checkbox, Switch, Tabs,
Dialog, Drawer, BottomSheet, Toast, Tooltip, Badge, Card, Table,
Pagination, EmptyState, Skeleton, ErrorState, UploadDropzone, MediaCard,
ProductCard, PriceInput, ColorPicker, Canvas, LayerRow, TimelineTrack,
SceneCard, RenderProgress, ExportChecklist.

Setiap komponen punya default, hover, focus, disabled, loading, error,
dan mobile state.

## 7. Interaction rules

Konfirmasi archive/delete dan job mahal; autosave status
Saving/Saved/Offline/Failed; error dekat field; unsaved warning; job
panjang dapat dipantau; destructive action tidak hanya dibedakan warna;
harga memakai format IDR konsisten.

## 8. Accessibility

Target WCAG 2.2 AA sejauh praktis: contrast, visible focus, semantic
HTML, labels, keyboard navigation, reduced motion, alt text,
captions/transcripts bila relevan. Informasi tidak boleh disampaikan
hanya dengan warna.

## 9. UI acceptance checklist

Tidak ada overflow halaman umum; editor punya fallback mobile;
loading/empty/error/offline/permission states tersedia; semua tombol
berfungsi; modal keyboard accessible; gambar punya alt text; preview
export sesuai target.
