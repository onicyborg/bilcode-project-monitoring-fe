# Bilcode Monitoring

Panel operator untuk menjalankan monitoring, menyambungkan sesi Bilcode, meninjau penawaran, membaca percakapan, dan mengatur notifikasi. Acuan desain Indigo tersimpan di `../redesign-plan/after`.

## Tema dan navigasi

- Tema terang menggunakan latar `#F2F3FA`, permukaan putih, serta aksi Indigo `#4843A4`. Tema gelap menggunakan latar `#161720`, permukaan `#212333`, serta aksi `#B6B1FF`. Status selalu memakai label bersama warna.
- Desktop memakai navigasi horizontal di topbar. Mobile memakai Ringkasan, Proyek, Chat, dan Lainnya di bawah dengan ruang untuk safe area. Sesi Bilcode, Log & riwayat, dan Konfigurasi tersedia di Lainnya.
- Layout Next.js mempertahankan sesi panel, topbar, dan polling ringkasan saat navigasi client-side. Permintaan riwayat hanya aktif pada halaman Log. Modul Penawaran dan Chat dimuat ketika dibutuhkan.
- Motion memperhalus kemunculan konten. GSAP ScrollTrigger memberi transisi singkat pada bagian di bawah viewport. Lenis menangani gulir halaman, sementara editor, dialog, tabel, dan ruang chat memakai gulir native. Preferensi reduced motion mematikan animasi scroll.

## Halaman

- **Masuk** menampilkan konteks panel dan form akun operator, dengan kontrol tema dan visibilitas password.
- **Ringkasan** mendahulukan status serta aksi monitoring, diikuti koneksi layanan, statistik, dan pengecekan terbaru.
- **Sesi Bilcode** mendahulukan OTP email, dengan impor cookie sebagai opsi tambahan. Aktivitas sesi dan panduan ada pada panel pendamping.
- **Proyek & penawaran** menempatkan antrean proyek di samping detail pada desktop. Mobile membuka detail dari daftar. Arsip, draft, hasil pengajuan, riwayat generasi, dan status penawaran tetap dapat ditinjau dengan filter.
- **Chat** menampilkan inbox, percakapan, dan informasi proyek pada desktop lebar. Di mobile, inbox dan percakapan memakai layar masing-masing. Aksi, lampiran, dan metode pengiriman mengikuti alur chat yang ada.
- **Log & riwayat** menggunakan tab sumber, filter level, dan paginasi. Tabel berubah menjadi catatan berlabel pada layar sempit. Detail payload tetap tersedia melalui dialog.
- **Konfigurasi** mengelompokkan pengaturan menjadi Monitoring, Penawaran, dan WhatsApp. Aksi pengujian koneksi dan pesan memakai pengaturan yang sudah disimpan.

Gunakan data simulasi untuk memeriksa kondisi loading, kosong, dan error tanpa memicu aksi ke Bilcode atau WhatsApp.
