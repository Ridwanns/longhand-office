# Kepemilikan saham 13F di Longhand

Di Markets, buka **Hedge Fund Data** atau cari **13F** dengan Ctrl+K. **All managers** menerima nama, CIK, nama emiten atau ticker. Alamat `#market/managers/0001350694/1` membuka Bridgewater Associates pada Q3 2026. Angka 0 di akhir alamat memilih Q2.

- Luas lingkaran mewakili nilai saham. Peta menampilkan hingga 12 posisi terbesar atau delapan di layar kecil. Pilih lingkaran atau baris untuk melihat jumlah saham dan pelapor lain. Nama kelas dan nomor urut membantu saat ticker tidak tersedia.
- **New**, **Increased**, **Reduced** dan **Exited** membandingkan jumlah saham dengan kuartal sebelumnya. Pemecahan saham dan aksi korporasi bisa mengubah jumlah itu. Ekspor CSV mengikuti hasil filter dan pengurutan, termasuk baris yang belum ditampilkan.
- **Compare managers** menghitung jumlah posisi yang sama dan total bobot bersama. Untuk setiap efek yang sama, ambil bobot lebih kecil dari kedua portofolio lalu jumlahkan. Perhitungan memakai seluruh posisi yang lolos seleksi.
- Di halaman saham AS, buka **Connections → 13F owners** untuk melihat kecocokan ticker. **Filing details** membuka tanggal, nomor akses, tautan SEC, dan metode pengolahan. **Futures & signals** membuka data kelompok CFTC secara terpisah.

## Batas data

[Arsip ZipLime](https://huggingface.co/datasets/ZipLime/institutional-portfolio-13f/tree/4ac423b49661fc7fec8938584f37f783faeac8c2) per 17 Desember 2026 memuat salinan laporan publik EDGAR. Pengunduhan langsung dari SEC mendapat HTTP 403 pada jaringan pengembangan. Longhand memakai 46 laporan efektif untuk 22 pelapor terpilih, termasuk perusahaan investasi dan family office. Satu manajer dapat melaporkan banyak dana dalam satu laporan. Angka di layar hanya mencakup posisi saham publik yang terpilih. Total AUM, kas, posisi short dan portofolio lengkap per produk dana tidak tersedia.

Posisi pada 30 Juni 2026 berjumlah 15.084 dan pada 30 September 2026 berjumlah 15.539, dihitung per pelapor. RESTATEMENT mengganti laporan sebelumnya, NEW HOLDINGS menambah laporan. Farallon menandai pengungkapan terbatas. Selisih laporan dalam ribuan dolar dicatat terpisah. Pemeriksaan arsip mencakup jumlah baris, total nilai dan satuan sebelum menyaring posisi SH tanpa opsi. Identitas efek dipakai secara internal untuk menyatukan baris dan membedakan kelas. Hanya ticker dengan tingkat keyakinan tinggi yang ditampilkan. Jika tidak ada kecocokan, pencarian melalui ticker bisa melewatkan posisi.

## Pembaruan manual

Gunakan Python 3.12 dan DuckDB. Jalankan dari akar repo tanpa penulis snapshot lain. Perbarui REVISION, PERIODS, daftar pelapor, label periode di Connections dan ekspektasi tes saat berganti kuartal. Periksa lisensi arsip, amendemen, selisih pembulatan dan pengungkapan terbatas setiap kali memperbarui.

```powershell
python -m pip install duckdb==2.0.0
python scripts/refresh-13f.py
node --test tests/manager-holdings.test.mjs
node scripts/build-pages.mjs
```

Skrip memeriksa SHA-256 berkas Parquet terhadap manifes revisi. Berkas mentah berada di `.tools/13f`. Modul `office-13f.js` dimuat saat diperlukan dan membawa [lisensi](ziplime/LICENSE) serta [atribusi](ziplime/NOTICE). Tidak ada pengambilan data eksternal dari browser untuk menampilkan grafik.

## Tinjauan antarmuka

Lingkup meliputi Markets, Connections dan scorecard makro. Konvensi Longhand mengikuti AGENTS.md dan ASTRA-HANDOFF.md. Modul ES dan CSS memakai jenis huruf serta variabel warna Office. Three.js memproyeksikan titik daratan Natural Earth ke Canvas 2D. Aset bulan dibuat dengan Blender 5.3 Cycles melalui `blender -b --factory-startup -P design/lunar-relief.py`.

| Domain | Bukti | Hasil |
| --- | --- | --- |
| Typography | Judul manajer, angka tabel dan label scorecard | 1 temuan diperbaiki |
| Colors | Tema terang dan gelap, peringatan data lama | 1 temuan diperbaiki |
| Motion | Animasi orbit dan perubahan preferensi saat halaman dibuka | 1 temuan diperbaiki |
| Accessibility | Modul peninjau khusus tidak tersedia. Tes keyboard terbatas | Not reviewed |
| Layout | Modul peninjau khusus tidak tersedia. Ada simulasi lebar layar | Not reviewed |
| Writing | Modul peninjau khusus tidak tersedia | Not reviewed |
| UI | Modul peninjau khusus tidak tersedia | Not reviewed |

| Severity | Domain | Lokasi | Sebelum | Sesudah | Dampak |
| --- | --- | --- | --- | --- | --- |
| MEDIUM | Typography | Macro, Key indicators | Enam bacaan dan nama sumber berulang | Tiga prioritas, rincian saat diminta | Memudahkan membaca angka dan tanggal |
| MEDIUM | Colors | Cycle analysis | Panel bertingkat dengan banyak bidang kontras | Panel transparan, peringatan tetap terlihat | Memberi prioritas pada data |
| LOW | Motion | Markets, kepala halaman | Bulan terpotong di tepi orbit | Lintasan masuk ke area tampilan. Orbit berhenti saat gerakan dikurangi | Menjaga objek terlihat dan menghormati preferensi gerak |

Jalankan `run(original,base)` dari `tests/office-managers-browser.mjs` dan `tests/macro-supporting-browser.mjs` dengan Chrome Playwright serta build Pages sebagaimana di [panduan eksplorasi](office-discovery.md). Pemeriksaan meliputi Enter dan Escape, pencarian, ekspor, perbandingan, dua kuartal, akses sumber, ukuran layar dan reduced motion. Hasil akhir tercatat di ASTRA-HANDOFF.md. Pengujian perangkat fisik dan audit pembaca layar belum dilakukan.

**Approve** untuk domain yang diperiksa. **Not reviewed** mencakup Accessibility, Layout, Writing dan UI.
