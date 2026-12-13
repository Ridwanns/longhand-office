# Audit simulator US dan IDX · 14 Desember 2026

Snapshot Yahoo Finance 13 Desember 2026 10.01 UTC, penutupan terakhir 11 Desember. Sasaran audit adalah 31 bar penyebab penolakan pada 27 riwayat panjang dan seluruh 5.306 bar pada 27 riwayat pendek. Data pembanding diambil pada 14 Desember. Kolom harga menggunakan mata uang pencatatan, tanpa dividen. Harga dibandingkan pada tanggal bursa yang sama dengan toleransi setengah sen ditambah 0,00001 untuk representasi desimal di AS. Harga IDX integer dibandingkan langsung. Pada rentang historis setelah split, pembanding memakai skala saham yang sama.

**Hasil.** Sebanyak 5.278 dari 5.306 tanggal pendek memiliki pembanding OHLC. Sebanyak 28 tanggal lainnya bervolume nol. Ada 44 bar yang mendapat koreksi simulator pada 36 instrumen, terdiri dari 30 rentang IDX lama, satu open SHEL, 12 open IDX baru termasuk dua perubahan high, serta satu bar SPCX. Semua 54 riwayat bisa dibuka. Tidak setiap sesi dapat dipakai untuk eksekusi. Ini pemeriksaan pada tanggal yang dijelaskan di sini, bukan verifikasi independen seluruh arsip 1.551 instrumen.

## Cara reproduksi

Jalankan `node scripts/audit-simulator-history.mjs` untuk laporan mentah, lalu `node scripts/audit-simulator-history.mjs --reviewed` untuk memeriksa hasil setelah koreksi. Tambahkan direktori `dist/office/data` jika memakai build. Kedua perintah bersifat offline dan tidak mengunduh ulang pembanding. Kueri eksternal di bawah dapat berubah. Definisi data semula dan perubahan yang diperbolehkan ada di [simulator-evidence.js](../simulator-evidence.js). Semua koreksi terikat pada pasar, simbol, tanggal, harga semula dan skala split yang relevan. Perubahan vendor yang tidak cocok membatalkan penerapan aturan itu. Periksa kembali sebelum menambah aturan baru.

Hanya simulator yang memakai koreksi tersebut. File publikasi Yahoo, data adjusted, studi tersimpan, model, dan baseline tidak ditulis ulang. Syarat 350 observasi untuk prediksi tetap berlaku. Riwayat pendek hanya dipakai untuk replay dan studi deskriptif bila metadata lengkap dan tanggal akhir dapat diverifikasi. Periode tidak dipanjangkan. Replay menampilkan koreksi setelah sesi terkait terbuka dan menyertakannya dalam ekspor. Bar terbaru tanpa volume positif gagal dieksekusi pada AMAG, BTON, DCII, MAPB dan VOKS pada snapshot ini.

## AS

