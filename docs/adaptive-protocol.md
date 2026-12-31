# Adaptive v1 · protokol sebelum evaluasi 31 Desember 2026

Hipotesis tunggal untuk prediksi log return 5 dan 20 sesi. Gabungan konservatif berbobot menurut kesalahan yang sudah teramati dapat mengurangi RMSE terhadap nol dan mean. Bekukan aturan sebelum replay. Tidak ada pencarian parameter, perubahan default, transaksi atau klaim keuntungan.

## Algoritme tetap

- Satu harga per sesi dari riwayat yang lolos kontrak Office. Indeks origin t menunjuk harga terakhir yang diketahui, minimal 60 return. Pakai skala s = akar dari h kali rata-rata dua estimasi momen kedua harian. Yang pertama EWMA 0,94 dari 60 return terakhir, diawali kuadrat return pertama di jendela itu. Yang kedua rata-rata kuadrat paling banyak 252 return terakhir.
- Lima komponen dan bobot awal. Zero 20%, Damped AR Office 20%, pembalikan −0,15 kali log return lima sesi 20%, tren 0,25 kali h kali rata-rata harian maksimal 252 sesi 10%, dan skenario drift log −s²/2 dengan asumsi return sederhana berharapan nol di bawah lognormal 30%. Batasi tiap prediksi ke ±0,5s. Data harga dan hasil aktual tidak dipangkas.
- Di setiap t gunakan sampai 60 origin terdahulu t−h, t−2h, … dengan hasil lengkap. Untuk setiap komponen, jumlahkan selisih kerugian kuadrat terhadap Zero dibagi s² pada origin masing-masing, dibatasi [−2,2] per hasil, diskonto 0,95 per langkah. Kalikan bobot awal dengan exp(−0,5 kali jumlah) dan normalkan. Skala nol tidak memberi informasi bobot atau kalibrasi. Harga konstan menghasilkan estimasi nol tanpa rentang palsu.
- Rentang empiris 90% memakai hingga 60 galat absolut gabungan terdahulu dibagi skala saat prediksi, urutan ceil(0,9 × (n+1)), minimal 20 galat berskala positif. Kalikan dengan skala sekarang. Setiap galat memakai bobot yang tersedia saat itu. Laporkan cakupan yang benar-benar teramati. Ketergantungan waktu dan pergantian rezim menghalangi jaminan cakupan.
- Terapkan pengaturan yang sama ke semua instrumen dan kedua horizon. Di aplikasi, samakan persis tanggal evaluasi dengan audit core. Simpan proyeksi baru terpisah dari hasil asli. Bandingkan registrasi prospektif hanya antarversi dan horizon yang sama.

## Replay independen dari peringkat aplikasi

Snapshot lokal Yahoo adjusted 2026-12-31T02:27:14.810Z, SHA-256 manifest `71d34e67504b0eff3d97029a5131911c10071ab7b4ce28100a97555d7a046e24`. Periksa seluruh entri. Gunakan segmen valid sampai modelCutoff. Butuh minimal 350 harga di origin. Ambil target terakhir yang selesai lalu mundur per h sesi tanpa tumpang tindih. Pisahkan ETF dan delapan pilot protokol sebelumnya dari saham utama. Laporkan cakupan dan alasan pengecualian.

Uji utama mencakup target setelah 11 Desember 2026 (akhir evaluasi terdahulu) sampai 30 Desember inklusif. Origin 20 sesi dapat mendahului 11 Desember. Ukur per pasar dan horizon, setiap target berbobot sama. Bandingkan RMSE dengan Zero, Mean, AR1, Ridge core dan Damped AR pada pasangan identik. Laporkan MAE, arah tiga tanda, cakupan dan hitungan interval. Tes ketahanan deskriptif memakai target sepanjang 2026, terhadap Zero dan Mean, dengan mengeluarkan satu bulan target secara bergantian. Tidak mengubah aturan sesudah melihat skor.

Data retrospektif memakai daftar instrumen dan penyesuaian harga yang diketahui saat pengambilan, mengandung bias seleksi dan revisi. Banyak saham berbagi tanggal dan guncangan yang sama. Keunggulan baru layak diteliti lebih lanjut jika mengalahkan Zero dan Mean pada keempat kelompok dan setiap penghapusan bulan. Tetap butuh hasil prospektif yang dibekukan sebelum sesi berikutnya. Biaya transaksi tidak berlaku untuk skor prediksi harga tanpa simulasi perdagangan.

## Rujukan desain

Kombinasi prediksi dipelajari oleh [Rapach, Strauss dan Zhou](https://doi.org/10.1093/rfs/hhp063), pembalikan jangka pendek oleh [Dai dkk.](https://www.nber.org/papers/w30917), dan kalibrasi sekuensial deret waktu oleh [Xu dan Xie](https://proceedings.mlr.press/v202/xu23r.html). Aturan dan angka di sini adalah rancangan eksperimen Office. Hasil studi tersebut tidak dipindahkan ke pasar atau horizon Office.
