# Panduan Admin FR MOTOR

Log masuk di **https://&lt;domain-anda&gt;/admin**.

## Peranan

| | Owner | Staff |
|---|---|---|
| Tambah / sunting maklumat motosikal, spesifikasi, gambar | ✔ | ✔ |
| Aktif / nyahaktif, duplikasi motosikal | ✔ | ✔ |
| Promosi, Hadiah Percuma | ✔ | ✔ |
| **Harga jualan, pelan pembiayaan, tambahan harga pelan, julat deposit** | ✔ | ✘ (tidak dipaparkan langsung) |
| Padam motosikal, Import Excel, WhatsApp, Tetapan Laman | ✔ | ✘ |
| Pengguna Admin, Log Audit | ✔ | ✘ |

Sekatan ini dikuatkuasakan dalam pangkalan data, bukan sekadar disembunyikan di skrin.
Owner terakhir yang aktif tidak boleh dinyahaktifkan.

## Persediaan pertama (ikut urutan)

1. **Tetapan Laman**: nama perniagaan, alamat, waktu operasi, emel, pautan media sosial, logo dan gambar hero.
2. **WhatsApp**: nombor WhatsApp Business (cth `0123456789`; kod negara `60` diisi berasingan),
   mesej lalai dan templat mesej motosikal. Ruang isian dalam templat:
   - `{motor}`
   - `{deposit}`
   - `{tempoh}`
   - `{ansuran}`

   **Jangan masukkan harga jualan dalam mesej.** Baris yang ruang isiannya tiada nilai akan dibuang secara automatik.
3. **Pelan Pembiayaan**: pelanggan memilih daripada **6 pilihan**:

   | | JCL Credit | Lain-lain (AEON · Parkson · Chailease) |
   |---|---|---|
   | **Pelan A** | Pelan A – JCL Credit | Pelan A – Lain-lain |
   | **Pelan B** | Pelan B – JCL Credit | Pelan B – Lain-lain |
   | **Pelan C** | Pelan C – JCL Credit | Pelan C – Lain-lain |

   - Setiap pelan dipadankan kepada satu pilihan melalui medan **Pilihan pelanggan**. Satu pilihan hanya boleh ada satu pelan.
   - Pelanggan nampak label standard (cth *Pelan A – JCL Credit*), **bukan** nama pelan dalaman. Penyedia, kadar, faktor dan nota kekal sulit.
   - Pelan yang **tiada pilihan pelanggan** (atau tidak aktif) tidak dipaparkan kepada pelanggan. Ia disenaraikan di bawah *Pelan lain*.
   - **Tambahan harga** (kad di atas halaman, Owner sahaja). Harga jualan motosikal = harga **Pelan A – JCL Credit**. Harga pembiayaan pilihan lain dikira automatik:
     - Pelan B = Pelan A + *tambahan B* (asal RM280)
     - Pelan C = Pelan B + *tambahan C* (asal RM180)
     - Lain-lain = JCL Credit + *tambahan Lain-lain* (asal RM430)

     Jadual contoh di dalam kad menunjukkan harga bagi keenam-enam pilihan.
   - **Hadiah** ditentukan oleh Pelan (A/B/C), bukan penyedia. Urus di **Hadiah Percuma**.
   - Kalkulator memilih pelan **Disyorkan (bump)** dahulu jika ada; jika tiada, pilihan dengan **ansuran paling rendah**. Tanda *Paling jimat* dibandingkan antara JCL Credit dan Lain-lain dalam pelan yang sama.
   - Jika pelan tidak menawarkan sesuatu tempoh (cth 60 bulan), pilihan itu tidak dipaparkan untuk tempoh tersebut.
   - Mesej WhatsApp menyebut pilihan pelanggan (cth *Pelan: Pelan B – JCL Credit*), tanpa harga jualan. Templat boleh guna `{pelan}`; jika tiada, baris *Pelan:* ditambah di hujung.
   - **Kadar tetap (flat rate)**: masukkan kadar tahunan (%). Formula:
     (harga pembiayaan − deposit + fi) × (1 + kadar × tahun) ÷ bulan.
   - **Faktor bayaran**: masukkan faktor bulanan bagi setiap tempoh, seperti dalam jadual penyedia pembiayaan.
   - **Pembundaran**: cth "Ke atas, kepada RM1". Pembundaran kasar menyukarkan orang meneka harga dan kadar anda.
   - Pilih tempoh yang ditawarkan (12/24/36/48/60/72/84 bulan, atau tambah tempoh lain).
   - Kotak **pratonton** di bawah borang mengira contoh, supaya anda boleh semak dengan kalkulator penyedia sebelum menyimpan.
   - Selepas migrasi, pelan B dan C yang belum wujud dicipta **tidak aktif** dengan kadar disalin daripada Pelan A. **Semak kadar setiap satu, kemudian aktifkan.**
