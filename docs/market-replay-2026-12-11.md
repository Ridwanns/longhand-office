# Audit model Longhand Office

Data penutupan hingga **11 Desember 2026**. Pengujian dijalankan 13 Desember 2026.

## Kesimpulan

Pada empat kelompok pasar dan horizon, prediksi perubahan nol memberi RMSE gabungan terendah di antara empat model inti. Selisih RMSE belum diuji signifikansinya. Hasil ini tidak membuktikan keuntungan yang bisa diperdagangkan.

## Backtest inti

Sumber berupa riwayat Yahoo Finance yang disimpan Office. Dari 1.551 riwayat, 703 instrumen AS dan 821 instrumen IDX memiliki tanggal batas model yang memenuhi persyaratan. Sembilan riwayat AS dan 18 riwayat IDX tanpa tanggal batas yang memenuhi syarat dikeluarkan. Semua hasil memakai penutupan yang disesuaikan. Tidak ada pengisian harga kosong.

Setiap model hanya memakai label yang sudah tersedia pada titik prediksi. Awal evaluasi adalah nilai terbesar antara 220 dan 60% dari jumlah return yang dibulatkan ke bawah. Jendela pelatihan bertambah setiap langkah. Target tidak tumpang tindih dalam satu seri dan horizon. Jumlah prediksi di bawah berlaku per model. RMSE dihitung dari seluruh galat log return kuadrat, dibagi jumlah prediksi, kemudian diambil akarnya. Instrumen dengan lebih banyak tanggal evaluasi mendapat bobot lebih besar.

| Pasar | Sesi | Prediksi | Nol | Rata-rata | AR(1) | Ridge |
|---|---:|---:|---:|---:|---:|---:|
| AS | 5 | 68.727 | 0,051072 | 0,051125 | 0,051121 | 0,051552 |
| AS | 20 | 17.167 | 0,101802 | 0,102251 | 0,102252 | 0,105036 |
| IDX | 5 | 72.434 | 0,103878 | 0,104314 | 0,104212 | 0,106893 |
| IDX | 20 | 17.564 | 0,218877 | 0,222502 | 0,222663 | 0,233068 |

Untuk semua 12.192 kombinasi instrumen, model, dan horizon, skrip menghitung ulang return target dari rasio harga, memeriksa urutan target, lalu menghitung RMSE dan MAE. Python dan NumPy menghitung ulang volatilitas tahunan, drawdown maksimum, VaR dan Expected Shortfall 95% horizon 20 sesi pada 1.524 seri.

## Model lanjutan

Sampel AS terdiri dari AAPL, MSFT, NVDA dan SPY. Sampel IDX terdiri dari ASII, BBCA, BBRI dan TLKM. Pemilihan ini mencakup saham likuid dan satu ETF. Sampel ini tidak mewakili semua emiten.

| Pasar | Sesi | Prediksi per model | RMSE nol | Model dengan RMSE terendah | RMSE terendah |
|---|---:|---:|---:|---|---:|
| AS | 5 | 160 | 0,045260 | Nol | 0,045260 |
| AS | 20 | 52 | 0,088315 | Nol | 0,088315 |
| IDX | 5 | 160 | 0,057413 | Boosting | 0,056569 |
| IDX | 20 | 44 | 0,079623 | Boosting | 0,078857 |

Pada delapan instrumen ini, Python menghitung ulang sepuluh fitur, kuadrat terkecil, Ridge, tetangga terdekat, AR(1), rata-rata, baseline nol, dan boosting. Boosting menggunakan nilai fitur JavaScript yang terlebih dahulu diperiksa terhadap NumPy agar urutan nilai sama tidak berubah. Pemeriksaan juga mencakup persamaan varians GARCH dengan parameter hasil fit, risiko ekor dan skor prediksi. Model inti dan lanjutan punya periode evaluasi berbeda. Perbandingan yang sepadan adalah antar model dalam satu kelompok, pasar dan horizon yang sama.

## Koreksi

- **Expected Shortfall.** Pada 15 riwayat, galat pembulatan di batas VaR membuat beberapa kerugian yang sama masuk kelompok berbeda. Mesin inti versi 1.0.1 menghitung kerugian langsung dari rasio dua harga. Versi lama dipertahankan untuk verifikasi arsip.
- **Hari libur IDX.** Jeda lebih dari sepuluh hari pada tiga pasang tanggal penutupan dan pembukaan kembali yang terverifikasi tidak lagi memotong riwayat. Data lain yang hilang tetap memutus seri. Riwayat BBCA yang memenuhi syarat bertambah dari 406 menjadi 1.200 sesi. Rujukan berupa [pengumuman BEI 2022 yang diberitakan Bisnis](https://market.bisnis.com/read/20220428/7/1528502/besok-bursa-efek-indonesia-bei-libur-lebaran-buka-lagi-9-mei), [kalender KSEI 2024](https://www.ksei.co.id/Announcement/Files/174924_no_peng_0008_dir_ksei_1224_202412201547.pdf) dan [kalender KSEI 2025](https://web.ksei.co.id/files/Pengumuman_Perubahan_Hari_Libur_dan_Cuti_Bersama_PT_KSEI_Tahun_2025.pdf).
- **Perbandingan model.** Skor perbaikan terhadap rata-rata memakai tanggal evaluasi yang sama dengan prediksi yang tersedia pada masing-masing model.

## Cakupan lain dan batasan

Audit aritmetika independen mencakup 355.518 pemeriksaan harga, valuasi otomatis dan jendela grafik, 29.664 pemeriksaan proyeksi makro dalam 12 kasus, serta 12.688 pemeriksaan Atlas atas 14 aset dan 17 keluarga model dari snapshot 30 September 2026. Tidak ada kasus FCFE yang bisa diuji pada publikasi ini. Pemeriksaan Atlas menggunakan hasil tersimpan.

Harga historis mencerminkan penyesuaian saat data diambil. Riwayat revisi pada setiap tanggal prediksi tidak tersedia. Daftar instrumen mengikuti cakupan publikasi terakhir dan dapat mengandung bias seleksi. Backtest mengukur galat prediksi. Belum ada simulasi transaksi, biaya atau slippage untuk strategi berbasis sinyal ini. Angka bersumber dari publikasi yang ada dan tidak diaudit ulang langsung terhadap setiap transaksi bursa.

## Reproduksi

Jalankan dari direktori proyek dengan publikasi yang sama di .pages-data, Node.js dan Python dengan NumPy. Hasil ditulis ke validation/market-replay.

```sh
node scripts/replay-published-models.mjs
node scripts/replay-core-universe.mjs
python scripts/check-market-replay.py
python scripts/audit-independent-finance.py
node scripts/verify-macro-outlook.mjs
python scripts/audit-macro-outlook.py
python scripts/verify-atlas-reference.py
```

File core-universe.csv berisi skor inti. File scores.csv mencakup kedua mesin pada delapan instrumen dengan hash sumber. File risk.json berisi ukuran risiko per instrumen.
