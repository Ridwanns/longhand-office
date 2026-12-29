# Simulators di Longhand Office

Buka Research Lab → Advanced tools → Simulators, atau cari “Simulators” di pencarian Office. Rute langsungnya `#quant/section/simulators`. Hasil sesi hanya ada di halaman ini. Ekspor JSON sebelum mengganti pengaturan, berpindah mode, atau menutup halaman. File ekspor adalah catatan analisis, tanpa fungsi impor kembali.

Pilih **Replay a case** untuk membuka salah satu dari empat contoh historis. Gunakan Next session untuk membuka sesi berikutnya. **Source review** menampilkan harga awal, koreksi dan tautan sumber setelah tanggal terkait terbuka. **Paper vs hold** membandingkan kedua jalur sejak titik mulai dengan grafik yang hanya memperlihatkan sesi yang telah terbuka.

## Cara mencoba

1. Di Market replay, pilih US atau IDX lalu ketik ticker tanpa akhiran bursa. Isi modal dan biaya per sisi dalam basis poin. Nilai awal adalah asumsi latihan yang bisa diganti. Tanpa tanggal, halaman membuka hingga 63 sesi sebelum penutupan terakhir. Random start memilih titik awal lain dari riwayat yang tersedia.
2. Pilih saham utuh, jenis order, lalu Queue order. Next session membuka satu bar baru. Play berhenti saat order selesai, di bar terakhir, atau jika halaman ditinggalkan. Higher dan Lower mencatat tebakan lalu membuka satu bar. Harga yang sama dikeluarkan dari skor.
3. Di Portfolio stress, masukkan sampai enam ticker satu pasar dan persentase sesuai urutan. Contoh yang bisa dicoba adalah AAPL, MSFT di US atau BBCA, BBRI di IDX. Tentukan panjang studi dan jendela. Geser penanda waktu untuk memeriksa periode lain. Worst window mengembalikan periode dengan imbal hasil terendah.
4. Replay di samping ticker membuka rentang yang disorot untuk satu saham. Restart invested mengubah modal menjadi jumlah saham utuh maksimal pada penutupan pertama tanpa biaya awal. Sisanya tetap tunai. Uji keputusan keluar dan masuk lagi. Periode terburuk dipilih secara retrospektif sehingga hasil ini tidak mengukur kemampuan prediksi di luar sampel.
5. Entry timing mempertahankan keranjang dari Portfolio stress. Bandingkan pembelian sekaligus dan bertahap dengan jumlah uang awal sama. Geser kursor pada grafik untuk membaca nilai kedua strategi per tanggal.

## Tinjauan Andra Markets

