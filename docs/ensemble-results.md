# Ensemble saham · hasil 1 Januari 2027

**Pertahankan pemenang lama sebagai pembanding RMSE.** Di empat kelompok 2026, belum ada bukti untuk menggantinya dengan satu ensemble. Hasil terbaik model gabungan ada pada galat absolut AS 20 sesi. Pada horizon itu MAE Ensemble 12,1396 mengungguli Shrinkage 12,1545. RMSE masih lebih tinggi, sehingga keunggulan MAE tidak cukup untuk menyimpulkan bahwa kesalahan besar lebih terkendali.

Buka **Research Lab → Models → Model comparison** atau `#quant/view/comparison`. Tabel ringkas memuat empat peringkat teratas, pemenang tiap kolom, Ensemble, model yang dipilih dan pembandingnya. **Show all 16 models** membuka seluruh peringkat return. Bulan tanpa pasangan uji ditandai sebagai kosong.

Buka **Compare Ensemble across markets** untuk memilih pemenang dari 13 model awal, Equal mix, Stack atau Zero. Pada RMSE dan MAE, angka positif berarti galat lebih rendah. Pada Direction, selisih dalam poin persentase. Pilih kelompok untuk melihat grafik bulanan. **Weights and stability** memuat bobot, koreksi dan uji tanggal alternatif terhadap pemenang RMSE lama. **Method, sample and limits** menyediakan 192 set koefisien Ensemble dan Stack. CSV utama memuat 5.184 baris skor.

## Evaluasi utama

[Prapenetapan](ensemble-protocol.md) pada commit `283e7c0c2` sebelum menghitung hasil gabungan. Data Yahoo adjusted diambil 31 Desember 2026 pukul 02.27 UTC, penutupan hingga 30 Desember 2026. [Audit pasangan asli](paired-equity-results.md) memeriksa 8.230 riwayat. Di sini 6.414 saham menyumbangkan 289.978 target yang sama, termasuk pencilan. Data kedua tahun pernah dilihat saat memilih komponen. Ini simulasi historis dengan pelatihan bergulir, tanpa holdout prospektif.

RMSE dalam poin persentase log return. Peringkat dari 16 model return. Perbaikan = 100 × (1 − RMSE Ensemble / RMSE pemenang lama). Batas dua desimal di kolom rentang berpotensi menutupi perbedaan sangat kecil, maka angka dilaporkan lebih rinci.

| 2026 | Jendela | Pemimpin lama | RMSE lama | Ensemble | Peringkat | Perbaikan | Rentang blok 95% |
|---|---:|---|---:|---:|---:|---:|---:|
| IDX 5 | 8.731 | Damped AR | 10,3083 | 10,3347 | 7 | −0,2557% | −0,5504% s.d. +0,1225% |
| IDX 20 | 8.731 | Adaptive | 21,0324 | 21,4627 | 9 | −2,0458% | −3,6705% s.d. +0,1247% |
| AS 5 | 65.535 | Shrinkage | 10,9136 | 10,9139 | 2 | −0,0028% | −0,1591% s.d. +0,1155% |
| AS 20 | 65.535 | Shrinkage | 22,7141 | 22,8120 | 4 | −0,4311% | −0,7930% s.d. −0,0026% |

Sampel ulang 5.000 kali memakai blok melingkar dua bulan, seluruh saham yang sama dalam setiap bulan, pembanding tetap dan tanpa refit. Ada 10–12 bulan teramati per kelompok dan hanya 11 tanggal target per horizon IDX. Rentang ini menggambarkan kepekaan terhadap guncangan bersama. Seleksi model, revisi harga dan bias penyintas membatasi interpretasi statistik.

| 2026 | Equal mix | Stack | Ensemble | MAE Ensemble | Arah benar | Menang bulanan vs pemimpin lama | Menang saat satu bulan dibuang |
|---|---:|---:|---:|---:|---:|---:|---:|
| IDX 5 | 10,3153 | 10,3090 | 10,3347 | 6,2158 | 45,62% | 6/11 | 0/11 |
| IDX 20 | 21,0899 | 21,1304 | 21,4627 | 14,1034 | 42,95% | 4/10 | 0/10 |
| AS 5 | 10,9486 | 10,9266 | 10,9139 | 5,7387 | 50,26% | 6/12 | 6/12 |
| AS 20 | 23,0532 | 22,8916 | 22,8120 | 12,1396 | 54,12% | 4/11 | 0/11 |