4. **Hadiah Percuma**: lihat bahagian di bawah.

## Menambah & mengedit motosikal

1. **Motosikal → Tambah motosikal**. Isi jenama, model, kategori, penerangan dan **status stok**, kemudian tekan **Cipta motosikal**.
   - Motosikal baharu diletakkan di **hujung Susunan Katalog**.
   - Jika kotak *Aktif* tidak ditanda, motosikal belum dipaparkan di laman awam.
2. Anda dibawa ke **halaman edit**. **Semua maklumat satu model ada di satu halaman**, dengan **satu butang SIMPAN SEMUA** (sentiasa di bawah skrin):
   - **A. Maklumat motosikal**: jenama, nama model, kategori, slug, penerangan, mesej WhatsApp, **Aktif**, **status stok**, gambar dan spesifikasi.
   - **B. Maklumat pembiayaan** (Owner, sulit): harga jualan pembiayaan, deposit minimum/maksimum dan gandaan deposit.
     - Deposit maksimum mesti kurang daripada harga jualan.
     - Jadual pratonton menunjukkan ansuran **semua pelan aktif** (hijau = paling jimat bagi tempoh itu).
     - Tempoh dan kadar ditetapkan di **Pelan Pembiayaan**.
   - **C. Harga tunai & insurans** (Owner). Maklumat ini **dipaparkan** kepada pelanggan:
     - **Harga tunai asal**: harga besar, tidak termasuk insurans.
     - **Diskaun tunai** dalam RM. **Harga tunai akhir** dikira automatik (harga asal − diskaun).
     - **Anggaran insurans minimum dan maksimum**: julat ikut umur penunggang. Isi minimum sahaja jika ada satu nilai.
3. Tekan **SIMPAN SEMUA**.
   - Semua bahagian disemak dahulu, kemudian disimpan **serentak dalam satu transaksi**.
   - Jika ada ralat (cth deposit maksimum terlalu tinggi), **tiada apa-apa disimpan**. Medan yang salah ditanda merah, dan semua yang anda taip **kekal di skrin** untuk dibetulkan.
   - Mesej **"Semua perubahan disimpan"** hanya keluar apabila semuanya berjaya.
   - Butang tidak boleh ditekan dua kali semasa menyimpan.
   - Jika ada perubahan belum disimpan, bar bawah menunjukkan **"Ada perubahan belum disimpan"**. Laman akan bertanya dahulu jika anda cuba keluar.
4. **Gambar**: klik kawasan muat naik dan pilih satu atau beberapa fail (JPG/PNG/WebP/AVIF).
   - Gambar **disimpan serta-merta** semasa dimuat naik, dipadam, disusun atau bila teks alternatif diubah. Tidak perlu tekan SIMPAN SEMUA.
   - Gambar besar dikecilkan secara automatik. Saiz disyorkan: 1600 × 1200 (4:3).
   - **Auto-fit gambar** (ditanda secara lalai): untuk gambar berlatar kosong (putih, kelabu atau telus), ruang kosong di sekeliling motor dibuang dan motor diletakkan di tengah bingkai 4:3 dengan sedikit ruang tepi. Motor tidak dipotong. Latar telus menjadi putih.
   - Gambar berlatar pemandangan (jalan, kedai, dll.) **tidak diubah** oleh auto-fit kerana sistem tidak boleh membuang latar itu dengan selamat; ambil gambar dalam nisbah 4:3 untuk hasil terbaik.
   - Auto-fit hanya untuk gambar yang **baru dimuat naik**. Untuk membetulkan gambar lama, muat naik semula dan padam yang lama. Nyahtanda kotak ini jika mahu menyimpan gambar seperti asal.
   - Hanya muat naik gambar yang anda miliki atau mendapat kebenaran untuk digunakan, dan pastikan gambar betul untuk model tersebut.