- [Nasdaq SHEL](https://api.nasdaq.com/api/quote/SHEL/historical?assetclass=stocks&fromdate=2023-01-01&limit=5000) dan [FT New York](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F01%2F24&endDate=2023%2F01%2F24&symbol=703636060) memberikan open 56,26 pada 24 Januari 2023, menggantikan 51,26 yang lebih rendah dari low. High 58,40, low 56,26 dan close 57,99 konsisten.
- [Nasdaq SPCX](https://api.nasdaq.com/api/quote/SPCX/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) dan [StatMuse](https://www.statmuse.com/money/ask/spacex-stock-price-june-2026) pada 16 Juni 2026 mendukung low 195,13, close 201,80 dan volume 322.149.300. Volume lama 195.401.600. Harga penutupan yang dikoreksi tidak dipasangkan dengan adjusted close sebelumnya.
- Pada 2–4 Maret 2026, data SUNB di [Quiver Quantitative](https://www.quiverquant.com/stock/SUNB/historical-prices/) dan [FiRe](https://fire.bothub.chat/en/ticker/us/SUNB/history?p=1y) mendukung OHLC Yahoo. Riwayat tambahan Nasdaq di luar tanggal lokal tidak disambungkan.

## Riwayat pendek per instrumen

Pembanding utama tabel pertama adalah Nasdaq untuk AS dan [Stock Analysis yang menampilkan S&P Global](https://stockanalysis.com/quote/idx/BACH/history/) untuk IDX. BUAT diperiksa melalui [INKRAH](https://inkrah.com/companies/id/stock/idx/buat-bumi-atsiri-prima-tbk) untuk 9 Desember dan [Investing.com](https://id.investing.com/equities/pt-bumi-atsiri-prima-tbk-historical-data) untuk 10–11 Desember. Untuk CDIA, COIN dan SUPA, cek tambahan tersedia melalui [CDIA](https://id.investing.com/equities/chandra-daya-investasi-tbk-pt-historical-data), [COIN](https://id.investing.com/equities/indokripto-koin-semesta-tbk-pt-historical-data) dan [SUPA](https://id.investing.com/equities/super-bank-indonesia-tbk-pt-historical-data). Penyedia dapat berbagi sumber hulu.

| Instrumen | Lokal | Rentang pembanding yang beririsan | Tanggal sama | OHLC cocok | Selisih |
| --- | ---: | --- | ---: | ---: | ---: |
| [IDX-BACH](https://stockanalysis.com/quote/idx/BACH/history/) | 111 | 2026-07-08 → 2026-12-11 | 111 | 111 | 0 |
| [IDX-BLOG](https://stockanalysis.com/quote/idx/BLOG/history/) | 348 | 2026-06-11 → 2026-12-11 | 129 | 127 | 2 |
| [IDX-BUAT](https://id.investing.com/equities/pt-bumi-atsiri-prima-tbk-historical-data) | 3 | 2026-12-09 → 2026-12-11 | 3 | 3 | 0 |
| [IDX-CDIA](https://stockanalysis.com/quote/idx/CDIA/history/) | 349 | 2026-06-11 → 2026-12-11 | 129 | 127 | 2 |
| [IDX-CHEK](https://stockanalysis.com/quote/idx/CHEK/history/) | 348 | 2026-06-11 → 2026-12-11 | 129 | 127 | 2 |
| [IDX-COIN](https://stockanalysis.com/quote/idx/COIN/history/) | 349 | 2026-06-11 → 2026-12-11 | 129 | 127 | 2 |
| [IDX-EMAS](https://stockanalysis.com/quote/idx/EMAS/history/) | 297 | 2026-06-11 → 2026-12-11 | 129 | 128 | 1 |
| [IDX-EMMI](https://stockanalysis.com/quote/idx/EMMI/history/) | 111 | 2026-07-08 → 2026-12-11 | 111 | 109 | 2 |
| [IDX-JECX](https://stockanalysis.com/quote/idx/JECX/history/) | 112 | 2026-07-07 → 2026-12-11 | 112 | 112 | 0 |
| [IDX-JELI](https://stockanalysis.com/quote/idx/JELI/history/) | 112 | 2026-07-07 → 2026-12-11 | 112 | 111 | 1 |
| [IDX-MERI](https://stockanalysis.com/quote/idx/MERI/history/) | 348 | 2026-06-11 → 2026-12-11 | 129 | 128 | 1 |
| [IDX-PJHB](https://stockanalysis.com/quote/idx/PJHB/history/) | 265 | 2026-06-11 → 2026-12-11 | 129 | 129 | 0 |
| [IDX-PMUI](https://stockanalysis.com/quote/idx/PMUI/history/) | 348 | 2026-06-11 → 2026-12-11 | 129 | 129 | 0 |
| [IDX-PRDL](https://stockanalysis.com/quote/idx/PRDL/history/) | 110 | 2026-07-09 → 2026-12-11 | 110 | 110 | 0 |
| [IDX-RANS](https://stockanalysis.com/quote/idx/RANS/history/) | 109 | 2026-07-10 → 2026-12-11 | 109 | 109 | 0 |
| [IDX-RLCO](https://stockanalysis.com/quote/idx/RLCO/history/) | 243 | 2026-06-11 → 2026-12-11 | 129 | 129 | 0 |
| [IDX-SUPA](https://stockanalysis.com/quote/idx/SUPA/history/) | 236 | 2026-06-11 → 2026-12-11 | 129 | 128 | 1 |
| [IDX-WBSA](https://stockanalysis.com/quote/idx/WBSA/history/) | 167 | 2026-06-11 → 2026-12-11 | 129 | 129 | 0 |
| [US-AIPO](https://api.nasdaq.com/api/quote/AIPO/historical?assetclass=etf&fromdate=2025-01-01&limit=5000) | 349 | 2025-07-25 → 2026-12-11 | 349 | 349 | 0 |
| [US-ANT](https://api.nasdaq.com/api/quote/ANT/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 16 | 2026-11-19 → 2026-12-11 | 16 | 16 | 0 |
| [US-BSP](https://api.nasdaq.com/api/quote/BSP/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 115 | 2026-07-01 → 2026-12-11 | 115 | 115 | 0 |
| [US-HONA](https://api.nasdaq.com/api/quote/HONA/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 126 | 2026-06-15 → 2026-12-11 | 126 | 126 | 0 |
| [US-MDLN](https://api.nasdaq.com/api/quote/MDLN/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 248 | 2025-12-17 → 2026-12-11 | 248 | 248 | 0 |
| [US-SKHY](https://api.nasdaq.com/api/quote/SKHY/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 109 | 2026-07-10 → 2026-12-11 | 109 | 109 | 0 |
| [US-SPCX](https://api.nasdaq.com/api/quote/SPCX/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 127 | 2026-06-12 → 2026-12-11 | 127 | 126 | 1 |
| [US-SUNB](https://api.nasdaq.com/api/quote/SUNB/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 199 | 2026-03-02 → 2026-12-11 | 199 | 196 | 3 |
| [US-VYLR](https://api.nasdaq.com/api/quote/VYLR/historical?assetclass=stocks&fromdate=2025-01-01&limit=5000) | 51 | 2026-10-01 → 2026-12-11 | 51 | 51 | 0 |

## Cek kedua untuk seluruh rentang pendek IDX

Seluruh tanggal lokal dicari kembali di [Financial Times](https://markets.ft.com/data/equities/tearsheet/historical?s=BLOG:JKT). Tautan tabel menyimpan ID instrumen serta batas tanggal kueri. Selisih dibandingkan terhadap harga lokal sebelum koreksi. Kolom terakhir tidak dimasukkan sebagai bar yang cocok.

| Ticker | Lokal | OHLC cocok | OHLC berbeda | Tanpa bar FT |
| --- | ---: | ---: | ---: | ---: |
| [BACH](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F08&endDate=2026%2F12%2F11&symbol=1091457355) | 111 | 111 | 0 | 0 |
| [BLOG](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F10&endDate=2026%2F12%2F11&symbol=997567711) | 348 | 346 | 2 | 0 |
| [BUAT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F16&endDate=2026%2F12%2F11&symbol=1135539690) | 3 | 3 | 0 | 0 |
| [CDIA](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F09&endDate=2026%2F12%2F11&symbol=998046865) | 349 | 345 | 1 | 3 |
| [CHEK](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F10&endDate=2026%2F12%2F11&symbol=998212026) | 348 | 346 | 2 | 0 |
| [COIN](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F09&endDate=2026%2F12%2F11&symbol=997578877) | 349 | 340 | 2 | 7 |
| [EMAS](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F09%2F23&endDate=2026%2F12%2F11&symbol=1013973328) | 297 | 296 | 1 | 0 |
| [EMMI](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F08&endDate=2026%2F12%2F11&symbol=1091440014) | 111 | 109 | 2 | 0 |
| [JECX](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F07&endDate=2026%2F12%2F11&symbol=1091438928) | 112 | 112 | 0 | 0 |
| [JELI](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F07&endDate=2026%2F12%2F11&symbol=1090733205) | 112 | 111 | 1 | 0 |
| [MERI](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F10&endDate=2026%2F12%2F11&symbol=998504340) | 348 | 346 | 1 | 1 |
| [PJHB](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F11%2F06&endDate=2026%2F12%2F11&symbol=1026682580) | 265 | 265 | 0 | 0 |
| [PMUI](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F07%2F10&endDate=2026%2F12%2F11&symbol=998510745) | 348 | 348 | 0 | 0 |
| [PRDL](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F09&endDate=2026%2F12%2F11&symbol=1091984151) | 110 | 110 | 0 | 0 |
| [RANS](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F07%2F10&endDate=2026%2F12%2F11&symbol=1092299647) | 109 | 109 | 0 | 0 |
| [RLCO](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F12%2F08&endDate=2026%2F12%2F11&symbol=1034672340) | 243 | 233 | 0 | 10 |
| [SUPA](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2025%2F12%2F17&endDate=2026%2F12%2F11&symbol=1037596817) | 236 | 236 | 0 | 0 |
| [WBSA](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2026%2F04%2F10&endDate=2026%2F12%2F11&symbol=1066672623) | 167 | 160 | 0 | 7 |

Semua tanggal di bawah memiliki volume nol pada snapshot lokal. Tidak ada harga baru yang diisikan. Simulator tetap menampilkan penutupan terbitan untuk penilaian, dengan transaksi baru diblokir.

- **CDIA** · 2025-07-17, 2025-07-23, 2025-07-24
- **COIN** · 2025-07-17, 2025-07-22, 2025-07-23, 2025-08-26, 2025-08-27, 2025-08-28, 2025-08-29
- **MERI** · 2025-07-18
- **RLCO** · 2025-12-16, 2025-12-22, 2025-12-23, 2026-01-21, 2026-01-22, 2026-01-23, 2026-01-26, 2026-01-27, 2026-01-28, 2026-01-29
- **WBSA** · 2026-04-20, 2026-04-24, 2026-04-27, 2026-04-28, 2026-04-29, 2026-04-30, 2026-05-04

## Selisih pada tanggal yang sama

| Kode | Tanggal | Kolom · Yahoo / pembanding | Keputusan |
| --- | --- | --- | --- |
| IDX-BLOG | 2026-07-17 | open 368 / 370, high 368 / 370 | FT + S&P Global |
| IDX-BLOG | 2026-09-02 | open 380 / 382 | FT + S&P Global |
| IDX-CDIA | 2026-11-26 | open 378 / 376 | FT + Investing.com + S&P Global |
| IDX-CDIA | 2026-12-11 | open 356 / 354, rawClose 350 / 354 | Yahoo + FT + Investing.com |
| IDX-CHEK | 2026-07-17 | open 132 / 131 | FT + S&P Global |
| IDX-CHEK | 2026-09-02 | open 134 / 133 | FT + S&P Global |
| IDX-COIN | 2026-09-02 | open 835 / 830 | FT + S&P Global |
| IDX-COIN | 2026-11-26 | open 354 / 352 | FT + S&P Global |
| IDX-EMAS | 2026-07-17 | open 5700 / 5725 | FT + S&P Global |
| IDX-EMMI | 2026-07-17 | open 462 / 464, high 462 / 464 | FT + S&P Global |
| IDX-EMMI | 2026-09-02 | open 344 / 346 | FT + S&P Global |
| IDX-JELI | 2026-09-02 | open 600 / 595 | FT + S&P Global |
| IDX-MERI | 2026-09-02 | open 122 / 123 | FT + S&P Global |
| IDX-SUPA | 2026-12-11 | open 460 / 458, low 434 / 444, rawClose 434 / 446 | Yahoo + FT + Investing.com |
| US-SPCX | 2026-06-16 | low 199.98 / 195.13, rawClose 211.39 / 201.8 | Nasdaq |
| US-SUNB | 2026-03-02 | open 73 / 68, high 74.45 / 70.02, low 71.51 / 68, rawClose 73.79 / 70.01 | Yahoo + Quiver Quantitative dan FiRe |
| US-SUNB | 2026-03-03 | open 70.27 / 70.01, high 73.9 / 70.01, low 68.67 / 70.01, rawClose 73.1 / 70.01 | Yahoo + Quiver Quantitative dan FiRe |
| US-SUNB | 2026-03-04 | open 72.75 / 70.01, high 76.37 / 70.01, low 71.97 / 70.01, rawClose 75.26 / 70.01 | Yahoo + Quiver Quantitative dan FiRe |

## Rentang harga IDX yang dikoreksi

| Kode | Tanggal | Kolom | Yahoo | High / low / close arsip IDX | Rasio | Nilai simulator |
| --- | --- | --- | --- | --- | --- | --- |
| [IDX-AMIN](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/AMIN.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=93631571) | 2022-12-30 | low | 106 | 108 / 105 / 105 | 1:1 | 105 |
| [IDX-BAYU](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BAYU.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F01%2F02&endDate=2023%2F02%2F15&symbol=57790) | 2023-01-02 | high | 1000 | 1050 / 980 / 1050 | 1:1 | 1050 |
| [IDX-BAYU](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BAYU.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F01%2F02&endDate=2023%2F02%2F15&symbol=57790) | 2023-02-15 | high | 970 | 980 / 950 / 980 | 1:1 | 980 |
| [IDX-BISI](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BISI.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=7571753) | 2022-12-30 | high | 1590 | 1600 / 1560 / 1600 | 1:1 | 1600 |
| [IDX-BRNA](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BRNA.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F02%2F15&endDate=2023%2F02%2F15&symbol=65917) | 2023-02-15 | high | 945 | 955 / 900 / 955 | 1:1 | 955 |
| [IDX-BSIM](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BSIM.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=28153391) | 2022-12-30 | low | 855 | 870 / 845 / 845 | 1:1 | 845 |
| [IDX-BTON](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BTON.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=67023) | 2022-12-30 | high | 420 | 432 / 410 / 432 | 1:1 | 432 |
| [IDX-BUAH](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BUAH.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=745215002) | 2022-12-30 | high | 442.5 | 890 / 880 / 890 | 2:1 | 445 |
| [IDX-BUKK](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/BUKK.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=5337289) | 2022-12-30 | high | 1185 | 1200 / 1150 / 1200 | 1:1 | 1200 |
| [IDX-CLAY](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/CLAY.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=512053477) | 2022-12-30 | high | 625 | 720 / 560 / 720 | 1:1 | 720 |
| [IDX-DMND](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/DMND.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F02%2F07&endDate=2023%2F02%2F07&symbol=571167963) | 2023-02-07 | high | 800 | 810 / 795 / 810 | 1:1 | 810 |
| [IDX-GEMA](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/GEMA.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F05&endDate=2022%2F12%2F05&symbol=137083) | 2022-12-05 | high | 266 | 280 / 262 / 280 | 1:1 | 280 |
| [IDX-GOLD](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/GOLD.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=25157558) | 2022-12-30 | high | 318 | 320 / 316 / 320 | 1:1 | 320 |
| [IDX-INAI](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/INAI.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=166344) | 2022-12-30 | high | 258 | 264 / 246 / 264 | 1:1 | 264 |
| [IDX-INCI](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/INCI.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F02%2F07&endDate=2023%2F02%2F07&symbol=166431) | 2023-02-07 | high | 632.77777 | 675 / 660 / 675 | 18:17 | 637.5 |
| [IDX-INPC](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/INPC.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=167200) | 2022-12-30 | low | 72 | 74 / 71 / 71 | 1:1 | 71 |
| [IDX-INPP](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/INPP.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=2022036) | 2022-12-30 | high | 428 | 446 / 400 / 446 | 1:1 | 446 |
| [IDX-JECC](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/JECC.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=172812) | 2022-12-30 | high | 980 | 4940 / 4890 / 4940 | 5:1 | 988 |
| [IDX-JIHD](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/JIHD.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F30&endDate=2022%2F12%2F30&symbol=173437) | 2022-12-30 | high | 350 | 352 / 348 / 352 | 1:1 | 352 |
| [IDX-JSPT](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/JSPT.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F02%2F22&endDate=2023%2F02%2F22&symbol=175006) | 2023-02-22 | high | 840 | 860 / 830 / 860 | 1:1 | 860 |
| [IDX-LFLO](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/LFLO.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F08%2F29&endDate=2022%2F08%2F29&symbol=651781600) | 2022-08-29 | high | 69 | 70 / 69 / 70 | 1:1 | 70 |
| [IDX-PGJO](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/PGJO.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F28&endDate=2023%2F03%2F24&symbol=569558046) | 2022-12-28 | high | 79 | 80 / 78 / 80 | 1:1 | 80 |
| [IDX-PGJO](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/PGJO.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F28&endDate=2023%2F03%2F24&symbol=569558046) | 2023-02-22 | high | 70 | 72 / 70 / 72 | 1:1 | 72 |
| [IDX-PGJO](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/PGJO.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F28&endDate=2023%2F03%2F24&symbol=569558046) | 2023-02-24 | high | 70 | 71 / 69 / 71 | 1:1 | 71 |
| [IDX-PGJO](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/PGJO.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F28&endDate=2023%2F03%2F24&symbol=569558046) | 2023-03-24 | high | 70 | 71 / 70 / 71 | 1:1 | 71 |
| [IDX-PTSP](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/PTSP.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F01%2F11&endDate=2023%2F01%2F11&symbol=235567) | 2023-01-11 | low | 3380 | 3380 / 3310 / 3310 | 1:1 | 3310 |
| [IDX-ROCK](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/ROCK.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F08%2F29&endDate=2022%2F08%2F29&symbol=616692902) | 2022-08-29 | high | 432 | 440 / 432 / 440 | 1:1 | 440 |
| [IDX-SAFE](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/SAFE.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F12%2F05&endDate=2022%2F12%2F05&symbol=247250) | 2022-12-05 | high | 200 | 202 / 199 / 202 | 1:1 | 202 |
| [IDX-TRST](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/TRST.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2022%2F06%2F29&endDate=2022%2F06%2F29&symbol=272341) | 2022-06-29 | high | 725 | 735 / 715 / 735 | 1:1 | 735 |
| [IDX-UNSP](https://github.com/Pholenk/IDX-Dataset/blob/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b/dataset/stocks/csv/UNSP.csv) · [FT](https://markets.ft.com/data/equities/ajax/get-historical-prices?startDate=2023%2F01%2F02&endDate=2023%2F01%2F02&symbol=277345) | 2023-01-02 | low | 131 | 134 / 129 / 129 | 1:1 | 129 |

Tautan per ticker mengarah ke [arsip oleh Pholenk](https://github.com/Pholenk/IDX-Dataset/tree/9bb3b26bd28ab46bc2f3e74a7c03805ce053301b), data turunan ringkasan Bursa Efek Indonesia, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Arsip ini adalah salinan pihak ketiga. Kolom open nol di arsip tidak dipakai. Angka koreksi dicek lagi terhadap OHLC FT untuk setiap tanggal. BUAH, INCI dan JECC dibandingkan berdasarkan rasio split pada metadata. Volume arsip IDX tidak menggantikan volume Yahoo, karena lingkup transaksinya tidak dipastikan sama.
