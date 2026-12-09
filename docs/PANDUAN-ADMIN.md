# Panduan Admin FR MOTOR

Log masuk di **https://&lt;domain-anda&gt;/admin**.

## Peranan

| | Owner | Staff |
|---|---|---|
| Tambah / sunting maklumat motosikal, spesifikasi, gambar | ✔ | ✔ |
| Aktif / nyahaktif, duplikasi motosikal | ✔ | ✔ |
| Promosi | ✔ | ✔ |
| **Harga jualan, pelan pembiayaan, julat deposit** | ✔ | ✘ (tidak dipaparkan langsung) |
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
3. **Pelan Pembiayaan**: cipta sekurang-kurangnya satu pelan. Boleh cipta banyak pelan.
   - **Semua pelan aktif ditawarkan untuk setiap motosikal** yang mempunyai harga jualan. Pelanggan boleh bandingkan dan pilih pelan dalam kalkulator.
   - Secara automatik, kalkulator memilih pelan dengan **ansuran bulanan paling rendah** (ditanda *Paling jimat*) bagi deposit dan tempoh yang pelanggan pilih.
   - Tanda **Disyorkan (bump)** pada satu pelan jika mahu pelan itu dipilih dahulu dan dipaparkan paling atas. Pelan paling jimat masih ditanda supaya pelanggan nampak. Hanya satu pelan boleh disyorkan pada satu masa.
   - **Nama pelan dipaparkan kepada pelanggan.** Jangan letak kadar atau maklumat sulit dalam nama (cth guna "Pelan Koperasi", bukan "Bank X 6.5%"). Penyedia, kadar, faktor dan nota kekal sulit.
   - Jika pelan tidak menawarkan sesuatu tempoh (cth 60 bulan), pelan itu tidak dipaparkan untuk tempoh tersebut.
   - Mesej WhatsApp tidak menyebut nama pelan.
   - **Kadar tetap (flat rate)**: masukkan kadar tahunan (%). Formula:
     (harga − deposit + fi) × (1 + kadar × tahun) ÷ bulan.
   - **Faktor bayaran**: masukkan faktor bulanan bagi setiap tempoh, seperti dalam jadual penyedia pembiayaan.
   - **Pembundaran**: cth "Ke atas, kepada RM1". Pembundaran kasar menyukarkan orang meneka harga dan kadar anda.
   - Pilih tempoh yang ditawarkan (12/24/36/48/60 atau tambah tempoh lain).
   - Kotak **pratonton** di bawah borang mengira contoh, supaya anda boleh semak dengan kalkulator penyedia sebelum menyimpan.

## Menambah motosikal

1. **Motosikal → Tambah motosikal**. Isi jenama, model, kategori dan penerangan, kemudian tekan **Cipta motosikal**.
   Motosikal baharu **tidak aktif**, jadi belum dipaparkan di laman awam.
2. **Harga & pembiayaan** (Owner):
   - Harga jualan dalaman (sulit)
   - Deposit minimum dan maksimum
   - Gandaan deposit (cth RM100)

   Deposit maksimum mesti kurang daripada harga jualan.
   Jadual pratonton di bawah borang menunjukkan ansuran **semua pelan aktif** (hijau = paling jimat bagi tempoh itu).
   **Harga tunai & insurans** (Owner, dalam bahagian yang sama). Maklumat ini **dipaparkan** kepada pelanggan:
   - **Harga tunai asal**: harga besar, tidak termasuk insurans.
   - **Diskaun tunai** dalam RM. **Harga tunai akhir** dikira automatik (harga asal − diskaun).
   - **Anggaran insurans minimum dan maksimum**: julat ikut umur penunggang. Isi minimum sahaja jika ada satu nilai.

   Harga jualan pembiayaan **kekal sulit** dan hanya digunakan oleh kalkulator. Mesej WhatsApp tidak menyebut harga tunai.
3. **Spesifikasi**: tambah baris (cth *Enjin: 150cc, 4 lejang*). Tukar susunan dengan anak panah.
4. **Gambar**: klik kawasan muat naik dan pilih satu atau beberapa fail (JPG/PNG/WebP/AVIF).
   - Gambar besar dikecilkan secara automatik.
   - Tetapkan **Gambar utama** dan isi teks alternatif (penting untuk SEO).
   - Hanya muat naik gambar yang anda miliki atau mendapat kebenaran untuk digunakan, dan pastikan gambar betul untuk model tersebut.
5. Tekan **Aktifkan**. Motosikal kini dipaparkan di katalog (dalam beberapa saat).

**Nyahaktif** menyembunyikan motosikal tanpa memadamnya. **Padam kekal** juga memadam gambar, spesifikasi dan harga, dan tidak boleh dibatalkan.
**Duplikasi** menyalin maklumat, spesifikasi dan harga (tanpa gambar) sebagai motosikal baharu yang tidak aktif. Ini sesuai untuk varian warna atau model.

## Mengemas kini harga

- **Satu motosikal:** Motosikal → pilih motosikal → *Harga & pembiayaan* → **Simpan harga & pembiayaan**.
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
