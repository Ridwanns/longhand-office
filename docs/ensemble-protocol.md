# Protokol Ensemble v1 · 1 Januari 2027

Ditetapkan sebelum menghitung skor gabungan. Ini studi retrospektif. Tiga komponen dipilih setelah melihat pemenang 2026. Kedua tahun sudah pernah dianalisis. Tidak ada pemilihan ulang versi menurut skor, pergantian default atau perubahan hasil tersimpan.

## Sampel dan pembanding

Gunakan [protokol pasangan](paired-equity-protocol.md) dan snapshot yang sama persis. Verifikasi hash manifest dan CSV lokal sepuluh worker di [audit awal](paired-equity-results.md). Bekukan daftar pasangan, target, semua skor lama dan penanganan pencilan. Hitung ulang input Damped AR, Adaptive dan Shrinkage dari harga pada setiap awal uji. Hentikan proses pada selisih, data hilang atau duplikasi. Tambahkan tiga prediksi log return berikut untuk kedua bursa dan horizon.

1. **Equal mix**. Rata-rata tiga prediksi, sebagai kontrol kompleksitas.
2. **Stack**. Kombinasi konveks teratur tanpa koreksi, sebagai uji kontribusi kalibrasi.
3. **Ensemble**. Kandidat utama. Kombinasi konveks teratur dan kalibrasi bias yang dipelajari bersama.

## Estimasi

Untuk saham pada indeks harga t dan horizon h, p berisi Damped AR, Adaptive dan Shrinkage asli, dengan urutan tersebut. Gunakan v dari Shrinkage yang diketahui pada t. Tetapkan s = √(h v), z = min(s², s/2). Estimasi log return y dengan p·w + b z. Koreksi memungkinkan ketiga komponen berbagi bias yang membesar bersama varians log return. Arahnya dipelajari. Batas z dan |b| ≤ 1 menahan koreksi pada setengah skala volatilitas. Setiap bobot minimal 5% dan totalnya satu. Stack memakai b = 0. Equal mix memakai b = 0 dan w = u = (1/3, 1/3, 1/3).

Di setiap awal bulan kalender 2025–2026, latih per bursa dan horizon dari 24 bulan kalender sebelumnya **berdasarkan tanggal akhir label**, dengan batas kanan terbuka. Gunakan semua saham EQUITY dengan cutoff valid, terlepas dari kelayakan OLS atau skor evaluasi. Untuk pelatihan saja, maju dari t = 252 setiap 20 sesi per saham. Ini tidak bergantung pada jumlah sesi yang tersisa di akhir tahun. Setiap harga dan fitur hanya sampai t. Target boleh dipakai setelah t+h berlalu, termasuk untuk refit berikutnya. Tidak ada target pada bulan estimasi atau sesudahnya. Simpan jumlah baris, tanggal label terakhir dan koefisien tiap refit. Bila tidak ada variasi pembeda, gunakan prior pada dimensi tersebut.

Minimalkan jumlah (y − p·w − b z)² + λ [ A ||w − u||² + B b² ], dengan A = jumlah ||p − rata-rata(p)||² / 2 untuk dua derajat kebebasan bobot dan B = jumlah z². Regularisasi λ = 1/12 menyetarakan skala penalti dengan sekitar dua bulan informasi dari 24 bulan. Setiap label berbobot satu. Kuadrat gabungan memperhitungkan korelasi kesalahan, termasuk sinyal AR yang digunakan ulang. Pecahkan kendala secara eksak pada setiap sisi simpleks dan batas b. Periksa optimalitas terhadap seluruh titik ekstrem. Ulangi λ setengah dan dua kali untuk sensitivitas, tanpa memilih ulang. Parameter penelitian bukan konstanta universal.

## Penilaian

RMSE 2026 adalah ukuran utama per kelompok IDX 5, IDX 20, AS 5 dan AS 20. Pembanding utama adalah pemenang lama dari 13 model pada kelompok dan tahun yang sama. Tampilkan juga 2025, MAE, arah tiga tanda, posisi, kemenangan bulanan, uji buang satu bulan dan perbandingan terhadap Equal mix dan Stack. Pertahankan pemenang 2025 asli saat melacak kinerjanya pada 2026. Tidak ada estimasi probabilitas baru.

Untuk RMSE ambil 5.000 sampel ulang blok melingkar dua bulan target berurutan (seed 20270101). Pertahankan seluruh saham dalam bulan yang sama, jumlah bulan teramati, pasangan serta pembanding tetap. Gabungkan kuadrat berbobot jumlah baris sebelum mengambil akar. Laporkan persentil 2,5 dan 97,5 dari perbaikan relatif. Ini rentang sensitivitas bersyarat dengan sedikit bulan, tanpa pelatihan ulang, tanpa koreksi seleksi, bukan bukti signifikansi. Bias penyintas, revisi harga, sampel tiap 20 sesi dan seleksi sebelumnya membatasi kesimpulan. Galat prediksi tidak mengukur laba atau biaya transaksi.

## Pemeriksaan tambahan setelah hasil utama

Hasil utama sudah diketahui saat menambahkan uji pergeseran ini. Tanpa refit atau pemilihan parameter baru, geser tiap origin protokol awal sebesar 5, 10 dan 15 sesi untuk h = 5 dan 10 sesi untuk h = 20. Pertahankan target yang selesai dalam tahun yang sama. Gunakan seluruh origin yang memenuhi syarat panjang riwayat tanpa penyaringan rank OLS karena hanya tiga komponen dan gabungannya yang diuji. Bandingkan dengan pemenang RMSE lama yang sama dari sampel utama per kelompok. Origin tambahan berbeda tetapi periode harga dan guncangan dapat bertumpang tindih, sehingga ini uji kepekaan eksploratif. Jangan campur hasil ini dengan matriks utama.
