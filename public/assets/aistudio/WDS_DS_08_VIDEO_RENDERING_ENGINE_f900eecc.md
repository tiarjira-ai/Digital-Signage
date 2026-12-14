# WDS_DS_08 --- VIDEO RENDERING ENGINE

**Versi 1.0.0 \| FFmpeg worker**

## 1. Tujuan

Mengubah design version dan scene menjadi MP4 yang konsisten dan dapat
diuji. Rendering berjalan di worker container, bukan browser atau
Cloudflare Pages.

## 2. Input contract

Render request mengacu pada immutable designId, designVersion,
profileId. Worker mengambil snapshot dan asset references melalui akses
service terbatas. Input: canvas, FPS, ordered scenes, duration,
transitions, elements, asset IDs, audio config, product snapshots.
Jangan menerima arbitrary filesystem paths, shell commands, atau remote
URLs bebas.

## 3. Profil Sharp awal

`SHARP_LC_24LE175I_1366x768` - 1366×768, 16:9. - MP4 container. -
H.264/libx264, yuv420p. - 25 fps. - AAC 44.1 kHz stereo opsional. -
Target bitrate awal 4--6 Mbps.

Ini preset pengujian, bukan jaminan kompatibilitas. Uji manual pada TV,
termasuk USB filesystem, ukuran file, audio, auto-next, repeat, dan
power-cycle. Sediakan fallback profile setelah pengujian.

## 4. Pipeline

``` mermaid
flowchart TD
 A[Render request] --> B[Validate tenant and version]
 B --> C[Immutable snapshot]
 C --> D[Queue job]
 D --> E[Worker claims job]
 E --> F[Resolve authorized assets]
 F --> G[Compose scenes and transitions]
 G --> H[Encode with FFmpeg]
 H --> I[Probe and validate]
 I --> J{Valid?}
 J -->|Yes| K[Store output]
 J -->|No| L[Mark failed]
 K --> M[Mark completed]
```

## 5. Scene model

Element awal: text, image, shape, optional video/audio. Tiap element
memiliki stable id, type, x/y, width/height, rotation, opacity, zIndex,
content tervalidasi. Tentukan satu konvensi koordinat (pixel atau
normalized) dan schemaVersion. Text menggunakan font asset yang
disetujui, bounded size, weight, alignment, color, outline/shadow.

## 6. Animation

Awal: fade, slide, scale/zoom, pan, reveal. Transition: cut, crossfade,
fade-through-color. Durasi dibatasi. Unsupported animation harus ditolak
atau fallback aman.

## 7. FFmpeg security

Gunakan argument arrays, bukan shell concatenation. Jangan menerima
FFmpeg filter string dari user. Asset di-resolve melalui ID yang
terotorisasi. Worker non-root, isolated temp dir, CPU/memory/disk/time
limits, cleanup, FFmpeg patched, batas input dimensions/duration/frame
count/asset count.

## 8. Job lifecycle

queued → processing → validating → completed. Retry untuk error
transient dengan batas dan exponential backoff. Permanent input errors
tidak di-retry. Cancellation best effort dan didokumentasikan.

## 9. Output validation

ffprobe memeriksa container, codecs, width/height, pixel format, FPS,
duration, audio stream, sample rate, channels, file size, decode
integrity. Buat thumbnail/contact sheet dan checksum.

## 10. Playlist export

``` text
WARUNG_DAENG_USB/
  01_BRANDING.mp4
  02_BAKSO_BAKAR.mp4
  03_JAJANAN.mp4
  04_POP_ICE.mp4
  playlist.json
  README.txt
  checksums.sha256
```

Jangan menganggap TV membaca playlist.json. Uji auto-next/repeat.
Sediakan satu video gabungan sebagai fallback jika TV tidak konsisten
memutar banyak file.

## 11. Audio

Gunakan audio dengan hak yang jelas. Normalisasi level, hindari
clipping, sediakan mute dan export tanpa audio.

## 12. Compatibility test

Uji filesystem USB, batas ukuran file, H.264 profile/level, AAC,
resolusi, FPS, single/multiple file, combined playlist, repeat, dan
power-cycle. Catat setting yang benar-benar berhasil.
