# Eksplorasi pasar dan riset Longhand

Di Overview, pilih Explore lalu Markets. Pencarian Ctrl+K juga menerima istilah “hedge fund”, “deep analysis” dan “galaxy”.

| Rute | Alur |
| --- | --- |
| `#overview` | Ringkasan pasar menempatkan pintasan di samping peta pada layar besar. Pilih titik bursa untuk melihat indeks. Tanggal publikasi riwayat dan waktu kuotasi masing-masing instrumen bisa berbeda. |
| `#macro` | Buka Macro dari navigasi utama. Pilih indikator dan negara. Di desktop, Country profile membuka rincian di bawah peta. Di layar kecil, ketuk angka di kaki peta. Rute ini mengikuti perilaku awal Office yang membuka Overview saat dimuat langsung. |
| `#market/managers` | [Kepemilikan 13F](office-managers.md) mencakup 22 manajer. Buka posisi untuk melihat manajer lain atau bandingkan dua portofolio dengan Compare managers. |
| `#market/positioning` | Klik nama kontrak lalu cari nama atau simbol. Pilih dengan panah dan Enter atau tutup dengan Escape. Pilih metrik dan periode. Trend dan Heatmap merangkum 26 laporan terakhir di daftar kontrak. Public signals membuka seri permintaan dan perhatian. Directory berisi tautan penyedia eksternal. |
| `#market/compare` | Pilih satu hingga empat instrumen. Leading return merangkum hasil terbaik dalam rentang yang dipilih. Penanda grafik mengikuti kursor atau penggeser waktu. Indexed dan Ranked memakai instrumen, periode dan tanggal penutupan yang sama. Pilihan perbandingan disimpan pada entri riwayat browser. Menyalin URL hanya membagikan rute. |
| `#markets` | Buka salah satu desk, pilih instrumen lalu Connections atau Deep Analysis. Grafik mini di daftar desk menggunakan seri instrumen dengan perubahan satu bulan tertinggi dalam kelompok. |
| `#library` | Research Galaxy dan daftar memakai laporan yang sama. Jumlah laporan membuka informasi katalog beserta tombol pembaruan. Hanya bintang yang bisa difokuskan mewakili laporan. Partikel spiral berfungsi sebagai ilustrasi. Filter topik, cari judul atau ticker, pakai tombol panah antar bintang, lalu buka dokumen atau pilih Use in a thesis. Ticker yang tersedia di Markets juga menampilkan Connections. |

Pintasan **C** membuka Connections pada instrumen aktif atau instrumen pertama dalam perbandingan. **Esc** menutup panel dan mengembalikan fokus. Markets di panel mengurutkan pembanding satu kategori berdasarkan perubahan satu bulan. Research mencocokkan nama atau ticker di judul, ringkasan dan simbol katalog publik. Hubungan ini tidak menunjukkan korelasi atau sebab akibat.

## Perhitungan dan cakupan

