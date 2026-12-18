# Andra Markets dan studi sesi Longhand

17 Desember 2026 · Observasi langsung di Chrome pada bidang 1920 × 889. Pengukuran ini khusus desktop. Tidak ada aset Andra yang disalin.

## Dari penjelajahan ke analisis

| Halaman yang diperiksa | Yang terlihat | Implikasi untuk Longhand |
| --- | --- | --- |
| [Beranda](https://andramarkets.com/) | Navigasi utama berpindah ruang. Navigasi kedua melompat ke bagian halaman. Ticker TradingView berdiri sendiri di bawah judul. | Pertahankan navigasi ruang dan bagian yang terpisah. Bedakan waktu kuotasi dari tanggal tutup yang dipakai simulator. |
| [Markets](https://andramarkets.com/markets/) dan [Research](https://andramarkets.com/research-map/) | Masing-masing menyediakan tujuh tujuan. Research menempatkan kurva cahaya di antara tautan di atas bidang bintang. | Gunakan ilustrasi asli Longhand untuk orientasi. Tautan harus tetap terbaca dan dapat difokuskan saat animasi berhenti. |
| [Tools](https://andramarkets.com/tools-map/) | Planet membingkai daftar Lab. Jumlah alat muncul di bawah judul. Tautan dikelompokkan menurut pekerjaan, termasuk opsi, obligasi dan risiko. | Pada layar kecil, sajikan kelompok sebagai daftar vertikal. Prioritaskan nama alat dan tugas di atas ilustrasi. |
| [Risk and correlation](https://andramarkets.com/lab/risk-correlation/) | Saat 1Y diganti 3M lalu Custom, empat bobot 25% muncul. Keterangan grafik menyebut pasangan, korelasi, jumlah sesi dan rentang. Tombol Reset tersedia. | Panel baru menyandingkan rentang dan jumlah observasi. Nama dua aset ditampilkan pada baris korelasi. Andra memakai penutupan harian. Longhand memakai perubahan buka ke tutup agar konsisten dengan studi hari. |
| [Chart of the day](https://andramarkets.com/chart-of-the-day/) | Edisi 16 Desember menampilkan perubahan kurs bertanda, tanggal, sesi sebelumnya, sumber, penjelasan arah USD dan ringkasan grafik untuk pembaca layar. | Di panel baru, setiap batang memakai skala bersama dengan nol di tengah. Nilai bertanda dan hitungan tersedia sebagai teks tabel. Grafik dekoratif dilewati pembaca layar. |

## Tipografi dan aset

Di beranda, Inter 700 untuk judul utama 88/89,76 px dan judul bagian 76/77,52 px. Teks dasar 16/24 px, tautan navigasi 13/19,5 px. Judul abu terang #bfc3c6, teks #f2f3f3 dan navigasi #a3a8aa. Di Tools, judul turun menjadi 72/72 px dan teks dasar naik menjadi 17/26,35 px. Perubahan kepadatan ini membantu membedakan halaman pengantar dan halaman kerja.

Beranda memuat dua canvas, SVG kecil, logo PNG 23 × 26 px dan iframe ticker. Tools memuat tiga canvas. Jumlah elemen tidak menunjukkan biaya gambar per frame. Pertahankan office-sky.svg, office-swarm.js dan kontrol reduced motion milik Longhand. Sebelum menambah gerak, ukur kembali perpindahan Records ke Overview pada 390 px. Prioritaskan kontras angka dan fokus keyboard.

## Metode yang diterapkan

- [MatFinOg](https://www.youtube.com/watch?v=WUh7nIIRo9g) membandingkan jam dan membahas risiko pengujian pada data yang dipakai untuk memilih pola. Longhand menampilkan semua hari bursa dan pembanding seluruh sesi. Urutan dipecah setelah pembulatan ke bawah 70% sesi. Sisa sesi menjadi pembanding kronologis. Mengganti saham atau periode setelah melihat hasil menghilangkan sifat uji buta.
- [Apollo](https://www.youtube.com/watch?v=MWw5bYP9H3A) membandingkan periode bertetangga pada dua instrumen. Versi harian membandingkan Senin–Selasa, Selasa–Rabu dan Rabu–Kamis. Tepat satu aset harus menembus high atau low sebelumnya. Nilai sama tidak dihitung sebagai penembusan. Kedua kategori dapat terjadi bersamaan. Jeda tanggal dan peristiwa yang melintasi batas sampel dilewati.
- Hasil adalah rata-rata aritmetika return mentah buka ke tutup saham pertama pada sesi berikutnya untuk pola dua aset, atau pada hari terkait untuk baris hari. Jumlah positif dibagi seluruh pengamatan, termasuk yang datar. Biaya, dividen, aksi korporasi dan seleksi berulang membatasi interpretasi. Tidak ada pemilihan sinyal atau transaksi otomatis.
- Buka Quant → Simulators → Portfolio stress → Session patterns. Studi memakai keseluruhan rentang Sessions. Penggeser periode stres tidak mengubah sampel. Ekspor JSON menyimpan kedua bagian pada sessions.early dan sessions.late. Urutan rows adalah seluruh sesi, Senin sampai Jumat, lalu pemisahan high dan low.
