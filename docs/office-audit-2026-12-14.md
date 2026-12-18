# Longhand Office · Pemeriksaan 14 Desember 2026

## Ruang lingkup

Basis Git 55662d1. Pemeriksaan menggunakan snapshot lokal bertanggal 8 Desember 2026, bukan snapshot 13 Desember yang dipakai ASTRA 01. SHA-256 manifest adalah `1d2fd6a7e58241755371c1582e460c326d53b58541f4be00e56535502772a27a`. Data pribadi, data mentah dan output validasi tidak disertakan.

Di [Andra Markets](https://andramarkets.com/tools-map/), pengelompokan kalkulator, pilihan periode dan bobot di Risk and correlation serta kontrol langkah simulator memberi rujukan interaksi. Longhand mempertahankan navigasi dan latar aslinya. Perubahan berpusat pada keterhubungan daftar sumber, grafik dan replay. Perbandingan ini mencakup sampel halaman publik. Tidak ada pengujian akun atau transaksi.

## Sumber dan simulator

Dari 1.549 riwayat, pemeriksaan mentah menerima 702 US dan 785 IDX. Dengan koreksi bersyarat yang telah ada, pemeriksaan menerima 712 US dan 810 IDX. Sembilan riwayat pendek dapat digunakan untuk replay. Pada sesi terakhir BBMD, BRAM dan MORA tidak dapat diperdagangkan karena volume. Tidak ada volume positif di bawah satu lot pada pemeriksaan sesi terakhir.

- Delapan emiten memiliki harga buka di luar rentang pada awal riwayat. AGAR, AGRS, AYLS, BBHI, BRMS, BUKK, FUJI dan ISSP.
- Sembilan belas riwayat pendek kehilangan harga tutup pada 8 Desember. ASPR, BACH, BLOG, CDIA, CHEK, COIN, EMAS, EMMI, JECX, JELI, MERI, PJHB, PMUI, PRDL, PSAT, RANS, RLCO, SUPA dan WBSA.
- Semua tetap ditolak untuk replay pada snapshot ini. Riwayat forecast memiliki syarat tersendiri. Tanggal tidak dimundurkan dan harga tidak diisi dengan perkiraan.
- Pemeriksaan struktur 1.521 instrumen dengan modelCutoff mencakup 1.773.331 bar selesai hingga batas masing-masing. Harga mentah dan disesuaikan positif dan berhingga. Ada 14.392 catatan dividen dan 235 split dalam rentang itu. Tanggal aksi korporasi cocok dengan sesi lokal dan rasio split positif. Verifikasi ini tidak membuktikan nilai vendor benar atau bebas dari revisi. Tidak ada rekonstruksi data point-in-time sebelum setiap aksi korporasi.

## Evaluasi historis

Empat model inti pada 1.521 instrumen, dua horizon, total 12.168 skor. Pada setiap titik evaluasi, label pelatihan berakhir paling lambat pada titik tersebut. Origin maju sejauh horizon dan prediksi memakai log return dari harga disesuaikan. RMSE gabungan dihitung sebagai akar dari rata-rata kuadrat RMSE per instrumen dengan bobot jumlah prediksi. Kolom N menghitung prediksi per model.

| Pasar | Sesi | Instrumen | N | Nol | Rata-rata | AR1 | Ridge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| IDX | 5 | 818 | 72231 | 0.10240269 | 0.10284555 | 0.10272722 | 0.10540679 |
| IDX | 20 | 818 | 17517 | 0.21316730 | 0.21677162 | 0.21646310 | 0.22616072 |
| US | 5 | 703 | 68714 | 0.05336073 | 0.05342206 | 0.05339193 | 0.05389150 |
| US | 20 | 703 | 17164 | 0.10515603 | 0.10562766 | 0.10558629 | 0.10882079 |

Prediksi nol memberi galat terkecil di keempat kelompok. Tidak ada perubahan parameter, promosi model, atau klaim laba. Hasil retrospektif ini dapat terpengaruh seleksi instrumen dan revisi vendor. Model lanjutan dicek pada delapan sampel. Evaluasi ulang seluruh model lanjutan belum dilakukan.

Pemeriksaan NumPy terpisah mencakup volatilitas, drawdown, VaR dan expected shortfall untuk seluruh 1.521 riwayat. Pemeriksaan kedua menghitung median, jumlah kerugian, drawdown, tiga periode rugi, serta jumlah kontribusi memakai AAPL/MSFT dan BBCA/BBRI berbobot 70/30 pada lima panjang riwayat dan empat horizon. Keempat puluh kombinasi cocok.

## Reproduksi dari akar proyek

Gunakan direktori data yang sesuai pada mesin pengembangan. Perintah replay menghasilkan artefak lokal di validation. Python memerlukan NumPy untuk pemeriksaan model.

```sh
node --test tests/*.test.mjs
node scripts/build-pages.mjs
node scripts/audit-simulator-history.mjs
node scripts/audit-simulator-history.mjs --reviewed dist/office/data
node scripts/replay-published-models.mjs
node scripts/replay-core-universe.mjs
python scripts/check-market-replay.py
```

Untuk uji browser, sajikan dist pada port 4175 dan jalankan ekspor run(page, base) dengan base http://127.0.0.1:4175/office/. Command Center menolak seri dengan penutupan berusia tujuh hari atau lebih. Pertahankan batas tersebut dan gunakan publikasi baru saat memeriksa grafik perbandingan.
