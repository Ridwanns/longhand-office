# Akurasi prediksi saham IDX dan AS, 2025–2026

Pada 2026, **Shrinkage** menghasilkan galat terendah di AS untuk kedua horizon. Di IDX, **Damped AR** unggul pada 5 sesi dan **Adaptive** pada 20 sesi. Pemenang RMSE dan MAE sama pada empat kelompok ini. Hanya satu pemenang 2025 yang bertahan di posisi pertama pada 2026. Seluruh hasil bersifat retrospektif.

Buka **Research Lab → Models → Model comparison** dari menu atau melalui `#quant/view/comparison`. Pilih kolom untuk mengurutkan peringkat, angka untuk menyorot model dan nama di legenda untuk mengganti pembanding. Gunakan panah, Home atau End pada grafik. Ekspor CSV memuat seluruh skor per tahun dan bulan, dengan satuan log return desimal dan frekuensi arah dari 0 sampai 1. Di Quant models, hasil Shrinkage untuk satu instrumen mengikuti tanggal audit studi tersebut. Tanggal itu bisa berbeda dari sampel lintas saham.

## Hasil utama

RMSE dan MAE di tabel berupa poin persentase log return. Pembanding Zero memperkirakan harga tetap. Perbaikan relatif adalah 100 × (1 − RMSE model / RMSE Zero). Baris dihitung dari harga penutupan tersesuaikan dengan tanggal target sampai 30 Desember 2026.

| Pasar | Sesi | Saham | Jendela | Tanggal target | RMSE terbaik 2026 | RMSE | MAE | RMSE Zero | Perbaikan | Uji buang satu bulan yang unggul vs Zero |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|
| IDX | 5 | 804 | 8.731 | 11 | Damped AR | 10,3083 | 6,2033 | 10,3202 | 0,12% | 10/11 |
| IDX | 20 | 804 | 8.731 | 11 | Adaptive | 21,0324 | 13,7946 | 21,1410 | 0,51% | 10/10 |
| AS | 5 | 5.610 | 65.535 | 129 | Shrinkage | 10,9136 | 5,7384 | 11,0324 | 1,08% | 12/12 |
| AS | 20 | 5.610 | 65.535 | 129 | Shrinkage | 22,7141 | 12,1545 | 23,7423 | 4,33% | 11/11 |

Untuk AS, Mean inti menempati urutan kedua di kedua horizon. Keunggulan relatif RMSE Shrinkage terhadap Mean hanya 0,23% dan 0,26%. Posisi Shrinkage pada 2025 adalah keempat dan ketiga di AS. Di IDX pada 2026, Shrinkage berada di posisi keempat untuk kedua horizon dan kalah dari Zero. Di IDX 5 sesi, Damped AR mengalahkan Zero pada 5 dari 11 bulan dan keunggulan gabungannya hilang pada satu pengujian penghapusan bulan. Seluruh hasil IDX berbagi hanya 11 tanggal per horizon. Banyak saham dapat terkena guncangan yang sama.

### Memilih model sebelum melihat skor tahun kedua

| Pasar | Sesi | Dipilih dari 2025 | Jendela 2025 | RMSE 2025 | RMSE 2026 model terpilih | Peringkat 2026 |
|---|---:|---|---:|---:|---:|---:|
| IDX | 5 | Damped AR | 8.092 | 9,7439 | 10,3083 | 1 |
| IDX | 20 | Damped AR | 8.090 | 21,3760 | 21,1397 | 2 |
| AS | 5 | Adaptive | 62.632 | 9,6831 | 10,9437 | 3 |
| AS | 20 | Adaptive | 62.632 | 20,7238 | 23,0065 | 6 |

Pilihan ditentukan menurut skor 2025 saja. Estimasi tetap dilatih ulang saat data tersedia pada setiap tanggal awal. Kedua tahun sudah pernah diperiksa dalam penelitian Office. Diperlukan registrasi sebelum sesi mendatang untuk menguji akurasi prospektif. Tidak ada perubahan otomatis pada model bawaan atau isi registrasi versi lama.

### Arah dan peluang naik

| Pasar | Sesi | Model arah terbaik 2026 | Arah benar | Brier Logistic blend | Brier frekuensi | Brier 50% |
|---|---:|---|---:|---:|---:|---:|
| IDX | 5 | Adaptive | 47,26% | 0,244888 | 0,246540 | 0,250000 |
| IDX | 20 | Adaptive | 54,23% | 0,243624 | 0,245890 | 0,250000 |
| AS | 5 | AR(1) inti | 51,83% | 0,249451 | 0,249919 | 0,250000 |
| AS | 20 | Adaptive | 55,02% | 0,246496 | 0,247812 | 0,250000 |

Arah menggunakan tiga kategori turun, datar, naik. Brier dan log loss mengukur peluang kenaikan, dengan harga tetap dihitung sebagai tidak naik. Logistic blend terbaik pada kedua skor peluang di keempat kelompok 2026. Pada 2025, 50% unggul untuk IDX 20 sesi. Galat dan akurasi arah tidak mengukur profit, biaya transaksi atau kelayakan eksekusi.

## Audit

[Protokol tetap](paired-equity-protocol.md) di `b84dfdae3`. Semua 13 taksiran titik dan 3 taksiran peluang memakai target bersama di tiap kelompok. Penutupan awal yang sama untuk 5 dan 20 sesi diambil setiap 20 sesi perdagangan yang tersedia, mundur dari penutupan terakhir tiap tahun. Hanya seperempat blok 5 sesi masuk. Jendela tidak melewati tahun. Peringkat mengacu pada sampel tersebut.

- Snapshot Yahoo 31 Desember 2026 02.27 UTC. Dari 8.230 riwayat, sebanyak 1.296 tidak memiliki cutoff, 215 ETF dikeluarkan dan 305 terlalu pendek. Sebanyak 6.414 saham berlabel EQUITY dari penyedia menghasilkan 289.978 target. Kegagalan rank OLS mengeluarkan 7 jendela 5 sesi dan 9 jendela 20 sesi dari semua model, sehingga jumlah dua horizon bisa sedikit berbeda. Pilot saham lama termasuk. Catatan saham pada saat pengambilan dan penyesuaian historis bisa mengandung bias penyintas dan revisi.
- Pencilan dipertahankan. Pada BULL 14 April 2025, harga naik dari 13,25 ke 62,90 dan koefisien AR(1) tak dibatasi mencapai 5,2027. Proyeksi berulang menghasilkan angka ekstrem untuk kedua AR(1) AS pada 2025. OLS IDX juga ekstrem untuk DEFI 4 September 2025. Skor buruk itu perlu diperhitungkan saat menilai stabilitas model.
- NumPy memeriksa return aktual, tanda kenaikan, horizon dan perhitungan ulang Damped AR serta Shrinkage untuk setiap target. Selisih absolut maksimum terhadap estimasi JavaScript 7,78 × 10⁻¹⁶. SHA-256 CSV lokal dengan 10 worker `abda53ceb34e21c4b9c884e738de6c8d690fa54e401a2fd292cca54e033facdc`. Urutan baris CSV mengikuti partisi worker.
- Replikasi menggunakan Node 24.22.1 dan Python dengan NumPy serta pandas. Simpan snapshot yang sesuai hash protokol di `.pages-data/`. Gunakan opsi `--previous` pada kedua perintah bila snapshot ada di `.pages-data-previous/`. Skrip berhenti bila sidik manifest berbeda. Berkas keluaran publik hanya mengandung agregat.

```sh
node scripts/replay-equities.mjs
python scripts/check-equities.py
node --test tests/equity-pairs.test.mjs
```
