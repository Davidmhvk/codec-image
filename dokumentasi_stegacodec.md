# STEGACODEC — Dokumentasi Lengkap Aplikasi

> Sistem Codec Media dengan Kompresi/Dekompresi & Steganografi  
> Capstone Project · Sistem Multimedia · 2024/2025

---

## 📋 Daftar Isi

1. [Gambaran Umum](#gambaran-umum)
2. [Teknologi yang Digunakan](#teknologi-yang-digunakan)
3. [Arsitektur Aplikasi](#arsitektur-aplikasi)
4. [Algoritma yang Diimplementasikan](#algoritma-yang-diimplementasikan)
   - [RLE (Run-Length Encoding)](#1-run-length-encoding-rle)
   - [Huffman Coding](#2-huffman-coding)
   - [DCT (Discrete Cosine Transform)](#3-discrete-cosine-transform-dct)
   - [μ-law Companding](#4-μ-law-companding)
   - [Delta Encoding](#5-delta-encoding)
   - [LSB Steganografi](#6-lsb-least-significant-bit-steganografi)
5. [Panduan Penggunaan](#panduan-penggunaan)
   - [Image Codec](#image-codec)
   - [Audio Codec](#audio-codec)
   - [Video Codec](#video-codec)
6. [Cara Menjalankan](#cara-menjalankan)

---

## Gambaran Umum

**STEGACODEC** adalah aplikasi web interaktif yang mengimplementasikan dua konsep utama dalam Sistem Multimedia:

| Konsep | Definisi |
|--------|----------|
| **Kompresi/Dekompresi (Codec)** | Proses mereduksi ukuran data media agar lebih efisien disimpan atau dikirim, lalu mengembalikannya ke bentuk semula |
| **Steganografi** | Seni menyembunyikan informasi rahasia di dalam media (gambar, audio, video) sehingga tidak terdeteksi secara visual/audial |

Aplikasi ini berjalan **100% di sisi klien (browser)** — tidak ada data yang diunggah ke server manapun. Semua pemrosesan dilakukan secara lokal menggunakan JavaScript.

---

## Teknologi yang Digunakan

### Frontend Stack

| Teknologi | Versi | Fungsi |
|-----------|-------|--------|
| **HTML5** | Standard | Struktur halaman, Canvas API, Video/Audio elements |
| **CSS3** | Standard | Desain, animasi, glassmorphism, responsive layout |
| **JavaScript (ES2020+)** | ES Modules | Logika algoritma, manipulasi DOM, event handling |
| **Google Fonts** | CDN | Tipografi: Inter + JetBrains Mono |

### Web API yang Digunakan

```
┌─────────────────────────────────────────────────────────────┐
│                    Web Browser APIs                          │
├──────────────────┬────────────────────────────────────────┤
│  Canvas 2D API   │  Rendering gambar, visualisasi waveform, │
│                  │  Huffman tree, histogram, frame video    │
├──────────────────┼────────────────────────────────────────┤
│  File API        │  Membaca file yang diupload pengguna    │
│  FileReader      │  (readAsDataURL, readAsArrayBuffer)     │
├──────────────────┼────────────────────────────────────────┤
│  Blob / URL API  │  Membuat link download hasil kompresi   │
│                  │  dan steganografi                        │
├──────────────────┼────────────────────────────────────────┤
│  HTMLVideoElement│  Ekstraksi frame video via seeked event │
│                  │  untuk analisis kompresi video          │
├──────────────────┼────────────────────────────────────────┤
│  DataView        │  Parse binary file WAV (header + data)  │
│  ArrayBuffer     │  Build file WAV hasil kompresi/steg     │
└──────────────────┴────────────────────────────────────────┘
```

### Struktur File

```
Frontend/
│
├── index.html              ← Halaman utama (HTML + layout UI)
│
├── css/
│   └── style.css           ← Design system lengkap
│       ├── CSS Variables    (warna, radius, shadow, transisi)
│       ├── Background FX   (orbs animasi, grid pattern)
│       ├── Layout System   (navbar, hero, workspace, cards)
│       ├── Components      (buttons, tabs, dropzone, stats)
│       └── Animations      (fade-in, shimmer, pulse, spin)
│
└── js/
    ├── main.js             ← App controller
    │   ├── State management
    │   ├── Tab navigation
    │   ├── Drop zone handler
    │   └── Toast notification system
    │
    ├── image-codec.js      ← Algoritma untuk gambar
    │   ├── RLE encode/decode
    │   ├── Huffman encode + tree builder
    │   ├── Huffman tree visualizer (Canvas)
    │   └── LSB image steganography
    │
    ├── audio-codec.js      ← Algoritma untuk audio
    │   ├── WAV parser (binary DataView)
    │   ├── WAV builder
    │   ├── μ-law companding
    │   ├── Delta encoding/decoding
    │   ├── Waveform visualizer (Canvas)
    │   ├── Frequency spectrum (DFT)
    │   └── LSB audio steganography
    │
    └── video-codec.js      ← Algoritma untuk video
        ├── Frame extractor (HTMLVideoElement)
        ├── DCT 8×8 block compression
        ├── Motion compensation (frame diff)
        ├── Motion vector visualizer
        ├── Macroblock heatmap
        ├── RGB histogram
        └── LSB frame steganography
```

---

## Arsitektur Aplikasi

```
┌─────────────────────────────────────────────────────────────┐
│                      index.html (UI)                         │
│                                                              │
│   ┌──────────┐   ┌──────────┐   ┌──────────────────────┐   │
│   │Image Tab │   │Audio Tab │   │    Video Tab          │   │
│   └──────────┘   └──────────┘   └──────────────────────┘   │
└──────────────────────────┬──────────────────────────────────┘
                           │ import (ES Modules)
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
   ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
   │image-codec.js│ │audio-codec.js│ │video-codec.js│
   │              │ │              │ │              │
   │ RLE          │ │ WAV Parser   │ │ Frame Extract│
   │ Huffman      │ │ μ-law        │ │ DCT 8×8      │
   │ DCT (image)  │ │ Delta Enc    │ │ Motion Comp  │
   │ LSB Image    │ │ LSB Audio    │ │ LSB Video    │
   └──────────────┘ └──────────────┘ └──────────────┘
           │               │               │
           └───────────────┼───────────────┘
                           ▼
                    ┌──────────────┐
                    │  main.js     │
                    │  (Controller)│
                    └──────────────┘
```

---

## Algoritma yang Diimplementasikan

---

### 1. Run-Length Encoding (RLE)

**Kategori:** Kompresi Lossless · **Media:** Gambar

#### Konsep
RLE adalah algoritma kompresi yang menggantikan urutan data berulang dengan pasangan `(jumlah, nilai)`. Semakin banyak piksel berulang dalam gambar, semakin tinggi rasio kompresinya.

#### Langkah Kerja

```
1. Konversi gambar ke Grayscale:
   Y = 0.299R + 0.587G + 0.114B  (Luminance formula)

2. RLE Encoding:
   [255, 255, 255, 0, 0, 128, 128, 128]
              ↓
   [(3, 255), (2, 0), (3, 128)]

3. RLE Decoding:
   [(3, 255), (2, 0), (3, 128)]
              ↓
   [255, 255, 255, 0, 0, 128, 128, 128]
```

#### Rumus Rasio Kompresi
```
Ukuran asli      = jumlah_piksel × 1 byte
Ukuran terkompresi = jumlah_run × 2 byte  (count + value)
Rasio            = (1 - terkompresi/asli) × 100%
```

#### Kapan Efektif?
- ✅ Gambar dengan area warna seragam (ikon, diagram, kartun)
- ❌ Foto natural (rasio bisa negatif karena data lebih besar)

---

### 2. Huffman Coding

**Kategori:** Kompresi Lossless · **Media:** Gambar

#### Konsep
Huffman Coding memberikan kode bit yang lebih pendek untuk simbol yang lebih sering muncul. Terinspirasi dari prinsip informasi Shannon: simbol dengan probabilitas tinggi = entrop rendah = kode pendek.

#### Langkah Kerja

```
1. Hitung frekuensi setiap nilai piksel (0–255)
   Contoh: {255: 1000, 128: 500, 64: 200, 0: 100}

2. Buat pohon biner (priority queue):
   - Ambil 2 node dengan frekuensi terkecil
   - Gabung jadi parent baru (freq = jumlah keduanya)
   - Ulangi sampai satu root

3. Generate codebook:
   - Traversal kiri = bit '0'
   - Traversal kanan = bit '1'
   
   Contoh:
   255 (freq=1000) → '0'       (1 bit)
   128 (freq=500)  → '10'      (2 bit)
   64  (freq=200)  → '110'     (3 bit)
   0   (freq=100)  → '111'     (3 bit)

4. Encode data dengan codebook
5. Decode: traversal pohon bit per bit
```

#### Efisiensi Teoritis
```
Rata-rata panjang kode = Σ P(i) × L(i)
Entropy Shannon       = -Σ P(i) × log₂(P(i))

Huffman optimal mendekati entropy Shannon
```

#### Visualisasi
Aplikasi menampilkan **Huffman Tree interaktif di canvas** — node hijau = simbol (daun), node ungu = internal node. Ukuran node dan warna mencerminkan frekuensi.

---

### 3. Discrete Cosine Transform (DCT)

**Kategori:** Kompresi Lossy · **Media:** Gambar & Video

#### Konsep
DCT adalah dasar dari standar JPEG dan MPEG. Gambar/frame diubah dari domain spasial (piksel) ke domain frekuensi, kemudian koefisien frekuensi tinggi (detail halus) direduksi/dihilangkan karena kurang terlihat mata manusia.

#### Langkah Kerja (per blok 8×8 piksel)

```
1. Level Shift: kurangi 128 dari setiap nilai piksel
   (agar range menjadi -128 s/d +127)

2. 2D DCT Forward Transform:
                    7   7
   F(u,v) = C(u)C(v) Σ   Σ  f(x,y) cos[(2x+1)uπ/16] cos[(2y+1)vπ/16]
                    x=0 y=0

   di mana C(0) = 1/√2, C(u≠0) = 1

3. Quantization (lossy step):
   Q(u,v) = round( F(u,v) / QM(u,v) )
   
   QM = Quantization Matrix (mirip JPEG):
   [16, 11, 10, 16, 24, 40, ...]  ← nilai besar = lebih lossy
   [12, 12, 14, 19, 26, 58, ...]

4. Dequantization:
   F'(u,v) = Q(u,v) × QM(u,v)

5. 2D IDCT (rekonstruksi):
                    7   7
   f'(x,y) = Σ   Σ  C(u)C(v) F'(u,v) cos[(2x+1)uπ/16] cos[(2y+1)vπ/16]
                    u=0 v=0

6. Level Shift balik: tambah 128
```

#### Metrik Kualitas — PSNR
```
MSE   = Σ (piksel_asli - piksel_rekonstruksi)² / (W × H × 3)
PSNR  = 10 × log₁₀ (255² / MSE)   [satuan: dB]

> 40 dB  = kualitas sangat baik
30–40 dB = kualitas baik
< 30 dB  = terlihat artefak
```

---

### 4. μ-law Companding

**Kategori:** Kompresi Lossy · **Media:** Audio WAV

#### Konsep
μ-law adalah standar kompresi audio yang digunakan dalam sistem telepon (ITU-T G.711 North America & Japan). Menggunakan **kuantisasi non-linear** — rentang amplitudo kecil (suara pelan) dikuantisasi dengan resolusi lebih tinggi dibanding amplitudo besar.

#### Rumus

**Encoding (16-bit → 8-bit):**
```
y = sign(x) × ln(1 + μ|x|) / ln(1 + μ)

di mana:
  x = sampel audio ternormalisasi [-1, 1]
  μ = 255 (konstanta G.711)
  y = nilai terkompresi [-127, 127]
```

**Decoding (8-bit → 16-bit):**
```
x = sign(y) × (1/μ) × ((1+μ)^|y| - 1)
```

#### Keunggulan
- Rasio kompresi tetap **2:1** (16-bit → 8-bit)
- SNR hampir seragam untuk semua level volume
- Digunakan di seluruh sistem telepon analog/digital dunia

---

### 5. Delta Encoding

**Kategori:** Kompresi Lossless · **Media:** Audio WAV

#### Konsep
Delta Encoding menyimpan **selisih (delta)** antara sampel berurutan, bukan nilai absolutnya. Untuk sinyal audio yang berubah secara halus, nilai delta umumnya jauh lebih kecil dari nilai asli, sehingga membutuhkan lebih sedikit bit.

#### Rumus

**Encoding:**
```
delta[0] = sample[0]
delta[i] = sample[i] - sample[i-1]    (untuk i > 0)
```

**Decoding:**
```
sample[0] = delta[0]
sample[i] = sample[i-1] + delta[i]    (untuk i > 0)
```

#### Estimasi Kompresi
```
Bit dibutuhkan = ⌈log₂(max_delta + 1)⌉ + 1
Rasio ≈ (1 - bit_dibutuhkan/16) × 100%
```

> Semakin lambat perubahan sinyal audio, semakin kecil delta, semakin tinggi kompresi.

---

### 6. LSB (Least Significant Bit) Steganografi

**Kategori:** Steganografi · **Media:** Gambar, Audio, Video

#### Konsep
LSB steganografi menyisipkan informasi rahasia ke **bit paling tidak signifikan** dari data media. Perubahan ini sangat kecil (±1) sehingga:
- Pada gambar: tidak terlihat mata manusia
- Pada audio: tidak terdengar telinga manusia  
- Pada video: tidak terlihat di frame

#### Cara Kerja

**Encoding:**
```
1. Konversi pesan ke binary (16-bit Unicode per karakter):
   'A' (65) → 0000000001000001
   'B' (66) → 0000000001000010

2. Tambahkan delimiter akhir pesan:
   \x00\x01\x00\x01 (4 karakter penanda)

3. Sisipkan 1 bit ke LSB setiap channel piksel:
   
   Piksel asli:   R=200 = 11001000
   Bit pesan: 1   R_baru = 11001001 = 201  (selisih hanya 1)
   
   Piksel asli:   G=150 = 10010110
   Bit pesan: 0   G_baru = 10010110 = 150  (tidak berubah)
```

**Formula:**
```
pixel_modified = (pixel_original & 0xFE) | bit_pesan
                 ~~~~~~~~~~~~~~~~~~ ~~~~~
                 Clear LSB          Set LSB
```

**Decoding:**
```
1. Baca LSB setiap channel R, G, B
2. Gabung setiap 16 bit → 1 karakter Unicode
3. Deteksi delimiter → hentikan, ambil pesan sebelum delimiter
```

#### Kapasitas Steganografi

| Media | Formula Kapasitas |
|-------|------------------|
| Gambar | `(W × H × 3 bit) / 16` karakter |
| Audio WAV | `sampel_total / 16` karakter |
| Frame Video | `(320 × 180 × 3 bit) / 16` karakter |

#### Keamanan LSB
> ⚠️ LSB murni adalah steganografi sederhana. Bisa dideteksi dengan **steganalysis** (analisis statistik bit rendah). Untuk keamanan nyata, kombinasikan dengan enkripsi (AES/RSA) sebelum sisipkan.

---

## Panduan Penggunaan

---

### Image Codec

#### A. Kompresi Gambar

```
1. Buka tab "🖼️ Image Codec"
2. Pilih algoritma:
   [RLE]         → lossless, gambar → grayscale
   [Huffman]     → lossless, optimal secara teoritis
   [DCT]         → lossy, mirip JPEG, slider kualitas
3. Upload gambar (drag & drop atau klik zona upload)
   Format: PNG, JPG, WEBP (maks. 10MB)
4. Klik tombol [🗜️ Kompres Gambar]
5. Lihat hasil:
   - Preview original vs compressed
   - Statistik: ukuran asli, ukuran terkompresi, rasio
   - Untuk Huffman: pohon biner divisualisasi + preview bit
6. Klik [⬇️ Download Hasil] untuk simpan gambar terkompresi
```

#### B. Steganografi Gambar (Encode)

```
1. Upload gambar (PNG direkomendasikan — lossless)
2. Di bagian "🔐 Steganografi (LSB)", pastikan tab [🔒 Encode] aktif
3. Ketik pesan rahasia di textarea
   - Perhatikan counter: "X / Y karakter"
   - Y = kapasitas maksimum gambar tersebut
4. Klik [🔒 Sisipkan Pesan]
5. Preview gambar hasil muncul (visual sama dengan asli)
6. Lihat statistik: bit digunakan, piksel termodifikasi
7. Lihat Visualisasi LSB (amplifikasi bit tersembunyi)
8. Klik [⬇️ Download Gambar Steg] → simpan sebagai PNG
```

#### C. Steganografi Gambar (Decode)

```
1. Upload gambar yang sudah mengandung pesan tersembunyi
2. Di bagian "🔐 Steganografi", klik tab [🔓 Decode]
3. Klik [🔓 Ekstrak Pesan Tersembunyi]
4. Pesan rahasia muncul di kotak hijau
```

> ⚠️ **Penting:** Simpan gambar hasil encode sebagai **PNG**, bukan JPG! Format JPG melakukan kompresi lossy yang merusak bit LSB.

---

### Audio Codec

#### A. Kompresi Audio

```
1. Buka tab "🎵 Audio Codec"
2. Pilih algoritma:
   [μ-law Companding] → standar telepon, rasio 2:1 tetap
   [Delta Encoding]   → lossless, efektif untuk sinyal halus
3. Upload file WAV (harus WAV 16-bit PCM)
4. Audio player muncul — bisa diputar langsung
5. Waveform original tampil di panel kanan
6. Klik [🗜️ Kompres Audio]
7. Waveform after kompresi/dekodean tampil
8. Lihat statistik: ukuran, rasio, SNR/bit-per-sample
9. Klik [⬇️ Download WAV Hasil] untuk simpan
```

#### B. Steganografi Audio (Encode)

```
1. Upload file WAV
2. Di bagian "🔐 Steganografi Audio", pastikan [🔒 Encode] aktif
3. Ketik pesan rahasia
4. Klik [🔒 Sisipkan ke Audio]
5. Waveform after muncul (secara visual identik dengan asli)
6. Statistik: bit disisipkan, sampel termodifikasi
7. Klik [⬇️ Download WAV Hasil] untuk mendapatkan audio steg
```

#### C. Steganografi Audio (Decode)

```
1. Upload file WAV yang sudah berisi pesan tersembunyi
2. Klik tab [🔓 Decode]
3. Klik [🔓 Ekstrak Pesan dari Audio]
4. Pesan rahasia tampil di kotak output
```

> ⚠️ **Penting:** Hanya file **WAV 16-bit PCM** yang dapat diproses. File MP3 tidak didukung karena kompresi MP3 merusak LSB.

---

### Video Codec

#### A. Ekstraksi & Analisis Frame

```
1. Buka tab "🎬 Video Codec"
2. Upload file video (MP4, WebM, OGG)
3. Video player muncul — bisa diputar
4. Atur Quality Factor dengan slider (1=tinggi, 5=rendah)
5. Klik [🔍 Analisis Frame Video]
   → 8 frame diekstrak dari titik berbeda di video
6. Frame Grid muncul dengan label tipe (I/P/B-frame)
7. Klik frame mana saja untuk memilihnya
```

#### B. Melihat DCT Compression

```
1. Setelah analisis, pilih frame dari grid
2. Panel "Frame Terpilih" menampilkan frame original
3. Panel "Setelah DCT Compression" menampilkan hasil rekonstruksi
4. Statistik DCT:
   - DCT Ratio: persentase koefisien nol (= tingkat kompresi)
   - PSNR: kualitas rekonstruksi (dB)
   - Non-zero coefficients: koefisien yang dipertahankan
```

#### C. Motion Compensation Analysis

```
1. Pilih frame selain frame pertama
2. Panel "Motion Compensation Analysis" muncul otomatis
3. Panel kiri: Frame Difference + Motion Vectors (panah cyan)
   → Warna lebih terang = perubahan lebih besar
4. Panel kanan: Macroblock Heatmap
   → 🟢 Hijau: low motion (I-frame kandidat)
   → 🟡 Amber: medium motion
   → 🔴 Merah: high motion (banyak berubah)
5. Statistik:
   - Avg Frame Diff: rata-rata perubahan per piksel
   - Est. Compression: estimasi kompresi P-frame
   - Badge I-frame/P-frame: rekomendasi tipe frame
```

#### D. Steganografi Video (Encode)

```
1. Analisis video terlebih dahulu
2. Pilih frame I (direkomendasikan — lebih mandiri)
3. Di bagian "🔐 Steganografi Video", aktifkan [🔒 Encode]
4. Ketik pesan rahasia
5. Klik [🔒 Sisipkan ke Frame]
6. Frame hasil muncul (visual sama dengan asli)
7. Statistik: panjang pesan, frame target
```

#### E. Steganografi Video (Decode)

```
1. Pastikan frame yang sama (index sama) dipilih
2. Klik tab [🔓 Decode]
3. Klik [🔓 Ekstrak dari Frame]
4. Pesan rahasia tampil di kotak output
```

> ⚠️ **Penting:** Steganografi video bekerja pada **frame yang diekstrak di sesi yang sama**. Jika menutup browser, perlu encode ulang karena tidak ada persistensi data.

---

## Cara Menjalankan

### Prasyarat
- Python 3.x (sudah terinstall) **atau** Node.js **atau** browser extension seperti Live Server

### Metode 1: Python HTTP Server (Direkomendasikan)

```bash
# Masuk ke folder Frontend
cd "d:\Tugas\Sismul\Codec\Frontend"

# Jalankan server
python -m http.server 8000

# Buka browser dan akses:
# http://localhost:8000
```

### Metode 2: Node.js HTTP Server

```bash
# Install serve (sekali saja)
npm install -g serve

# Jalankan di folder Frontend
serve . -p 8000

# Buka: http://localhost:8000
```

### Metode 3: VS Code Live Server
1. Install ekstensi **Live Server** di VS Code
2. Buka folder `Frontend` di VS Code
3. Klik kanan `index.html` → **Open with Live Server**

> **Mengapa perlu HTTP server?**  
> Aplikasi menggunakan **ES Modules** (`type="module"`) yang memerlukan protokol HTTP. Membuka file HTML langsung via `file://` akan menyebabkan error CORS.

---

## Ringkasan Algoritma

| Algoritma | Media | Tipe | Rasio Tipikal | Kelebihan |
|-----------|-------|------|---------------|-----------|
| RLE | Gambar | Lossless | 10–80% | Sangat sederhana, cepat |
| Huffman | Gambar | Lossless | 20–50% | Teoritis optimal |
| DCT | Gambar/Video | Lossy | 40–90% | Kualitas terkontrol (PSNR) |
| μ-law | Audio | Lossy | 50% (2:1 tetap) | Standar industri telepon |
| Delta | Audio | Lossless | 10–40% | Preservasi kualitas penuh |
| LSB | Semua | Steganografi | N/A | Imperceptible to humans |

---

*Dibuat untuk Capstone Project Sistem Multimedia · 2024/2025*  
*Semua algoritma diimplementasikan dari nol menggunakan Vanilla JavaScript*