Tinjauan antarmuka publik [Simulators](https://andramarkets.com/simulators/) pada 13 Desember 2026. Catatan berikut membedakan mekanisme referensi dan fitur yang tersedia di Longhand.

| Simulator | Interaksi yang diperiksa | Keputusan di Longhand |
| --- | --- | --- |
| [Trading Simulator](https://andramarkets.com/simulators/trading-simulator/) | Sesi intraday, kontrol waktu, tiket order, biaya dan margin. Halaman menjelaskan bahwa sebagian kedalaman dan transaksi pasar disimulasikan. | Candle harian asli, antrean satu order, biaya yang dapat diubah, log, ekspor. Tanpa order book sintetis atau margin. |
| [Trade the History](https://andramarkets.com/simulators/trade-the-history/) | Satu periode tersembunyi, kendali per bar, garis atau candle. | Tanggal eksplisit atau titik awal acak. Pilihan panjang grafik tidak mengubah posisi. |
| [Panic Test](https://andramarkets.com/simulators/panic-test/) | Memegang saham sejak puncak, keluar dan masuk kembali selama kejatuhan. | Mulai dengan posisi terisi, ukur drawdown dan selisih terhadap hold. Rentang bisa dipilih dari stress test. |
| [Name the crash](https://andramarkets.com/simulators/name-the-crash/) | Mengenali peristiwa dari bentuk penurunan tanpa tanggal. | Tanggal puncak, lembah dan pemulihan dapat diperiksa. Tanpa kuis nama peristiwa. |
| [Your fund](https://andramarkets.com/simulators/your-fund/) | Pengaturan dana, transaksi, portofolio, laporan, ekspor dan impor. | Akun satu saham dan studi keranjang terpisah. Tanpa short, penyimpanan dana permanen atau eksekusi broker. |
| [Guess the Fed](https://andramarkets.com/simulators/guess-the-fed/) | Membaca inflasi, pengangguran, bunga kebijakan dan yield sebelum memilih keputusan. | Di Explore → Practice, tebak arah perubahan besar pada suku bunga efektif harian dari 90 hari pengamatan. Hasil memakai seri DFF dan tidak merekonstruksi pemungutan suara rapat. |
| [Portfolio Builder](https://andramarkets.com/simulators/portfolio-builder/) | Alokasi saham, obligasi dan kas selama dekade tersamar dengan pilihan rebalancing dan pembanding. | Bobot saham lokal pilihan pengguna, pembanding bobot setara lewat Run equal weights, atribusi per jendela. |
| [Recession call](https://andramarkets.com/simulators/recession-call/) | Membaca kurva yield, indikator Sahm dan klaim pengangguran sebelum menebak resesi. | Di Explore → Practice, baca 12 bulan data pengangguran dan cocokkan dengan USREC bulan terakhir. Data dapat mencakup revisi. Bulan resesi mendapat porsi lebih besar dalam sampel. |
| [Higher or lower](https://andramarkets.com/simulators/higher-or-lower/) | Membandingkan kinerja dua perusahaan dalam setahun. | Di Explore → Practice, tebak arah penutupan S&P 500 sesi selanjutnya dari 40 penutupan historis. Sesi tanpa perubahan dikeluarkan dari skor. |
| [Lump sum or drip](https://andramarkets.com/simulators/lump-sum-or-drip/) | Memilih waktu investasi lalu melihat dua jalur historis. | Kedua jalur dihitung dari saham pilihan dan jadwal investasi berdasarkan sesi. |

**Guess the year** di Practice menampilkan seri S&P 500 tahunan dengan tanggal yang disamarkan dan penutupan pertama pada indeks 100. Pilih satu dari tiga tahun. [Panduan fitur pasar](../market-observations.md) menjelaskan sumber grafik, latihan dan kalkulator.

Sesi liga harian, klasemen dan liga privat diperiksa pada halaman publik saja. Longhand tidak membuat akun, menerbitkan skor atau mengirim order.

## Sumber dan batas perhitungan

- `data/manifest.json` menunjuk ke `data/history/{market}-{ticker}.json`. Metadata Yahoo Finance, identitas saham, mata uang, tanggal batas model, urutan tanggal dan OHLC diperiksa. Untuk studi biasa, hanya bar lengkap sampai batas model yang dipakai. Riwayat pendek tanpa cutoff dapat diputar sampai sesi lengkap terakhir yang terverifikasi. Data historis berasal dari build Office. Tidak ada streaming, penambalan sesi kosong atau konversi valuta. Tanggal yang benar-benar hilang dari semua sumber tidak dapat dideteksi tanpa kalender bursa independen.
- Harga mengikuti `rawClose` dan [koreksi yang terverifikasi khusus simulator](../simulator-review-2026-12-14.md). Dividen dan penyesuaian tambahan tidak ditambahkan. Snapshot saat ini dapat memuat revisi historis dan bias seleksi emiten. Dalam replay, data diunduh ke browser, sementara grafik dan transaksi hanya menggunakan sesi yang sudah dibuka. Ini bukan pengujian buta terhadap pengguna yang membuka data mentah.
- Market memakai open berikutnya. Buy limit dan sell stop tersentuh bila low mencapai harga pemicu atau lebih rendah. Sell limit dan buy stop memakai high. Jika open sudah melewati pemicu, transaksi memakai open. Biaya = nilai transaksi × bp / 10.000. Order berlaku selama satu bar. Semua saham dianggap dapat terisi sekaligus jika kas atau posisi cukup, volume sesi positif dan jumlah order tidak melampaui volume. Tidak ada simulasi lot, antrean, likuiditas, pajak, slippage atau urutan intraday.
- Ekuitas = kas + saham × penutupan. Drawdown terburuk adalah minimum ekuitas dibagi puncak berjalan dikurangi satu. Pembanding adalah perubahan harga penutupan tanpa biaya sejak awal replay.
- Keranjang hipotetis memakai saham fraksional, tanpa biaya dan tanpa penyeimbangan ulang. Indeks dimulai dari 100. Setiap komponen adalah bobot awal dalam persen dikali rasio harga terhadap harga pertama. Kontribusi dalam poin persentase = 100 × perubahan komponen dibagi indeks pada awal jendela. Kontribusi menjumlah ke return jendela sebelum pembulatan. Pemulihan berarti kembali ke puncak lama pada penutupan.
- Entry timing membeli unit indeks keranjang yang sama pada sesi pertama lalu setiap N sesi sebelum penutupan akhir. Dana dibagi rata di seluruh tanggal pembelian. Kas yang menunggu tidak berbunga. Harga akhir hanya dipakai untuk penilaian.
## Audit kelayakan 14 Desember 2026

Jalankan `node scripts/audit-simulator-history.mjs` dari root proyek untuk memeriksa `.pages-data`, atau `node scripts/audit-simulator-history.mjs dist/office/data` untuk memeriksa build. Keluaran JSON berisi ringkasan dan daftar penolakan per ticker, tanggal, nilai OHLC yang gagal dan alasan. Perintah ini tidak mengubah data publikasi. Setiap riwayat yang diterima juga melewati uji transaksi satu saham tanpa biaya pada open terakhir dan penilaian pada close sesi itu.

Pada snapshot `2026-12-13T10:01:31.508Z`, sebanyak 702 instrumen US dan 795 IDX lolos dari 1.551 riwayat. Cakupan ini mencakup instrumen yang disediakan manifest, termasuk ETF. Ini hasil pemeriksaan mentah. Dengan `--reviewed`, 54 riwayat tersebut dapat dibuka di simulator. Syarat eligibilitas prediksi tetap sama.

| Temuan | Instrumen |
| --- | --- |
| IDX dengan kurang dari 350 sesi lengkap | BACH, BLOG, BUAT, CDIA, CHEK, COIN, EMAS, EMMI, JECX, JELI, MERI, PJHB, PMUI, PRDL, RANS, RLCO, SUPA, WBSA |
| US dengan kurang dari 350 sesi lengkap | AIPO, ANT, BSP, HONA, MDLN, SKHY, SPCX, SUNB, VYLR |
| Close di luar low–high, 30 bar IDX | AMIN, BAYU, BISI, BRNA, BSIM, BTON, BUAH, BUKK, CLAY, DMND, GEMA, GOLD, INAI, INCI, INPC, INPP, JECC, JIHD, JSPT, LFLO, PGJO, PTSP, ROCK, SAFE, TRST, UNSP |
| Open di luar low–high, satu bar US | SHEL, 24 Januari 2023 |

Ambang 350 berasal dari `scripts/select-pages-cutoff.mjs`. Sesi lengkap belum tentu memenuhi seluruh syarat model. BAYU memiliki dua bar yang tidak konsisten dan PGJO empat. Audit ini memeriksa konsistensi internal snapshot. Lihat [hasil pembandingan independen](../simulator-review-2026-12-14.md) untuk pengecualian per tanggal.

## Membandingkan periode kerugian

Di Portfolio stress, pilih panjang riwayat dan Rolling sessions. Loss windows menghitung median dan jumlah hasil negatif dari semua jendela yang tersedia, termasuk yang bertumpang tindih. Untuk panjang N dan horizon H ada N − H + 1 jendela. Ini ringkasan sampel historis yang dipilih setelah kejadian. Frekuensi kerugian tersebut tidak mengukur peluang independen untuk periode mendatang.

Daftar menampilkan hingga tiga kerugian secara berurutan dari yang terbesar. Setelah memilih satu jendela, proses melewati jendela lain yang memakai perubahan harian yang sama. Dua jendela boleh berbagi satu harga penutupan di batas. Jika hasil sama, tanggal lebih awal didahulukan. Pilih baris untuk melihat periode, kontribusi per saham dalam poin persentase, dan tautan replay. Ekspor JSON menyimpan ringkasan di study.distribution.

Gunakan panah kanan dan kiri pada grafik untuk berpindah sesi. Home dan End menuju awal dan akhir bagian grafik yang terlihat. Di mode replay, batas terakhir selalu sesi yang sudah dibuka.

## Ukuran order simulasi

Replay menggunakan jumlah lembar saham. Untuk IDX, asumsi pasar reguler adalah 100 lembar per lot selama seluruh simulasi, sesuai [mekanisme perdagangan BEI](https://www.idx.co.id/en/products-services/trading-hours-and-mechanism/). Ini asumsi tetap tanpa rekonstruksi perubahan aturan historis. Untuk AS, satuannya satu saham. Posisi awal yang sudah dimiliki dinilai saat penutupan tanpa biaya masuk.

Tombol 50% dan Max memakai harga penutupan terakhir yang sudah terlihat. Pembelian memperhitungkan biaya per sisi yang dimasukkan pengguna sebelum membulatkan ke bawah. Harga pembukaan berikutnya bisa membuat kas tidak cukup. Penjualan memakai jumlah lembar yang tersedia. Simulator mempertahankan pemeriksaan volume dan tidak mengeksekusi sebagian. Perhitungan stress dan entry timing tetap memakai unit pecahan.
