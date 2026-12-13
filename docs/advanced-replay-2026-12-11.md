# Backtest model lanjutan US dan IDX

**Keputusan 13 Desember 2026 — Damped AR tetap eksperimental.** Prediksi ini memiliki RMSE lebih rendah daripada prediksi nol di tiga dari empat kelompok utama. Keunggulannya kecil dan tidak selalu stabil. Model tidak menggantikan baseline dan tidak mengubah peringkat studi lama.

## Uji utama

Aturan dan kandidat disimpan sebelum pengujian dalam [protokol](advanced-replay-protocol.md), commit c0a828b. Prediksi dibuat mulai 1 Juli 2026, dengan hasil teramati hingga 11 Desember 2026. Uji utama hanya mencakup saham. Delapan instrumen yang pernah digunakan pada pengembangan sebelumnya dikeluarkan, begitu juga seluruh ETF. Periode ini telah tercakup dalam audit model inti sebelumnya, sehingga hasilnya tetap retrospektif.

| Pasar | Sesi | Saham | Target | RMSE nol | RMSE Damped AR | Penurunan RMSE vs nol | Terburuk bila satu bulan dikeluarkan |
|---|---:|---:|---:|---:|---:|---:|---:|
| AS | 5 | 487 | 10.695 | 0,0603395 | 0,0603274 | +0,0201% | +0,0072% |
| AS | 20 | 486 | 1.952 | 0,1013398 | 0,1013509 | −0,0109% | −0,0181% |
| IDX | 5 | 801 | 18.309 | 0,1016503 | 0,1016326 | +0,0174% | −0,0199% |
| IDX | 20 | 799 | 3.965 | 0,2130450 | 0,2125709 | +0,2225% | +0,1151% |

Penurunan relatif dihitung sebagai 100 × (1 − RMSE model / RMSE baseline). Angka positif berarti galat lebih kecil. Ini adalah ukuran galat prediksi log return, bukan persentase laba. Setiap target mendapat bobot sama. RMSE gabungan lebih peka terhadap galat ekstrem daripada jumlah saham yang membaik.

- **IDX 20 sesi** menunjukkan penurunan terbesar. Secara individual, hanya 390 dari 799 saham membaik, 408 memburuk dan satu seri imbang.
- **IDX 5 sesi** membaik untuk 446 dari 801 saham. Mengeluarkan Juli, November atau Desember secara bergantian menghilangkan keunggulan gabungan.
- **AS 5 sesi** membaik untuk 240 dari 487 saham. Pada **AS 20 sesi**, hanya 229 dari 486 saham membaik. Hasil gabungan AS 20 sesi tetap kalah pada keenam pengujian penghapusan satu bulan.
- Damped AR mengalahkan baseline rata-rata pada keempat kelompok utama. Baseline nol lebih sulit dikalahkan. Syarat untuk penggantian model adalah keunggulan di semua kelompok dan setiap uji penghapusan bulan. Syarat ini tidak terpenuhi.

## Cakupan

Semua 1.551 riwayat dalam publikasi lokal Yahoo Finance diperiksa. Riwayat yang dapat diuji setidaknya pada satu horizon berjumlah 1.504 instrumen, meliputi 1.295 saham dan 209 ETF. Sebanyak 27 instrumen tidak memiliki cutoff model yang memenuhi syarat, dan 20 lainnya belum memiliki cukup target yang telah selesai untuk kedua horizon. Empat instrumen lain hanya bisa diuji pada 5 sesi.

| Kategori | Instrumen 5 sesi | Target 5 sesi | Instrumen 20 sesi | Target 20 sesi |
|---|---:|---:|---:|---:|
| Saham AS | 490 | 19.563 | 489 | 6.402 |
| Saham IDX | 805 | 31.823 | 803 | 10.286 |
| ETF AS | 209 | 8.260 | 208 | 2.798 |

Ada 79.132 pasangan titik prediksi dan target. Dalam sampel lengkap, penurunan RMSE Damped AR terhadap nol untuk saham AS adalah 0,0141% dan 0,0013% pada 5 dan 20 sesi. Untuk IDX angkanya 0,0592% dan 0,0832%. Sampel lengkap ini hanya digunakan untuk deskripsi. Pengecekan calon model mengikuti hasil uji utama.

## Model dan kendali kebocoran

- Mesin membandingkan Zero, Mean, AR1, Ridge, OLS, KNN50, Boosting dan Damped AR. Ini pengujian prediksi return. Model volatilitas, simulasi harga dan valuasi punya sasaran berbeda dan tidak mendapat peringkat di sini.
- Kandidat tunggal memakai 756 log return terakhir yang tersedia, tanpa konstanta. Koefisien AR diperkecil 50% dan dibatasi antara −0,25 dan +0,25. Prediksi diulang hingga horizon terkait lalu dijumlahkan. Parameter sama untuk semua instrumen. Tidak ada pengoptimalan per saham atau penyesuaian sesudah uji.
- Prosedur memakai 200 sesi pemanasan, minimum 252 label pelatihan untuk riwayat di bawah 1.200 observasi dan 756 untuk sisanya. Setiap fit memakai maksimal 756 label yang sudah memiliki hasil pada tanggal prediksi. Maksimal 40 target uji tidak tumpang tindih pada masing-masing seri dan horizon. Jadwal evaluasi ditentukan dari panjang sampel sebagaimana dalam mesin aplikasi.
- Delapan prediksi OLS untuk IDX 20 sesi tidak tersedia karena syarat peringkat matriks. Kolom kosong tidak diisi. Baseline untuk model tersebut dihitung menggunakan tanggal yang sama.
- Python memeriksa kembali identitas sumber, kronologi, target, kedua baseline dan prediksi kandidat pada seluruh 79.132 baris. Tujuh model sebelumnya juga dibandingkan dengan arsip awal pada 416 target dari delapan instrumen. Hasilnya identik.
- Harga penutupan disesuaikan menurut versi saat pengambilan data. Tidak tersedia riwayat revisi untuk setiap tanggal prediksi. Daftar saham mengikuti ketersediaan publikasi, dengan potensi bias seleksi. Target antar saham dapat berkorelasi. Enam bulan kalender, termasuk Desember parsial, tidak cukup untuk menjamin kemampuan di masa depan. Belum ada pengujian prospektif, strategi transaksi, biaya, atau slippage.

## Reproduksi

Dari direktori proyek dengan data .pages-data yang sama, jalankan Node.js dan Python dengan NumPy.

```sh
node scripts/replay-advanced-universe.mjs
python scripts/check-advanced-replay.py
```

Hasil ada di validation/advanced-replay. File coverage.csv mencatat kelayakan dan hash sumber. predictions.csv berisi semua prediksi dan tanggal. scores.csv memisahkan uji utama, sampel lama, saham, ETF, dan seluruh instrumen. per-instrument.csv mencatat skor masing-masing instrumen sepanjang evaluasi. monthly.csv memuat uji per bulan dan penghapusan satu bulan berdasarkan bulan tanggal target.
