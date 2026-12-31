# Peluang kenaikan di Research Lab

**Versi eksperimen.** Skor Brier model lebih rendah dibanding frekuensi historis di semua kelompok saham utama 2025 dan 2026. Pada uji utama 2025, model kalah dari peluang tetap 50% untuk IDX 20 sesi. Di AS 20 sesi, mengeluarkan satu bulan tertentu juga menghilangkan keunggulan terhadap 50%. Kriteria [protokol v1](probability-protocol.md) di commit `449ef731d` belum terpenuhi. Parameter tetap.

## Membaca grafik

Di **Research Lab**, pilih instrumen lalu masuk ke **Models → Quant models**. Panel **Forecast history** menggunakan riwayat analisis aktif. Tanggal yang tercantum adalah batas data model. Harga berjalan tetap terpisah.

- Pilih 5 atau 20 sesi. Setiap kolom adalah satu jendela pengujian dengan horizon yang sama. Kolom **Next** menampilkan prediksi dari harga terakhir yang tersimpan. Hasilnya belum diketahui.
- Batang menunjukkan return sederhana aktual. Garis emas menunjukkan prediksi [Adaptive](adaptive-replay-2026-12-31.md). Area biru adalah rentang empiris nominal 90% jika tersedia. Ujung batang berwarna kontras menandai hasil di luar rentang. Rentang bisa meleset.
- Grafik bawah membandingkan peluang harga akhir lebih tinggi dengan proporsi kenaikan pada data latih yang sama. Harga tetap dihitung sebagai tidak naik. Model peluang memakai regresi logistik ridge dan penyusutan terhadap estimasi awal. Model ini terpisah dari estimasi besar return. Peluang naik di atas setengah dapat muncul bersama prediksi return negatif.
- Pilih kolom dengan sentuhan, mouse atau tombol panah. Home menuju jendela pertama yang tampil dan End menuju prediksi terbaru. Grafik memuat hingga 48 jendela selesai. **Export history** memuat seluruh periode uji untuk horizon terpilih. Nilai return dalam CSV memakai log desimal. Kolom hasil kosong berarti belum tersedia.
- Skor Brier menghitung rata-rata kuadrat selisih peluang dengan hasil biner. Lebih rendah lebih baik. Memberi peluang 50% untuk semua kasus menghasilkan skor 0,25. Panel menghitung seluruh pengujian yang tersedia dari jadwal analisis inti. Jumlahnya dapat melebihi jendela yang tampil. Regresi butuh 12 jendela latih setelah 60 sesi awal.
- **Models → Forecast review** menilai hasil prospektif. Registrasi baru versi 1.2.0 menyimpan peluang dan frekuensi beserta kelima prediksi return. Registrasi versi 1.0.0 dan 1.1.0 tetap terpisah. Perubahan sumber yang belum terselesaikan menahan skor. Pemulihan cadangan memeriksa ulang nilai terhadap riwayat tersimpan.

## Uji 2025

Seluruh hasil di bawah adalah rekonstruksi historis. Sampel 2025 terpisah dari periode pengujian besar return Adaptive tahun 2026. Data yang sudah disesuaikan dan daftar instrumen menggunakan snapshot 31 Desember 2026. Observasi lintas saham berbagi guncangan dan tanggal. Setiap target mendapat bobot sama.

| Saham · sesi | Target | Peluang rata-rata | Aktual naik | Brier model | Brier frekuensi | Log loss model | Log loss frekuensi |
|---|---:|---:|---:|---:|---:|---:|---:|
| AS · 5 | 266.061 | 49,47% | 50,05% | 0,249130 | 0,249773 | 0,691435 | 0,692814 |
| AS · 20 | 63.711 | 49,01% | 51,47% | 0,249203 | 0,252276 | 0,691586 | 0,698988 |
| IDX · 5 | 36.028 | 39,87% | 42,93% | 0,246367 | 0,250087 | 0,686668 | 0,699567 |
| IDX · 20 | 9.166 | 43,51% | 49,23% | 0,256093 | 0,268996 | 0,706118 | 0,752954 |

Pada 374.966 pasangan saham tahun 2025, selisih peluang rata-rata dan realisasi terbesar terlihat di IDX 20 sesi. Model meremehkan frekuensi kenaikan sekitar 5,71 poin persentase. Log loss pembanding 50% adalah 0,693147. Uji penghapusan satu bulan target bergantian memberi penurunan relatif Brier terburuk terhadap pembanding 50% sebesar +0,273%, −0,023%, +0,233%, dan −3,986% sesuai urutan tabel. Angka negatif berarti model lebih buruk.

## Pemeriksaan tambahan 2026

| Saham · sesi | Target | Peluang rata-rata | Aktual naik | Brier model | Brier frekuensi | Log loss model | Log loss frekuensi |
|---|---:|---:|---:|---:|---:|---:|---:|
| AS · 5 | 282.134 | 49,77% | 47,79% | 0,248457 | 0,248961 | 0,690018 | 0,691068 |
| AS · 20 | 73.095 | 49,53% | 46,55% | 0,246281 | 0,247741 | 0,685560 | 0,688854 |
| IDX · 5 | 38.664 | 42,03% | 40,43% | 0,242685 | 0,243927 | 0,678842 | 0,682558 |
| IDX · 20 | 9.657 | 44,25% | 39,47% | 0,243835 | 0,246417 | 0,680864 | 0,687849 |

Perbaikan Brier terhadap kedua pembanding bertahan di setiap uji penghapusan bulan untuk saham tahun 2026. Peluang rata-rata tetap melebihi frekuensi kenaikan aktual pada keempat kelompok. Nilai probabilitas individu perlu dibaca dengan hati-hati. Tidak ada pengukuran profit atau pengujian transaksi.

## Cakupan dan replikasi

8.230 riwayat diperiksa. 1.296 tidak memiliki cutoff model dan 12 belum punya target yang matang. 6.922 instrumen memberi 805.281 pasangan termasuk 778.516 pasangan saham utama, 25.789 ETF dan 976 pilot. ETF dan pilot dihitung terpisah dari uji utama. Pada ETF AS 2025, skor model 0,238008 dan 0,237132 untuk 5 dan 20 sesi lebih tinggi dari frekuensi historis 0,237755 dan 0,235430. Pada 2026 skor model lebih rendah dari frekuensi historis pada kedua horizon, masing-masing 0,246576 vs 0,247806 dan 0,244283 vs 0,246936.

Gunakan snapshot dengan [hash yang dikunci](adaptive-protocol.md), Node 24.22.1 dan Python dengan NumPy serta pandas.

```sh
node scripts/replay-adaptive.mjs --probability
python scripts/check-probability.py
```

Script Python menghitung ulang semua 976 peluang pilot dengan penyelesaian sistem linear NumPy. Hasil cocok dengan JavaScript pada toleransi absolut 10⁻¹⁰. SHA-256 CSV lokal `validation/adaptive/probability.csv` adalah `4b333a79f64de78169af150747be019ef7e08c82fe95ada20f3c5c52e9b1048e`. Verifikasi keluaran mentah tidak mengubah snapshot pasar atau data akun.