Equal mix memberi bobot sama. Stack mempelajari bobot tanpa koreksi. Ensemble memperkirakan bobot dan koreksi secara bersama. Selisih Stack dan Ensemble mencakup perubahan bobot akibat kalibrasi. Di IDX 20, model memberi 90% kepada Damped AR, dengan 5% masing-masing kepada Adaptive dan Shrinkage. Koreksi rata-rata +0,8942 poin log menyertai kemunduran RMSE terhadap Stack. Di AS 20, bobot rata-rata 5,94%, 79,61% dan 14,45% dengan koreksi −0,4085 poin log. Di sini RMSE lebih rendah dari Stack. Pada AS 5, setengah penalti akan membalik peringkat dengan selisih kecil. Versi utama tetap memakai λ = 1/12 di semua pasar dan horizon.

## Perubahan tahun dan tanggal

| Kelompok | Pemenang awal 2025 | RMSE awal 2025 | RMSE Ensemble 2025 | Perbaikan Ensemble 2026 vs pilihan 2025 |
|---|---|---:|---:|---:|
| IDX 5 | Damped AR | 9,7439 | 9,7288 | −0,2557% |
| IDX 20 | Damped AR | 21,3760 | 21,2910 | −1,5279% |
| AS 5 | Adaptive | 9,6831 | 9,6865 | +0,2717% |
| AS 20 | Adaptive | 20,7238 | 20,7365 | +0,8453% |

Uji eksploratif tambahan ditetapkan di `5c26c7716` sesudah hasil utama. Koefisien dibekukan. Origin 5 sesi digeser +5, +10 dan +15 sesi. Origin 20 sesi digeser +10 sesi. Target harus selesai dalam tahun yang sama. Tanpa filter rank OLS, ada 567.513 jendela tambahan dengan periode yang dapat tumpang tindih. Angka ini tidak ditambahkan ke total utama. Pembanding tetap pemimpin awal pada tahun yang sama.

| Kelompok | Tambahan 2025 | Perbaikan 2025 | Tambahan 2026 | Perbaikan 2026 |
|---|---:|---:|---:|---:|
| IDX 5 | 24.297 | −0,0526% | 26.193 | +0,1011% |
| IDX 20 | 7.334 | +0,3280% | 7.927 | −1,8437% |
| AS 5 | 187.896 | +0,0273% | 196.605 | +0,0374% |
| AS 20 | 57.336 | −0,0807% | 59.925 | −0,3868% |

Pada kedua pasar, tanda perbaikan 5 sesi tahun 2026 berganti saat tanggal awal bergeser. Selisih 20 sesi tetap negatif. Sebelum mengganti model, bekukan aturan dan nilai pada sesi baru yang belum digunakan. Galat prediksi tidak mengukur keuntungan perdagangan.

## Replikasi dan pemeriksaan

Gunakan Node 24.22.1 dan Python 3.12 dengan NumPy, pandas dan SciPy. Siapkan snapshot dan CSV 10 worker sesuai hash [audit asli](paired-equity-results.md) di `validation/paired-equities/pairs.csv`. Data pasar mentah dan hasil per saham tetap lokal. Argumen direktori pada dua perintah input dapat diganti dengan direktori snapshot yang cocok.

```sh
node scripts/ensemble-inputs.mjs .pages-data
python scripts/replay-ensemble.py
node scripts/ensemble-inputs.mjs .pages-data --shift
node scripts/check-ensemble.mjs --shift
python tests/ensemble-fit.py
node --test tests/ensemble.test.mjs tests/equity-pairs.test.mjs
```

Semua prediksi awal dan target cocok persis. Estimasi 96 bulan-bursa-horizon diperiksa lewat syarat optimalitas pada titik ekstrem dan SciPy SLSQP. Replikasi tiga kombinasi dengan koefisien ekspor di JavaScript memiliki selisih absolut maksimum 2,23 × 10⁻¹⁶ setelah pembulatan ke atas. Estimasi per saham berlaku untuk ekuitas adjusted dengan bulan asal 2025–2026 saja. Koefisien berasal dari bulan awal prediksi. Rata-rata di matriks ditimbang menurut banyaknya jendela yang dinilai. Catatan prospektif, estimasi tersimpan dan default tidak diubah.