**Nyahtanda *Aktif*** dan simpan untuk menyembunyikan motosikal tanpa memadamnya. **Padam kekal** juga memadam gambar, spesifikasi dan harga, dan tidak boleh dibatalkan.
**Duplikasi** menyalin maklumat, status stok, spesifikasi dan harga (tanpa gambar) sebagai motosikal baharu yang tidak aktif, di hujung susunan.
Kedua-dua butang hanya boleh ditekan selepas perubahan disimpan.

## Status stok

Setiap model boleh ditetapkan sebagai **READY STOCK**, **PRE-ORDER** atau **OUT OF STOCK** (status sahaja, bukan kiraan inventori).
- **PRE-ORDER**: isi **Anggaran tempoh menunggu** (wajib, cth *2–4 minggu*) dan **Catatan pre-order** (pilihan). Kedua-duanya dipaparkan di halaman motor.
- **READY STOCK / OUT OF STOCK**: hanya label dipaparkan. Tempoh dan catatan pre-order dibuang secara automatik.
- Label dipaparkan pada kad katalog (penjuru kanan atas gambar) dan di bawah nama model di halaman motor.
- Motosikal lama yang belum ditetapkan statusnya tidak menunjukkan sebarang label. Status perlu dipilih kali pertama anda tekan SIMPAN SEMUA.

## Susunan Katalog

Menu **Susunan Katalog** menyenaraikan semua model **aktif** mengikut susunan di katalog pelanggan (nombor 1 = paling atas).
1. **Seret** pemegang (⋮⋮) untuk mengalih model. Di telefon, tekan dan tahan sekejap sebelum menyeret. Atau guna butang **↑ ↓**.
2. Nombor turutan berubah secara automatik.
3. Tekan **Simpan Susunan**. Katalog pelanggan dikemas kini dalam beberapa saat, dan susunan kekal selepas refresh atau log masuk semula.
- **Batal** mengembalikan susunan terakhir yang disimpan.
- Model **tidak aktif** disenaraikan berasingan dan tidak menjejaskan susunan model lain.
- Jika ada model diaktifkan atau ditambah oleh orang lain semasa anda menyusun, simpanan ditolak dengan mesej yang jelas. Muat semula halaman dan susun semula.

## Mengemas kini harga

- **Satu motosikal:** Motosikal → pilih motosikal → ubah bahagian B/C → **SIMPAN SEMUA**.
- **Banyak motosikal sekaligus (Excel):**
  1. **Import Excel → Eksport katalog semasa**. Fail ini mengandungi harga, jadi simpan dengan selamat.
  2. Ubah lajur `selling_price` (harga pembiayaan, sulit), `cash_price`, `cash_discount`, `insurance_min` atau `insurance_max`. **Jangan ubah lajur `slug`**, kerana ia digunakan untuk padanan.
  3. Muat naik dengan mod **Kemas kini sahaja**, kemudian semak pratonton.
     Setiap baris menunjukkan perubahan (cth *Harga: RM10,000.00 → RM10,500.00*).
  4. Tekan **Sahkan import**.
- Kadar pembiayaan diubah di **Pelan Pembiayaan**, dan perubahan terpakai kepada semua motosikal.
- Lajur `financing_plan` tidak lagi digunakan. Jika fail Excel lama masih ada lajur itu, ia diabaikan.

## Import Excel

1. **Templat kosong**: muat turun dan isi satu baris bagi setiap motosikal.
   - Lajur `brand` dan `model` wajib. `selling_price` wajib untuk motosikal baharu.
   - Helaian *Panduan* dalam templat menerangkan setiap lajur.
   - Gambar **tidak** diimport. Muat naik gambar dalam dashboard selepas import.
