# Audit Chrome Longhand Office · 18 Desember 2026

## Lingkup

Overview, Macro, Markets, Research Lab, Portfolio, Records, Data Sources dan About. Aplikasi menggunakan modul JavaScript, CSS lokal dan data publik hasil build. Pedoman proyek ada di AGENTS.md, ASTRA-HANDOFF.md dan [panduan eksplorasi](office-discovery.md). Pemeriksaan menggunakan Chrome desktop dan profil Chrome terpisah untuk data sintetis.

| Bidang | Bukti dan batas cakupan |
| --- | --- |
| Aksesibilitas | Uji tombol, Escape, pengurutan dan fokus dengan keyboard. Audit khusus better-accessibility tidak tersedia. |
| Tata letak | Pemeriksaan visual dan lebar dokumen di 320 dan 1360 piksel. Audit khusus better-layout tidak tersedia. |
| Redaksi | Perbaikan singkat pada judul dan jumlah studi. Audit khusus better-writing tidak tersedia. |
| Tipografi | Label terpotong, angka rata kanan, nama ETF dan penataan kontrol dibaca dari hasil render Chrome. |
| Warna | Inspeksi dua tema pada kontrol dan latar tabel. Rasio kontras setiap piksel pada latar bergerak belum diukur. |
| Tampilan UI | Tabel, pencarian, dropdown, navigasi dan panel diperiksa di Chrome. Audit khusus better-ui tidak tersedia. |
| Gerak | office-motion dan pengujian reduced motion. Belum menguji semua transisi dalam gerak lambat. |

## Temuan yang ditangani

| Prioritas | Lokasi | Sebelumnya | Hasil |
| --- | --- | --- | --- |
| Tinggi | sheet-macro-sections.js:333, office-controls.css:485 | Nama negara memenuhi sebagian besar bidang 260 px dari tabel 1119 px. Header dan baris memerlukan klik. | Pilih indikator pada ponsel. Tombol kolom mengurutkan tanpa membuang fokus. Tombol negara bisa dibuka dengan Enter. Nilai kosong selalu terakhir. Dua acuan regional tetap di atas. |
| Tinggi | research-lab.js:87 | Membuka arsip asli dapat mengisi panel yang masih tersembunyi. | Buka panel terkait sebelum membaca data, dengan perlindungan jika pengguna beralih studi. |
| Tinggi | sheet-portfolio-page.js:29,86,123 | Pilihan alat hilang ketika masuk ke akun. Decision journal memiliki tab akun tanpa konteks. | Akun pilihan masuk ke alat yang dipilih. Jurnal mandiri memakai navigasi Portfolio. |
| Tinggi | office-controls.css:524 | Pada pengujian pertama, nama ETF panjang membuat lebar halaman 363 px di jendela 320 px. | Label instrumen membungkus ke baris berikutnya dan halaman tetap 320 px. |
| Sedang | sheet-views.js:88, sheet-macro-sections.js:456 | Kembali lewat riwayat menghilangkan submenu. | Simpan nama sheet dan pilihan tab per entri riwayat. Tidak menyimpan isi formulir. |
| Sedang | office-console.css:1762 | Tiga pintasan disembunyikan pada ponsel. | Tampilkan Rates, Macro regime dan Risk di baris kedua. |
| Sedang | sheet-host.js:42, sheet-markets-desks.js:228, sheet-macro-sections.js:415 | Tabel sumber melebar dan sulit dicari di ponsel. | Cari berdasarkan teks baris. Susun label dan nilai secara vertikal pada layar kecil. |
| Sedang | office-controls.css:505–568 | Kontrol Markets dan Macro monitor masih memakai panel lama. Mode Lab memotong kata pada layar sempit. | Kontrol konsisten, teks terbaca, fokus tetap terlihat dan pilihan aktif bergaris bawah. |

## Verifikasi

- `node scripts/build-pages.mjs` dan `node --test tests/*.test.mjs`. Build berhasil dan 915 tes unit lulus.
- Profil Chrome terpisah melalui Playwright dengan `channel: 'chrome'`. Penelusuran 114 kombinasi rute, tab dan mode, masing-masing pada 1360 px gelap dan 320 px terang. Termasuk kedua jenis portfolio, semua tab Records, enam bagian Macro monitor dengan submenunya, Futures positioning, manager 13F, Deep Analysis, Galaxy, model, alat, dan arsip. 228 pemeriksaan lebar tanpa luapan dokumen. Ini tidak menghitung jumlah halaman unik. Tabel yang sengaja dapat digulir tetap memiliki area gulir internal.
- 19 suite lulus dengan 980 pemeriksaan. Setelah penyempurnaan label, ulangi office-paths, office-personal, office-console dan research-intent. Keempatnya lulus dengan 339 pemeriksaan yang sudah termasuk dalam hitungan sebelumnya. Lihat `tests/office-paths-browser.mjs` untuk pengujian perpindahan, filter dan tabel. Tes research-intent kini membuka Saved research terlebih dahulu dan mempertahankan simulasi pembacaan tertunda.
- Chrome pengguna dari Overview ke Macro, Markets, Saved research, Decision journal dan Records. Pencarian id-gdp mengubah 41 menjadi 1, AAPL mengubah 64 menjadi 1, Escape memulihkan keduanya. Back kembali ke Dataset ledger dan Forward ke Overview.
- Di luar 19 suite, `tests/macro-outlook-browser.mjs` lokal berhenti pada angka tetap 31/32. Snapshot memuat 27/32 tersedia. Tes juga mengharapkan enam indikator awal, sedangkan tampilan ringkas sengaja menampilkan tiga. `office-paths` membandingkan jumlah dengan baris berisi data dan membuka seluruh daftar. Berkas lokal pemilik tetap utuh. Bagian lanjutan tes lama belum terverifikasi.
- Belum memakai ponsel fisik, seluruh kombinasi data dan penyedia eksternal. Tidak melakukan operasi pada arsip atau akun asli.

## Kesimpulan

Perbaikan di atas lolos pemeriksaan yang ditargetkan. Cakupan terbatas pada alur yang diuji. Sebelum publikasi, tinjau ekspektasi tes Macro bersama pemilik dan uji keyboard virtual di perangkat fisik.
