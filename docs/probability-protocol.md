# Peluang kenaikan · protokol v1

Tetapkan sebelum menghitung skor probabilitas. Hipotesis tunggal untuk harga penutupan tersesuaikan adalah bahwa estimasi logistik dengan regularisasi dapat memperbaiki skor Brier dibanding 50% dan frekuensi historis. Jangan mengoptimalkan ulang terhadap hasil evaluasi. Model titik dan rentang Adaptive v1 tetap.

## Estimator

- Event bernilai satu jika harga akhir lebih besar dari harga awal. Harga yang sama dihitung sebagai tidak naik. Horizon 5 atau 20 sesi. Satu model per instrumen dan horizon. Prediksi hanya jika ada minimal 12 jendela pelatihan yang tidak tumpang tindih. Maksimum 120, ditelusuri mundur dari origin, dan tiap awal jendela harus memiliki 60 return sebelumnya.
- Fitur pada awal jendela adalah log return 5 dan 60 sesi masing-masing dibagi akar jumlah kuadrat return harian pada rentang yang sama, fraksi sesi tanpa perubahan selama 60 sesi, dan RMS harian 60 sesi dalam satuan 4%. Batasi semua fitur ke [−2,2] dan gunakan nol untuk rasio 0/0. Harga dan label tidak dipotong.
- Pembanding frekuensi memakai proporsi kenaikan aktual pada jendela latih yang sama. Gunakan log odds dari (jumlah kenaikan + 10)/(n + 20) sebagai intersep tetap. Pusatkan fitur dengan rata-rata latih. Estimasikan empat koefisien dengan jumlah negative log likelihood ditambah 50 kali jumlah kuadrat koefisien. Gabungkan 50% peluang regresi dan 50% peluang intersep untuk membatasi kepekaan. Jika optimisasi tidak konvergen, hentikan penghitungan dan laporkan.
- Bandingkan skor Brier (rata-rata kuadrat selisih peluang dengan event) dan log loss dengan 50% dan frekuensi. Untuk log loss saja, batasi peluang ke [10⁻¹², 1−10⁻¹²]. Laporkan frekuensi aktual versus peluang rata-rata, skor dan jumlah observasi per kelompok. Gunakan [regresi logistik ridge](https://doi.org/10.2307/2347628) dan [skor Brier](https://journals.ametsoc.org/doi/10.1175/1520-0493%281950%29078%3C0001%3AVOFEIT%3E2.0.CO%3B2) sebagai rujukan metode. Desain parameter adalah eksperimen Office.

## Evaluasi

Gunakan snapshot dan syarat kelayakan [replay Adaptive](adaptive-protocol.md) yang sama. Tahun 2025 menjadi uji utama terpisah dari periode replay Adaptive 2026. Uji 2026 deskriptif. Ambil target mulai hasil terakhir sampai 1 Januari 2025 secara mundur per horizon, minimal 350 harga di origin, maksimum target 30 Desember 2026. Agregasi per target, pasar dan horizon. Pisahkan pilot dan ETF. Periksa ketahanan dengan mengeluarkan satu bulan target bergantian. Tidak ada data prospektif yang dapat disimpulkan dari snapshot yang sudah direvisi.

Tetap eksperimental. Syarat minimum penelitian lanjutan adalah Brier lebih rendah dari kedua pembanding di empat kelompok saham 2025 dan setiap penghapusan bulan, serta pengujian prospektif terpisah. Tidak ada keputusan beli atau jual. Di aplikasi simpan peluang dan frekuensi bersama registrasi baru, hitung ulang pada pemulihan, dan nilai hanya saat harga hasil memenuhi syarat.