2. Pilih mod:
   - **Tambah & kemas kini**: motosikal baharu ditambah, yang sedia ada (slug sama) dikemas kini.
   - **Tambah baharu sahaja**: rekod sedia ada dilangkau dan tidak disentuh.
   - **Kemas kini sahaja**: hanya rekod sedia ada dikemas kini.
3. **Muat naik & semak**. Belum ada apa-apa disimpan pada peringkat ini. Skrin pratonton menunjukkan:
   - bilangan yang akan ditambah, dikemas kini, dilangkau dan yang ada ralat;
   - ralat bagi setiap baris (cth harga tidak sah, pendua dalam fail). Klik **Betulkan baris ini** untuk membetulkan terus di skrin, atau **Muat turun laporan ralat**, betulkan dalam Excel dan muat naik semula.
4. **Sahkan import**. Semua baris yang sah disimpan dalam **satu transaksi**: sama ada semua berjaya, atau tiada langsung.
   - Baris dengan ralat tidak diimport.
   - Motosikal yang tiada dalam fail tidak disentuh.
   - Gambar sedia ada tidak diubah.
5. **Rollback import**: memulihkan rekod yang dikemas kini dan memadam rekod baharu daripada import itu.
   Rollback ditolak jika rekod telah disunting selepas import, atau jika motosikal baharu telah diberi gambar, supaya kerja manual tidak hilang.

Sel kosong semasa kemas kini bermaksud **kekalkan nilai sedia ada**.

## Promosi

**Promosi → Tambah promosi**:
- tajuk, label lencana (cth *PERCUMA*), penerangan;
- tarikh mula dan tamat (pilihan; promosi tamat disembunyikan secara automatik, mengikut waktu Malaysia);
- motosikal yang terlibat.

Promosi aktif dipaparkan di laman utama, halaman Promosi, kad katalog dan halaman motosikal.

## Hadiah Percuma

**Hadiah Percuma** (Owner dan Staff). Satu senarai hadiah bagi setiap Pelan A, B dan C,
dikongsi oleh JCL Credit dan Lain-lain. Kemas kini sekali sahaja.

- Pilih tab pelan, kemudian **Tambah hadiah** (nama wajib, keterangan pilihan).
- **Susun:** seret ikon ⠿ di kiri hadiah ke kedudukan baharu (tetikus atau jari; pada telefon, tekan dan tahan sekejap). Susunan **disimpan automatik**. Butang ↑ ↓ juga boleh digunakan.
- Butang lain pada setiap hadiah: ✎ (sunting), gambar kecil (pilihan), 🗑 (padam).
- **Salin daripada pelan lain:** di tab pelan sasaran, tekan *Salin daripada Pelan A/B/C*.
  - Hadiah ditambah ke hujung senarai, ikut susunan asal.
  - Nama yang sudah ada dilangkau, jadi tiada pendua.
  - Gambar disalin sebagai fail berasingan. Sunting atau padam salinan tidak menjejaskan pelan asal.
- **Poster** (pilihan): pelanggan tekan *Lihat poster* untuk membukanya. Senarai hadiah tetap dipaparkan sebagai teks.
  **Jangan letak harga atau ansuran dalam poster**, kerana ia mungkin berbeza daripada kalkulator.
- Perubahan dipaparkan di laman awam dalam masa beberapa saat.

## Poster Quotation

**Poster Quotation** (Owner dan Staff) menghasilkan poster A5 untuk satu motosikal.

1. Pilih **Motosikal**. Harga tunai, rebate, insurans, ansuran, hadiah, status stok, promosi dan gambar diisi sendiri daripada katalog.
2. Pilih **Susunan pelan**: *Pelan A | B | C*, *JCL | Lain-lain*, atau *Satu pelan*. Ubah deposit, tempoh (maksimum 3) dan gambar jika perlu. Pilih 1 gambar untuk paparan besar, atau 2 hingga 3 warna untuk disusun berderet.
3. Tekan **Kongsi poster** (telefon), **Muat turun gambar**, atau **Muat turun PDF A5** untuk cetak.

