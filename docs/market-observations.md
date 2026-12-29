# Longhand Office · Catatan cakupan fitur pasar

Ditinjau pada 29 Desember 2026 dari rekaman Andra Markets milik pengguna berdurasi sekitar 6 menit 37 detik. Waktu di bawah mengacu ke posisi video. Cakupan merujuk ke fungsi yang terlihat. Isi di balik layar masuk dan layanan privat tidak dapat diperiksa dari video.

## Panduan uji

Buka **Markets → Alternative data** atau gunakan pencarian halaman. Setiap rute di bawah diawali `#market/` kecuali jika ditulis lengkap dengan tanda pagar.

| Bagian rekaman | Implementasi yang dapat dicoba | Batas data atau perilaku |
| --- | --- | --- |
| 00.00–00.48 · halaman utama, direktori, kuotasi dan grafik | `#overview`, `#markets`, `#quant/view/trading`, `compare` | Harga mencantumkan tanggal. Data intraday hanya bila tersedia. |
| 00.48–01.44 · dasbor, suku bunga, kalender | `#macro`, `cycle` → Fed & rates atau Inflation and jobs, agenda di Overview | Data FRED punya tanggal laporan tersendiri. Probabilitas dari kontrak berjangka untuk setiap pertemuan FOMC belum tersedia. |
| 01.44–02.16 · globe dan peta | World markets di `#overview`, atlas di `#macro`, peta kapal, satelit dan pesawat | Pilihan negara terhubung antara globe dan atlas. Lapisan observasi terpisah. Tidak ada lokasi portofolio privat di peta. |
| 02.16–03.12 · valuta, perusahaan, pustaka riset | `currencies`, `companies`, `#library` | Kurs referensi 90 hari kalender dari ECB. Gunakan ⇄ untuk membalik pasangan. Daftar saham dan instrumen AS serta Indonesia mengikuti katalog Office. Galaksi memakai koleksi riset Longhand. |
| 03.12–04.44 · catatan harian, bank sentral, resesi, episode bursa, laporan | `brief`, `#macro`, `cycle`, `history`, `filings` | Catatan harian dihitung dari tanggal yang sama untuk seluruh seri. Penurunan indeks memakai sampel penutupan yang tersedia. Laporan SEC mencakup delapan emiten dalam snapshot ini. |
| 04.44–05.00 · kapal | `signals` → `ships` → Vessels dan Chokepoints | Cari nama, MMSI, IMO, atau tujuan. Posisi komersial Fintraffic di Baltik dan 28 lintasan global IMF PortWatch memiliki sumber berbeda. Lintasan mencakup Malaka, Sunda, Lombok, Makassar dan Ombai. Tidak ada perkiraan posisi di antara pembaruan. |
| 05.00–05.08 · pengamatan satelit | `orbit` → Night only | Titik panas NOAA-20 selama 24 jam dikelompokkan per 1°. Peta cahaya malam NASA berasal dari 2016. Panas dapat berasal dari aktivitas industri maupun kebakaran. |
| 05.08–05.16 · kontrak probabilitas | `predictions` → pilih topik, sel peta atau baris kontrak | Manifold, pasar biner dalam Mana. Perubahan ditampilkan dalam poin persentase. Garis memakai urutan observasi terakhir. Tanda pisah berarti harga acuan tidak ditemukan. Kalshi dan Polymarket tidak tersambung. Aplikasi tidak mengirim transaksi. |
| 05.16–05.36 · pesawat, transaksi, posisi, listrik | `jets`, `insiders`, `managers`, `positioning`, `power` | Model pesawat terpilih, posisi tanpa registrasi. Nasdaq hingga 30 catatan terbaru per emiten dalam sampel, 90 hari terakhir, termasuk penjualan otomatis. BRK.B tidak tersedia. Catatan 13F dan posisi CFTC berjalan terpisah. Permintaan listrik memakai arsip EIA. |
| 05.36–05.48 · perhatian pembaca | `attention` → pilih kategori dan geser tanggal | 27 artikel Wikipedia berbahasa Inggris selama 120 hari. Pembandingnya rerata 28 pengamatan sebelumnya. |
| 05.48–06.16 · kalkulator dan simulasi | `#quant/section/research`, `#quant/section/simulators` dan `#quant/section/calculator` | Opsi Eropa, obligasi, valuasi, risiko, ukuran posisi dan simulasi menggunakan mesin Longhand. Sebagian permainan, kompetisi, dan liga yang hanya tercantum di menu rekaman tidak disediakan. |
| 06.16–06.32 · kripto | `crypto` → Prices, Compare, Where it trades, Derivatives, Stablecoins, DeFi, Bitcoin network, Fear & Greed | Globe memperlihatkan negara registrasi bursa. Persentase memakai volume 24 jam dalam sampel saja. Tidak ada arus likuidasi berbayar. |
| 06.32–akhir · forum | Penyimpanan riset dan keputusan pribadi tetap tersedia di Office | Forum publik, akun anggota, moderasi, lowongan dan konektor AI eksternal belum diaktifkan. Tidak ada catatan yang dikirim ke pihak lain. |

## Cara kerja data

- `node scripts/market-observations.mjs ships traffic predictions` membangun ulang tiga snapshot utama dari sumber yang ditentukan di kode. Tanpa argumen skrip memproses semua kolektor. Jalankan dengan Node yang ditetapkan proyek.
- `node scripts/build-pages.mjs` menyertakan snapshot, aset lokal, dan antarmuka. `node scripts/preview-office.mjs` menjalankan pratinjau di `http://127.0.0.1:4175/office/`.
- Pada pratinjau lokal, halaman kapal memeriksa posisi setiap menit selama terlihat. Riwayat dibatasi 80 titik per kapal dalam enam jam terakhir. Memuat ulang kolektor tidak menulis ke portofolio atau model.
- Tombol **Refresh** meminta pembaruan melalui server lokal yang membatasi tujuan dan frekuensi. Jika penyedia gagal, halaman tetap menampilkan waktu snapshot lama. Di hosting statis, **Reload** membaca kembali file yang sudah diterbitkan. Tidak ada klaim bahwa publikasi otomatis sudah dijadwalkan.
- Data transaksi, tanggal laporan, interval pembaruan dan identitas sumber berbeda antarhalaman. Lihat [catatan sumber](../THIRD_PARTY_NOTICES.md) untuk atribusi.
