# Adaptive v1 di Research Lab

**Adaptive tetap eksperimental.** Untuk target baru 12–30 Desember 2026, model gabungan menurunkan akar rata-rata kuadrat galat (RMSE) dibanding prediksi harga tetap di empat kelompok saham. Terhadap rata-rata historis, model hanya unggul pada AS 5 sesi dan IDX 20 sesi. Syarat [protokol yang dikunci sebelum evaluasi](adaptive-protocol.md) di `79e6ac5f5` belum terpenuhi.

## Membaca prediksi

Di Research Lab, pilih saham AS atau IDX lalu buka **Models → Quant models → Return forecasts**. Adaptive menggabungkan prediksi tanpa perubahan harga, Damped AR, pembalikan lima sesi, tren dan drift log berbasis volatilitas. Kesalahan yang sudah diketahui pada setiap tanggal prediksi menentukan bobotnya. **Weights and test results** memperlihatkan bobot, jumlah jendela, hasil terhadap dua pembanding dan cakupan rentang empiris 90%. Rentang hanya muncul setelah ada sedikitnya 20 galat terukur dan sebaran positif.

Panel menghitung ulang Adaptive dari harga yang tersimpan, termasuk saat membuka analisis lama. Galat di panel memakai tanggal pengujian yang sama dengan empat model inti pada analisis itu. Versi, nilai, peringkat dan hash hasil inti tetap utuh. Di **Models → Forecast review**, registrasi baru yang memenuhi syarat menyimpan kelima prediksi sebelum sesi berikutnya. Versi pencatatan 1.1.0 dan arsip empat model 1.0.0 dinilai terpisah. Pemulihan cadangan menghitung ulang setiap prediksi sesuai versinya.

## Uji utama

Sebanyak **26.647 pasangan** prediksi dan hasil saham dibandingkan pada tanggal yang sama. Zero memprediksi harga tetap, Mean memakai rata-rata log return harian yang tersedia dikali horizon. Angka RMSE dan MAE di bawah dalam satuan log return desimal. Penurunan relatif dihitung dengan rumus `100 × (1 − RMSE Adaptive / RMSE pembanding)`. Nilai negatif berarti galat Adaptive lebih besar.

| Pasar | Sesi | Saham | Target | Tanggal hasil unik | Adaptive | Zero | Mean | AR(1) | Ridge | Damped AR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| AS | 5 | 5.860 | 17.541 | 9 | 0,139751 | 0,142750 | 0,140252 | 0,140290 | 0,142798 | 0,142719 |
| AS | 20 | 5.830 | 5.830 | 4 | 0,309730 | 0,324914 | 0,308083 | 0,308433 | 0,353712 | 0,325172 |
| IDX | 5 | 824 | 2.460 | 3 | 0,082006 | 0,082662 | 0,081985 | 0,081490 | 0,082449 | 0,082419 |
| IDX | 20 | 816 | 816 | 1 | 0,182504 | 0,187665 | 0,184719 | 0,184808 | 0,186878 | 0,187654 |

| Pasar · sesi | vs Zero | vs Mean | MAE Adaptive | MAE Zero | Arah tepat | Cakupan / rentang teruji |
|---|---:|---:|---:|---:|---:|---:|
| AS · 5 | +2,10% | +0,36% | 0,065867 | 0,066838 | 53,67% | 90,48% / 17.541 |
| AS · 20 | +4,67% | −0,53% | 0,131511 | 0,136157 | 61,84% | 92,01% / 5.610 |
| IDX · 5 | +0,79% | −0,03% | 0,055864 | 0,056410 | 58,01% | 93,78% / 2.460 |
| IDX · 20 | +2,75% | +1,20% | 0,132641 | 0,137073 | 80,27% | 94,39% / 802 |

**Seluruh hasil IDX 20 sesi berakhir pada satu tanggal.** Angka 80,27% sangat dipengaruhi pergerakan pasar bersama. Sebagian jendela dimulai sebelum 11 Desember. Data dipilih berdasarkan tanggal hasil setelah audit lama. Ini evaluasi retrospektif dengan sedikit tanggal independen. Arah memakai tiga tanda dengan ambang nol absolut 10⁻¹².

## Ketahanan sepanjang 2026

Uji deskriptif mencakup **403.550** pasangan saham termasuk uji utama. Kolom terburuk mengeluarkan satu bulan hasil secara bergantian. Setiap target memiliki bobot sama. Pada saham AS, Adaptive mengungguli Mean pada mayoritas instrumen, namun galat yang besar pada sebagian instrumen membuat RMSE gabungan lebih buruk.

| Pasar · sesi | Target | Arah tepat | vs Zero | Terburuk vs Zero | vs Mean | Terburuk vs Mean | Saham unggul vs Mean |
|---|---:|---:|---:|---:|---:|---:|---:|
| AS · 5 | 282.134 | 52,14% | +0,93% | +0,79% | −0,05% | −0,09% | 3.523 / 5.876 |
| AS · 20 | 73.095 | 54,40% | +2,95% | +2,68% | −0,89% | −1,07% | 3.515 / 5.846 |
| IDX · 5 | 38.664 | 50,23% | +0,22% | +0,11% | +0,55% | +0,44% | 590 / 824 |
| IDX · 20 | 9.657 | 54,26% | +0,46% | +0,27% | +1,79% | +1,57% | 569 / 816 |

Cakupan empiris setahun pada urutan yang sama mencapai 88,54%, 90,40%, 89,85% dan 91,39%. Arsip Yahoo adjusted mencerminkan revisi dan daftar instrumen saat pengambilan. Seleksi instrumen, perubahan volatilitas dan ketergantungan antarsaham membatasi generalisasi. Skor mengukur galat prediksi harga. Uji ini tidak mengeksekusi transaksi atau mengukur keuntungan.

## Cakupan dan replikasi

Dari 8.230 riwayat pada snapshot 31 Desember 2026 pukul 02.27 UTC, 1.296 tanpa cutoff model dan 12 tanpa target 2026 yang memenuhi syarat. Sebanyak 6.922 instrumen memberi 417.342 pasangan keseluruhan. Di luar saham utama terdapat 13.300 pasangan ETF dan 492 pasangan pilot. Python menghitung ulang seluruh prediksi dan rentang pilot secara independen dengan toleransi absolut 10⁻¹⁰. Pilot meliputi AAPL, MSFT, NVDA, SPY, ASII, BBCA, BBRI dan TLKM.

| Kelompok terpisah · target baru | Target 5 / 20 sesi | Penurunan RMSE vs Zero 5 / 20 sesi |
|---|---:|---:|
| ETF AS selain pilot | 641 / 213 | +0,88% / +7,05% |
| Pilot AS | 12 / 4 | −0,42% / +11,78% |
| Pilot IDX | 12 / 4 | +0,54% / −3,16% |

Jalankan dari root dengan Node 24.22.1, Python, NumPy, pandas dan snapshot yang cocok dengan [hash protokol](adaptive-protocol.md).

```sh
node scripts/replay-adaptive.mjs
python scripts/check-adaptive.py
```

Replay memakai minimal 350 harga sampai tanggal prediksi. Jendela mundur dari hasil terakhir tiap instrumen dengan langkah sebesar horizon. Jadwal ini berbeda dari panel aplikasi yang mengikuti tanggal pengujian core. SHA-256 keluaran lokal `validation/adaptive/paired.csv` adalah `c477f35aa61a1e688706efc6d2ba6c32e32ed6bf14d6bfc3a40767635e2f5d66`. Data mentah dan hasil per instrumen tetap lokal.
