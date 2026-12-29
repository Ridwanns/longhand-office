# Longhand Office · Catatan cakupan fitur pasar

Ditinjau pada 29 Desember 2026 dari rekaman Andra Markets milik pengguna berdurasi sekitar 6 menit 37 detik. Waktu di bawah mengacu ke posisi video. Cakupan merujuk ke fungsi yang terlihat. Isi di balik layar masuk dan layanan privat tidak dapat diperiksa dari video.

## Panduan uji

Buka **Markets → Alternative data** atau gunakan pencarian halaman. Setiap rute di bawah diawali `#market/` kecuali jika ditulis lengkap dengan tanda pagar.

| Bagian rekaman | Implementasi yang dapat dicoba | Batas data atau perilaku |
| --- | --- | --- |
| 00.00–00.48 · halaman utama, direktori, kuotasi dan grafik | `#overview`, `#markets`, `#quant/view/trading`, `compare` | Harga mencantumkan tanggal. Data intraday hanya bila tersedia. |
| 00.48–01.44 · dasbor, suku bunga, kalender | `#macro`, `cycle` → Fed & rates atau Inflation and jobs, `predictions` → Fed meetings, agenda di Overview | Data FRED punya tanggal laporan tersendiri. Probabilitas rapat berasal dari harga kontrak peristiwa per bursa. Metodologi ini berbeda dari estimasi memakai futures suku bunga. |
| 01.44–02.16 · globe dan peta | World markets di `#overview`, atlas di `#macro`, peta kapal, satelit dan pesawat | Pilihan negara terhubung antara globe dan atlas. Lapisan observasi terpisah. Tidak ada lokasi portofolio privat di peta. |
| 02.16–03.12 · valuta, perusahaan, pustaka riset | `currencies`, `companies`, `#library` | Kurs referensi 90 hari kalender dari ECB. Gunakan ⇄ untuk membalik pasangan. Daftar saham dan instrumen AS serta Indonesia mengikuti katalog Office. Galaksi memakai koleksi riset Longhand. |
| 03.12–04.44 · catatan harian, bank sentral, resesi, episode bursa, laporan | `brief`, `banks`, `#macro`, `cycle`, `history`, `filings` | BIS menyediakan suku bunga kebijakan 30 ekonomi, dengan Indonesia sebagai pilihan awal. Perubahan tahunan dalam basis poin memakai observasi terakhir pada atau sebelum tanggal acuan. Catatan harian memakai tanggal bersama. Laporan SEC mencakup delapan emiten dalam snapshot ini. |
| 04.44–05.00 · kapal | `signals` → `ships` → Vessels, Baltic archive atau Chokepoints | Peta AIS global dengan pencarian dan histori 24 jam. Halaman terpisah menyediakan data Fintraffic di Baltik dan 28 lintasan global IMF PortWatch, termasuk Malaka, Sunda, Lombok, Makassar dan Ombai. |
| 05.00–05.08 · pengamatan satelit | `orbit` → Night only | Titik panas NOAA-20 selama 24 jam dikelompokkan per 1°. Peta cahaya malam NASA berasal dari 2016. Panas dapat berasal dari aktivitas industri maupun kebakaran. |
| 05.08–05.16 · kontrak probabilitas | `predictions` → Both venues, Polymarket, Kalshi, Manifold, Fed meetings | Sampel kontrak biner dua sisi dari Kalshi dan Polymarket melalui pdata. Manifold memakai mata uang virtual Mana. Perubahan dalam poin persentase. Tanda pisah berarti acuan tidak tersedia. Aplikasi hanya membaca data. |
| 05.16–05.36 · pesawat, transaksi, posisi, listrik | `jets`, `insiders`, `managers`, `positioning`, `power` | Model pesawat terpilih, posisi tanpa registrasi. Nasdaq hingga 30 catatan terbaru per emiten dalam sampel, 90 hari terakhir, termasuk penjualan otomatis. BRK.B tidak tersedia. Catatan 13F dan posisi CFTC berjalan terpisah. Permintaan listrik memakai arsip EIA. |
| 05.36–05.48 · perhatian pembaca | `attention` → pilih kategori dan geser tanggal | 27 artikel Wikipedia berbahasa Inggris selama 120 hari. Pembandingnya rerata 28 pengamatan sebelumnya. |
| 05.48–06.16 · kalkulator dan simulasi | `#quant/section/research`, `#quant/section/simulators` dan `#quant/section/calculator` | Opsi Eropa, obligasi, valuasi, risiko, ukuran posisi dan simulasi menggunakan mesin Longhand. Sebagian permainan, kompetisi, dan liga yang hanya tercantum di menu rekaman tidak disediakan. |
| 06.16–06.32 · kripto | `crypto` → Prices, Compare, Where it trades, Derivatives, Stablecoins, DeFi, Bitcoin network, Fear & Greed | Globe memperlihatkan negara registrasi bursa. Persentase memakai volume 24 jam dalam sampel saja. Tidak ada arus likuidasi berbayar. |
| 06.32–akhir · forum | Penyimpanan riset dan keputusan pribadi tetap tersedia di Office | Forum publik, akun anggota, moderasi, lowongan dan konektor AI eksternal belum diaktifkan. Tidak ada catatan yang dikirim ke pihak lain. |

