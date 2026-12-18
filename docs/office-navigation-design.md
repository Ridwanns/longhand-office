# Longhand Office · Rancangan navigasi dan ilustrasi

17 Desember 2026. [Audit acuan](andra-session-study.md).

## Bahasa visual

Gunakan grafit #08090a, kertas #f1efe9, tinta #15201a, gading #ecebe6 dan kuningan #e0bb72 dengan versi gelap #805c22 di atas kertas. Pertahankan warna semantik naik dan turun. Source Serif 4 memimpin judul ruang, IBM Plex Sans untuk tindakan dan angka tabular, IBM Plex Mono untuk tanggal.

## Susunan

    Logo         Ruang utama                Pencarian   Tema
    Tujuan dalam ruang
    Judul dan konteks                      Ilustrasi partikel
    Grafik atau tugas utama                Data pendamping

    Peta ruang
    Cari halaman     Kelompok tujuan     Kelompok tujuan
    Bagian halaman   Tautan              Tautan
    Ukiran pena      Tautan              Tautan

Judul dan teks rata kiri, nilai perbandingan rata kanan. Di ponsel kolom peta menyatu menjadi daftar dan pencarian tetap terjangkau. Peta global memakai tujuan yang sama dengan pencarian. Bagian lokal tetap mengikuti isi yang sedang terlihat.

## Keputusan

Gagasan planet fotorealistis di setiap ruang akan mengurangi kontras label peta dan membuat semua ruang serupa. Gunakan garis orbit tipis, skala sudut dan pena dari bahasa visual Longhand. Satu fokus per layar. Peta dan harga memimpin Overview, sementara ilustrasi mengapit kepala halaman kerja. Angka pengamatan tetap diam. Hindari memutar ulang ilustrasi saat harga diperbarui.

## Pemakaian

Buka Find a page lewat ikon pencarian atau Ctrl/Cmd+K. Peta mengelompokkan 33 tujuan dan memperlihatkan jumlah di setiap kelompok. Ketik untuk menyaring, gunakan panah untuk berpindah dan Escape untuk kembali. On this page membaca judul yang tampil saat peta dibuka, termasuk bagian lokal di halaman detail. Pause background motion berlaku selama sesi halaman. Preferensi sistem untuk mengurangi gerakan diutamakan.

Pintasan di Overview menuju Quotes, Sessions, Schedule, Rates, Macro regime dan Risk. Pada layar kecil tiga tujuan terakhir tetap tersedia melalui On this page. Explore → Tools → Simulators membuka simulator langsung. Saved manual studies tetap ada di Archives.

Ukiran pena menggunakan SVG lokal di dialog. Tepi planet dibuat sekali per warna tinta di permukaan canvas 1024 × 440. Jalur orbit memakai jam dan proyeksi ilustrasi yang sudah ada. Tidak ada permintaan data baru, font eksternal, akses portofolio atau kode dari Andra. Studi data alternatif terpisah dari aplikasi.

## Verifikasi

Build a6fe332e90d924fd, snapshot 17 Desember 2026 12.48 UTC, 1.553 riwayat. Node 905 lulus. Chrome lokal mencatat 441 pemeriksaan berhasil pada delapan suite.

| Suite | Pemeriksaan |
| --- | ---: |
| office-map | 29 |
| office-masthead | 66 |
| office-console | 159 |
| office-maintenance | 25 |
| office-atlas | 17 |
| office-rooms | 40 |
| office-motion | 60 |
| simulator | 45 |

Pengukuran perpindahan Records ke Overview memakai Chrome headless pada 390 × 844 dengan CPU diperlambat 3×. Angka berikut adalah jeda maksimum antar-callback requestAnimationFrame dalam 1,6 detik pertama, dalam ms. Putaran pertama setiap sesi termasuk pemanasan. Pembanding memakai lima berkas antarmuka dari 56ac0a4 pada data yang sama. Urutan dibalik untuk ulangan kedua.

| Urutan | Sebelumnya | Sesudah |
| --- | --- | --- |
| Lama lalu baru | 225, 123, 111, 296 | 329, 234, 282, 245 |
| Baru lalu lama | 405, 287, 273, 250 | 329, 287, 208, 309 |

Hasil bervariasi, termasuk jeda panjang dengan antarmuka baru. Tidak ada bukti peningkatan kecepatan. Perlu profiling terpisah pada perangkat fisik sebelum mengambil kesimpulan. Uji ini tidak mencakup semua subhalaman dan semua penyedia data.
