# AI Deteksi Kesehatan Mata

Aplikasi frontend sederhana untuk mendeteksi kondisi mata dari gambar menggunakan model Teachable Machine.

## Langkah menjalankan

1. Pastikan folder model berisi:
   - model.json
   - metadata.json
   - weights.bin

2. Jalankan server lokal dari folder project:

   ```bash
   cd "C:\Mata Kuliah\Uas AI"
   python -m http.server 3000
   ```

3. Buka browser ke:

   ```text
   http://localhost:3000
   ```

## Catatan

- Model akan dimuat dari folder `model/` yang ada di root project.
- File gambar yang diupload akan diprediksi menggunakan model yang sudah di-load.