## Pelacakan kapal

Pilih **Global**, **Indonesia**, **Batam**, **Jakarta**, **Surabaya** atau **Makassar**. Menu wilayah memuat pelabuhan lain di Indonesia dan kawasan luar negeri. Geser peta untuk berpindah area. Gunakan roda tetikus, tombol plus dan minus atau papan ketik untuk memperbesar. **Relief**, **Night** dan **Chart** mengganti peta dasar. **Routes** menyalakan lapisan kepadatan kapal komersial dunia dari Januari 2015 hingga Februari 2021. Lapisan historis meredup saat memperbesar dan tidak menggambarkan perjalanan individual.

- Peta meminta data langsung dari [Open Waters AIS](https://openwaters.io/api/ais/) selama halaman terlihat. Cakupan tergantung penerima AIS. Titik saat tampilan luas adalah sampel yang dibulatkan ke kisi peta. Lokasi dan waktu bertanda ≈ bersifat perkiraan. Angka kapal di layar mencakup area tampilan, termasuk negara tetangga. Pada area kecil, halaman meminta laporan untuk kotak koordinat peta. Data dibatasi pada kapal penumpang, kargo, tanker dan kapal tunda atau penarik. Batas umur laporan 30 menit untuk kapal yang bergerak dan 2 jam untuk kapal lainnya. Pemeriksaan ulang dilakukan setiap menit.
- Mengetik menyaring daftar lokal. Tombol **Search AIS** atau Enter mengirim nama atau MMSI yang dicari ke Open Waters, hingga 50 hasil. **24h trail** mengambil sampel posisi kapal yang dipilih, paling banyak satu tiap lima menit. Geser waktu atau pilih **Play** untuk melihat laporan secara berurutan. Selang lebih dari 30 menit tidak disambung. **Back to AIS** kembali ke laporan terkini. Pencarian dan jejak memerlukan internet. Tidak ada ekspor data mentah.
- Penggunaan untuk riset pribadi nonkomersial. Cek [ketentuan sumber](https://openwaters.io/ais/faq/license/) sebelum pemakaian lain. Peta tidak cocok untuk navigasi kapal.

## Pasar prediksi

Paket 29 Desember 2026 pukul 08.36 UTC berisi 266 kontrak dari dua bursa melalui [pdata](https://pdata.world/data). Filter **Both venues** menyelingi peringkat volume dari masing-masing bursa karena satuan volume berbeda. Filter perubahan memakai angka 24 jam yang disediakan agregator. Grafik menampilkan urutan sampel. Waktu pengambilan paket dan waktu terakhir kuotasi dapat berbeda. Periksa waktu dan ketentuan setiap kontrak di sumber. Hasil dalam satu peristiwa dapat tumpang tindih atau tidak lengkap. Angka tidak dinormalisasi agar berjumlah 100%.

## Cara kerja data

- `node scripts/market-observations.mjs ships traffic predictions venues` membangun ulang data Baltik, lintasan laut, Manifold dan kedua bursa melalui pdata. Tanpa argumen skrip memproses semua kolektor. Jalankan dengan Node yang ditetapkan proyek.
- `node scripts/build-pages.mjs` menyertakan snapshot, aset lokal, dan antarmuka. `node scripts/preview-office.mjs` menjalankan pratinjau di `http://127.0.0.1:4175/office/`.
- Pada pratinjau lokal, kolektor Baltik menyimpan hingga 80 titik per kapal selama enam jam terakhir. Memuat ulang kolektor tidak menulis ke portofolio atau model.
- Tombol **Refresh** meminta pembaruan melalui server lokal yang membatasi tujuan dan frekuensi. Jika penyedia gagal, halaman tetap menampilkan waktu snapshot lama. Di hosting statis, **Reload** membaca kembali file yang sudah diterbitkan. Tidak ada klaim bahwa publikasi otomatis sudah dijadwalkan.
- Data transaksi, tanggal laporan, interval pembaruan dan identitas sumber berbeda antarhalaman. Lihat [catatan sumber](../THIRD_PARTY_NOTICES.md) untuk atribusi.