- Senarai **dokumen diperlukan** (Swasta, Kerajaan, Berniaga) dipaparkan sendiri dan berubah ikut pembiayaan yang dipilih (JCL Credit atau Lain-lain).
- No. WhatsApp dan alamat diambil daripada tetapan website. Kod QR membuka halaman motosikal itu di laman web.
- Jumlah loan, kadar faedah dan harga pembiayaan **tidak dipaparkan**, kerana ia maklumat sulit.
- Poster lama tidak berubah bila harga berubah. Tarikh harga tertulis di bawah poster.

## Pelanggan & peringatan insurans/roadtax

**Pelanggan → Tambah pelanggan** (Owner dan Staff):
- nama, no plat, no telefon (WhatsApp), **no IC / pasport** (pilihan), alamat (pilihan);
- **satu** tarikh tamat untuk insurans & roadtax (pilihan; kedua-duanya biasanya diperbaharui serentak);
- kotak **Pelanggan bersetuju menerima peringatan melalui WhatsApp**: tanya pelanggan dahulu;
- catatan dalaman.

No plat dan nombor telefon diselaraskan automatik (`wxy1234` → `WXY 1234`, `012-345 6789` → `60123456789`). No IC disimpan tanpa sengkang (`900101-14-1234`) dan di senarai hanya 4 digit terakhir dipaparkan; carian boleh guna no IC. Satu no plat hanya boleh didaftarkan sekali. Hanya **Owner** boleh memadam rekod.

**Peringatan** (menu kiri, dengan nombor merah):
1. Senarai pelanggan yang insurans/roadtax tamat dalam **14 hari** (atau sudah tamat) muncul di sini, di kad Dashboard, dan sebagai nombor pada menu. Anda dimaklumkan dahulu; tiada mesej dihantar sendiri.
2. Tekan **WhatsApp**: WhatsApp dibuka dengan mesej siap ditulis (nama, no plat, tarikh tamat). Semak, kemudian tekan Hantar di WhatsApp.
3. Kembali dan tekan **Sudah dimaklumkan**. Rekod berpindah ke "Sudah dimaklumkan, menunggu renew".
4. Selepas pelanggan renew, tekan **Sudah renew (+1 tahun)**, atau sunting tarikh tamat baharu di rekod pelanggan. Peringatan akan muncul semula secara automatik tahun depan.

Pelanggan tanpa persetujuan WhatsApp hanya dipaparkan dengan butang **Telefon**.

Owner boleh menukar **tempoh peringatan** (1–90 hari) dan **templat mesej** di halaman **WhatsApp**. Ruang isian: `{nama}` `{plat}` `{butiran}` `{tarikh}`. Mesej tidak pernah mengandungi alamat, no IC atau harga.

**Data peribadi (PDPA):** rekod pelanggan hanya boleh dilihat oleh admin yang log masuk, tidak sekali-kali di laman awam. Setiap perubahan direkodkan di Log Audit. Simpan hanya maklumat yang perlu, padam rekod pelanggan yang meminta, dan pastikan Dasar Privasi kedai menyebut penggunaan ini.

## Pengguna & keselamatan

- **Pengguna Admin**: cipta akaun Owner atau Staff, sekat akaun, atau **Set semula kata laluan** jika kakitangan terlupa kata laluan. Pendaftaran awam dimatikan. (Jika Owner sendiri terlupa kata laluan: minta Owner lain, atau tetapkan di Supabase → Authentication → Users.)
- **Akaun Saya**: tukar nama dan kata laluan (minimum 10 aksara, huruf dan nombor).
- **Log Audit**: setiap perubahan direkodkan (siapa, bila, apa), termasuk perubahan harga.
- Jangan kongsi akaun. Berikan setiap kakitangan akaun Staff sendiri.

## Soalan lazim

- **Ansuran di laman awam tidak sama dengan penyedia pembiayaan?**
  Semak kaedah, kadar, fi dan pembundaran pelan. Gunakan pratonton dalam borang pelan.
- **Motosikal tidak dipaparkan?** Pastikan motosikal itu **Aktif**. Kalkulator hanya dipaparkan jika harga jualan dan julat deposit telah ditetapkan, dan sekurang-kurangnya satu pelan pembiayaan aktif.
- **Perubahan lambat dipaparkan?** Laman awam dikemas kini serta-merta selepas perubahan dalam dashboard. Jika tidak, tunggu sehingga 5 minit.