- [CFTC Disaggregated Futures Only](https://publicreporting.cftc.gov/d/72hh-3qpy) mencatat kelompok managed money. Net adalah long dikurangi short. Net / OI adalah net dibagi seluruh open interest. Change membandingkan net kontrak dengan laporan sebelumnya. Rank menghitung jumlah laporan dengan Net / OI kurang dari atau sama dengan nilai terakhir dalam rentang. Tanggal mengacu pada posisi yang dilaporkan. Heatmap menunjukkan arah dan intensitas hingga 30% pada kedua sisi nol.
- Grafik perbandingan hanya memakai tanggal bersama dengan harga positif. Nilai 100 menyatakan harga awal dalam mata uang instrumen. Saham memakai penutupan disesuaikan dalam snapshot Office. Perbandingan tidak mengonversi mata uang dan pergantian kontrak berjangka dapat memengaruhi hasil.
- Wikimedia mencatat kunjungan pengguna per artikel Wikipedia berbahasa Inggris. [EIA](https://www.eia.gov/electricity/gridmonitor/) mencatat permintaan listrik US48 dalam MWh per hari waktu Eastern. World Bank menyediakan data tahunan Indonesia untuk [arus peti kemas](https://data.worldbank.org/indicator/IS.SHP.GOOD.TU?locations=ID) dan [penumpang udara](https://data.worldbank.org/indicator/IS.AIR.PSGR?locations=ID).
- Directory menautkan SEC 13F, Form 4, NASA FIRMS, Kalshi, IMF PortWatch dan OpenSky. Snapshot 13F diperbarui manual melalui arsip ZipLime. Lima lainnya berupa tautan eksternal. Tidak ada pelacakan pesawat atau kapal per individu.

## Pembaruan dan verifikasi

Snapshot disimpan sebagai modul statis untuk build lokal dan Pages. Pembaruan dilakukan manual dari akar repo dengan Python 3.10 atau lebih baru. Jalankan hanya perintah sumber yang akan diperbarui. Tinjau perubahan tanggal, cakupan dan angka sebelum commit. Jika World Bank tidak mengembalikan data penerbangan, skrip transport dapat menghasilkan snapshot khusus pelabuhan.

```powershell
python scripts/refresh-positioning.py
python scripts/refresh-signals.py
python scripts/refresh-transport.py
```

## Research Lab, Portfolio dan Records

| Halaman | Cara menggunakan |
| --- | --- |
| Research Lab | Pilih contoh ticker lalu tekan Enter atau Analyse ticker. Pengetikan manual tetap mengikuti jeda analisis otomatis. Advanced membuka akses ke Detailed section shortcuts di bawah halaman. Cari studi lama melalui Saved research. |
| Portfolio | Pilih Paper untuk simulasi atau Real untuk pencatatan manual. Tombol buat akun mengikuti kelompok aktif. Pilih nama portfolio untuk melihat saldo, transaksi dan harga. How to get started berisi langkah awal. |
| Records | Review ledger membuka daftar data. Klik suatu area di Source coverage untuk memfilter daftar. Back up records membuka pilihan backup tanpa langsung mengunduh. Baca batas cakupan di Coverage & eligibility. |

Referensi tata letak publik yang diperiksa di Firecrawl dan Chrome meliputi [Research](https://andramarkets.com/research-map/) dan [Tools](https://andramarkets.com/tools-map/). [Portfolio analyser](https://andramarkets.com/lab/portfolio-analyser/) diperiksa di Chrome. Longhand menggambar pena, pita dan buku secara lokal. Pilihan gerak mengikuti pengaturan Office dan sistem.

Di Saved research, pilih studi dalam baris arsip lalu pilih Open study atau Use in thesis. Saat menulis tesis, pencarian laporan mempertahankan pilihan yang sedang tidak terlihat. Valuation sensitivity mengikuti ticker valuasi yang dibuka. Kembali ke Research overview untuk melihat instrumen riset semula.

Dalam Portfolio, pilih nama akun di atas judul submenu untuk kembali ke ringkasan akun. Journal juga menyediakan tombol transaksi. Pada layar kecil, geser tabel ke samping untuk membaca kolom berikutnya. Di Dataset ledger, Reset filters mengembalikan filter awal dan fokus ke kolom pencarian.

Suite `tests/office-controls-browser.mjs` memeriksa filter, formulir, tabel, navigasi, perbedaan ticker dan ukuran sempit di profil terpisah. Suite `tests/office-personal-browser.mjs` menggunakan konteks Chrome terpisah untuk menguji pencarian, navigasi, transaksi simulasi, pintasan Records dan ukuran layar. Jalankan bersama `office-rooms`, `office-maintenance`, `office-motion` dan `quant-navigation`.

Uji dengan Node yang didukung repo dan snapshot Pages lokal yang sudah tersedia.

```powershell
node --test tests/discovery.test.mjs
node --test tests/*.test.mjs
node scripts/build-pages.mjs
python -m http.server 4188 --bind 127.0.0.1 --directory dist
```

Suite `tests/office-discovery-browser.mjs` mengekspor `run(original,base)` mengikuti pola uji browser Office. Gunakan halaman Playwright Chrome dan base `http://127.0.0.1:4188/office/`. Pada checkout pengembangan ini, Node 24 tersedia di `.tools/security-node/node-v24.22.1-win-x64/node.exe`. Runner lokal `.tools/designsuite.cjs office-discovery` menyajikan folder dist pada port terpisah. Folder .tools tidak ikut Git.

Pengujian lebar layar memakai emulasi Chrome. Pemeriksaan kelancaran di ponsel fisik dan audit penutupan harian sebelum publikasi masih perlu dilakukan.
