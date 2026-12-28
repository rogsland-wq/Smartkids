import type { LearningMaterialRecord } from '../types/app';
import { buildAccessKeys } from './materialEngine';

interface CatalogSeedSpec {
  materialId: string;
  subjectId: string;
  grade: number;
  chapterNumber: number;
  chapterTitle: string;
  subchapterOrder: number;
  subchapterTitle: string;
  title: string;
  explanation: string;
  exampleQuestion: string;
  exampleSteps: string[];
  exampleAnswer: string;
  videoUrl?: string;
  summaryPoints: string[];
  practicePrompt: string;
  practiceOptions: string[];
  practiceCorrectIndex: number;
  practiceFeedbackCorrect: string;
  practiceFeedbackRetry: string;
}

function toRecord(spec: CatalogSeedSpec): LearningMaterialRecord {
  return {
    materialId: spec.materialId,
    subjectId: spec.subjectId,
    grade: spec.grade,
    chapterNumber: spec.chapterNumber,
    chapterTitle: spec.chapterTitle,
    subchapterOrder: spec.subchapterOrder,
    subchapterTitle: spec.subchapterTitle,
    title: spec.title,
    explanation: spec.explanation,
    illustrationKey: spec.subjectId,
    exampleQuestion: spec.exampleQuestion,
    exampleSteps: spec.exampleSteps,
    exampleAnswer: spec.exampleAnswer,
    videoUrl: spec.videoUrl ?? '',
    summaryPoints: spec.summaryPoints,
    practicePrompt: spec.practicePrompt,
    practiceOptions: spec.practiceOptions,
    practiceCorrectIndex: spec.practiceCorrectIndex,
    practiceFeedbackCorrect: spec.practiceFeedbackCorrect,
    practiceFeedbackRetry: spec.practiceFeedbackRetry,
    published: true,
    allowedClassCodes: [],
    accessKeys: buildAccessKeys(spec.grade, true, []),
    authorId: 'kurikulum-ska',
    authorName: 'Tim Kurikulum Smart Kids Academy',
    source: 'catalog',
  };
}

/**
 * Katalog kurikulum standar SD Kelas 1–6 untuk seluruh 8 mata pelajaran resmi Smart Kids Academy.
 * Mencakup lengkap 8 submateri Matematika Kelas 3 sesuai standar:
 * Pengenalan Angka, Penjumlahan, Pengurangan, Perkalian, Pembagian, Pecahan, Bangun Datar, Soal Cerita.
 */
const CORE_CURRICULUM_SPECS: CatalogSeedSpec[] = [
  // ===========================================================================
  // MATEMATIKA — KELAS 3 (8 SUBMATERI LENGKAP SESUAI SPESIFIKASI)
  // ===========================================================================
  {
    materialId: 'mat-g3-c1-s1-pengenalan-angka',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Bilangan & Operasi Hitung Dasar',
    subchapterOrder: 1,
    subchapterTitle: 'Pengenalan Angka',
    title: 'Pengenalan Angka Ribuan & Nilai Tempat',
    explanation:
      'Di Kelas 3, kita berkenalan dengan bilangan sampai ribuan (1.000 hingga 9.999). Setiap angka memiliki nilai tempat berbeda: paling kanan adalah satuan, geser ke kiri adalah puluhan, lalu ratusan, dan paling kiri adalah ribuan.',
    exampleQuestion: 'Tentukan nilai tempat dan cara membaca bilangan 3.452!',
    exampleSteps: [
      'Pisahkan tiap angka dari kiri: 3 (ribuan), 4 (ratusan), 5 (puluhan), 2 (satuan).',
      '3 ribuan = 3.000, 4 ratusan = 400, 5 puluhan = 50, dan 2 satuan = 2.',
      'Gabungkan bunyinya secara berurutan dari ribuan ke satuan.',
    ],
    exampleAnswer: 'Tiga ribu empat ratus lima puluh dua (3.000 + 400 + 50 + 2).',
    videoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    summaryPoints: [
      'Urutan nilai tempat dari kanan ke kiri: Satuan, Puluhan, Ratusan, Ribuan.',
      'Tanda titik (.) memisahkan angka ribuan agar mudah dibaca.',
      'Nilai angka ditentukan oleh posisinya pada bilangan.',
    ],
    practicePrompt: 'Pada bilangan 4.785, angka 7 menempati nilai tempat...',
    practiceOptions: ['Satuan', 'Puluhan', 'Ratusan', 'Ribuan'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Tepat sekali! Angka 7 berada di posisi ratusan sehingga bernilai 700.',
    practiceFeedbackRetry: 'Yuk hitung dari kanan: 5 satuan, 8 puluhan, lalu angka 7 ada di posisi ratusan!',
  },
  {
    materialId: 'mat-g3-c1-s2-penjumlahan',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Bilangan & Operasi Hitung Dasar',
    subchapterOrder: 2,
    subchapterTitle: 'Penjumlahan',
    title: 'Penjumlahan Bersusun Tanpa & Dengan Menyimpan',
    explanation:
      'Penjumlahan menggabungkan dua kelompok benda menjadi satu jumlah total. Cara paling rapi adalah penjumlahan bersusun pendek: sejajarkan satuan dengan satuan, puluhan dengan puluhan, lalu hitung mulai dari sisi kanan.',
    exampleQuestion: 'Hitung hasil dari 1.248 + 1.375 dengan cara bersusun!',
    exampleSteps: [
      'Satuan: 8 + 5 = 13 -> tulis 3, simpan 1 ke kolom puluhan.',
      'Puluhan: 1 (simpanan) + 4 + 7 = 12 -> tulis 2, simpan 1 ke kolom ratusan.',
      'Ratusan: 1 + 2 + 3 = 6; Ribuan: 1 + 1 = 2.',
    ],
    exampleAnswer: '2.623',
    summaryPoints: [
      'Selalu sejajarkan nilai tempat saat menyusun bilangan ke bawah.',
      'Hitung dari satuan (paling kanan) menuju ribuan (paling kiri).',
      'Jika hasil satu kolom >= 10, simpan angka puluhannya ke kolom sebelah kiri.',
    ],
    practicePrompt: 'Berapakah hasil dari 345 + 267?',
    practiceOptions: ['512', '602', '612', '622'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Hebat! 5+7=12 (simpan 1), 1+4+6=11 (simpan 1), 1+3+2=6 -> 612.',
    practiceFeedbackRetry: 'Hampir benar! Jangan lupa menambahkan angka simpanan 1 di kolom puluhan dan ratusan ya.',
  },
  {
    materialId: 'mat-g3-c1-s3-pengurangan',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Bilangan & Operasi Hitung Dasar',
    subchapterOrder: 3,
    subchapterTitle: 'Pengurangan',
    title: 'Pengurangan Bersusun dengan Teknik Meminjam',
    explanation:
      'Pengurangan mencari selisih atau sisa setelah sebagian benda diambil. Jika angka di atas lebih kecil daripada angka di bawahnya, kita meminjam 1 puluhan (= 10 satuan) dari kolom sebelah kirinya.',
    exampleQuestion: 'Hitung hasil pengurangan 524 - 168!',
    exampleSteps: [
      'Satuan: 4 tidak bisa dikurangi 8 -> pinjam 1 puluhan dari 2 menjadi 14 - 8 = 6.',
      'Puluhan: sisa 1 tidak bisa dikurangi 6 -> pinjam 1 ratusan dari 5 menjadi 11 - 6 = 5.',
      'Ratusan: sisa 4 - 1 = 3. Hasil akhirnya 356.',
    ],
    exampleAnswer: '356',
    summaryPoints: [
      'Pengurangan bersusun selalu dimulai dari kolom satuan di sebelah kanan.',
      'Meminjam 1 dari kolom kiri menambah 10 pada kolom yang sedang dihitung.',
      'Kamu bisa mengecek jawaban dengan menjumlahkan hasil + pengurang.',
    ],
    practicePrompt: 'Hasil dari 430 - 155 adalah...',
    practiceOptions: ['275', '285', '325', '375'],
    practiceCorrectIndex: 0,
    practiceFeedbackCorrect: 'Benar! 275 + 155 = 430, cek silangnya cocok!',
    practiceFeedbackRetry: 'Coba pinjam 1 puluhan dari 30 sehingga 10 - 5 = 5, lalu hitung kolom puluhan yang tersisa.',
  },
  {
    materialId: 'mat-g3-c2-s1-perkalian',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 2,
    chapterTitle: 'Perkalian & Pembagian Cepat',
    subchapterOrder: 1,
    subchapterTitle: 'Perkalian',
    title: 'Konsep Perkalian sebagai Penjumlahan Berulang',
    explanation:
      'Perkalian adalah cara cepat menjumlahkan bilangan yang sama berulang kali. Misalnya 4 × 6 berarti ada 4 kotak dan tiap kotak berisi 6 kelereng, yaitu 6 + 6 + 6 + 6 = 24. Perkalian juga bersifat pertukaran: 4 × 6 sama dengan 6 × 4.',
    exampleQuestion: 'Ada 7 keranjang jeruk, setiap keranjang berisi 8 jeruk. Berapa total jeruk?',
    exampleSteps: [
      'Tuliskan kalimat perkaliannya: 7 × 8.',
      'Gunakan pola: 7 × 8 = (5 × 8) + (2 × 8) = 40 + 16.',
      'Jumlahkan hasilnya: 40 + 16 = 56 jeruk.',
    ],
    exampleAnswer: '56 jeruk',
    summaryPoints: [
      'Perkalian a × b berarti menjumlahkan b sebanyak a kali.',
      'Sifat pertukaran: a × b = b × a.',
      'Bilangan berapa pun dikali 0 hasilnya 0; dikali 1 hasilnya bilangan itu sendiri.',
    ],
    practicePrompt: 'Hasil dari 6 × 9 adalah...',
    practiceOptions: ['45', '52', '54', '56'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Luar biasa! 6 × 9 = 54.',
    practiceFeedbackRetry: 'Tips cepat: 6 × 10 = 60, lalu kurangi 6 -> hasilnya 54!',
  },
  {
    materialId: 'mat-g3-c2-s2-pembagian',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 2,
    chapterTitle: 'Perkalian & Pembagian Cepat',
    subchapterOrder: 2,
    subchapterTitle: 'Pembagian',
    title: 'Pembagian Adil & Kebalikan Perkalian',
    explanation:
      'Pembagian berarti membagi sekumpulan benda sama banyak atau melakukan pengurangan berulang sampai habis (0). Pembagian adalah sahabat kebalikan dari perkalian: jika 6 × 4 = 24, maka 24 ÷ 4 = 6 dan 24 ÷ 6 = 4.',
    exampleQuestion: 'Ibu memiliki 36 kue dan membagikannya sama rata ke 4 piring. Berapa kue di tiap piring?',
    exampleSteps: [
      'Tuliskan bentuk pembagian: 36 ÷ 4.',
      'Ingat perkalian 4: angka berapa dikali 4 hasilnya 36?',
      'Karena 9 × 4 = 36, maka 36 ÷ 4 = 9.',
    ],
    exampleAnswer: '9 kue per piring',
    summaryPoints: [
      'Pembagian membagi jumlah benda menjadi kelompok sama besar.',
      'Gunakan tabel perkalian terbalik untuk menghitung pembagian dengan cepat.',
      'Pembagian bersusun (porogapit) memudahkan pembagian bilangan besar.',
    ],
    practicePrompt: 'Jika 48 pensil dibagikan sama rata kepada 6 siswa, setiap siswa menerima...',
    practiceOptions: ['6 pensil', '7 pensil', '8 pensil', '9 pensil'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Mantap! Karena 6 × 8 = 48, maka 48 ÷ 6 = 8 pensil.',
    practiceFeedbackRetry: 'Coba pikirkan: 6 dikali berapa yang hasilnya 48?',
  },
  {
    materialId: 'mat-g3-c3-s1-pecahan',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 3,
    chapterTitle: 'Pecahan, Geometri & Pemecahan Masalah',
    subchapterOrder: 1,
    subchapterTitle: 'Pecahan',
    title: 'Mengenal Pecahan Sederhana & Membandingkan Bagian',
    explanation:
      'Pecahan menggambarkan bagian dari satu benda utuh yang dipotong sama besar. Angka di atas disebut pembilang (bagian yang diambil), dan angka di bawah disebut penyebut (jumlah seluruh potongan). Semakin besar penyebut pada pembilang 1, ukuran tiap potongannya semakin kecil.',
    exampleQuestion: 'Satu semangka dipotong menjadi 4 bagian sama besar. Raka makan 1 potong. Berapa pecahan yang dimakan Raka?',
    exampleSteps: [
      'Hitung jumlah seluruh potongan sama besar -> penyebut = 4.',
      'Hitung jumlah potongan yang dimakan Raka -> pembilang = 1.',
      'Susun pembilang di atas penyebut menjadi 1/4.',
    ],
    exampleAnswer: '1/4 (seperempat) bagian semangka',
    summaryPoints: [
      'Pembilang ada di atas, penyebut ada di bawah.',
      'Bagian pecahan harus selalu terbagi sama besar.',
      '1/2 lebih besar daripada 1/4 karena potongan 1/2 lebih lebar.',
    ],
    practicePrompt: 'Pecahan manakah yang nilainya LEBIH BESAR?',
    practiceOptions: ['1/2', '1/4', '1/6', '1/8'],
    practiceCorrectIndex: 0,
    practiceFeedbackCorrect: 'Betul! Membagi kue menjadi 2 bagian membuat potongannya paling besar.',
    practiceFeedbackRetry: 'Bayangkan 1 pizza dipotong 2 orang vs 8 orang — mana yang potongannya lebih besar?',
  },
  {
    materialId: 'mat-g3-c3-s2-bangun-datar',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 3,
    chapterTitle: 'Pecahan, Geometri & Pemecahan Masalah',
    subchapterOrder: 2,
    subchapterTitle: 'Bangun Datar',
    title: 'Sifat Bangun Datar & Menghitung Keliling',
    explanation:
      'Bangun datar adalah bentuk dua dimensi seperti persegi, persegi panjang, segitiga, dan lingkaran. Setiap bangun datar memiliki ciri jumlah sisi dan titik sudut. Keliling bangun datar dihitung dengan menjumlahkan panjang semua sisinya.',
    exampleQuestion: 'Sebuah papan tulis persegi panjang memiliki panjang 80 cm dan lebar 50 cm. Berapa kelilingnya?',
    exampleSteps: [
      'Persegi panjang memiliki 2 sisi panjang (80 cm) dan 2 sisi lebar (50 cm).',
      'Jumlahkan seluruh sisi: 80 + 50 + 80 + 50.',
      'Atau gunakan rumus 2 × (80 + 50) = 2 × 130 = 260 cm.',
    ],
    exampleAnswer: '260 cm',
    summaryPoints: [
      'Persegi memiliki 4 sisi sama panjang dan 4 sudut siku-siku.',
      'Segitiga memiliki 3 sisi dan 3 titik sudut.',
      'Keliling adalah jumlah panjang seluruh tepian bangun datar.',
    ],
    practicePrompt: 'Sebuah taman berbentuk persegi dengan panjang sisi 9 meter. Berapa keliling taman tersebut?',
    practiceOptions: ['18 meter', '27 meter', '36 meter', '81 meter'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Cerdas! Keliling persegi = 4 × 9 = 36 meter.',
    practiceFeedbackRetry: 'Persegi punya 4 sisi sama panjang: coba jumlahkan 9 + 9 + 9 + 9.',
  },
  {
    materialId: 'mat-g3-c3-s3-soal-cerita',
    subjectId: 'matematika',
    grade: 3,
    chapterNumber: 3,
    chapterTitle: 'Pecahan, Geometri & Pemecahan Masalah',
    subchapterOrder: 3,
    subchapterTitle: 'Soal Cerita',
    title: 'Strategi 3 Langkah Menaklukkan Soal Cerita Matematika',
    explanation:
      'Soal cerita mengajak kita memakai matematika dalam kehidupan nyata! Agar tidak bingung, selalu gunakan jurus 3 langkah: (1) Catat apa yang diketahui, (2) Kenali kata kunci operasi (jumlah/tambah, sisa/kurang, tiap kotak/kali, dibagi rata/bagi), lalu (3) Hitung dan tulis kesimpulannya.',
    exampleQuestion: 'Dina membawa 3 kotak pensil, masing-masing berisi 12 pensil. Ia memberikan 6 pensil kepada adiknya. Berapa sisa pensil Dina?',
    exampleSteps: [
      'Hitung total pensil awal: 3 kotak × 12 pensil = 36 pensil.',
      'Kata "memberikan" berarti pengurangan: 36 - 6.',
      'Sisa pensil Dina adalah 30 pensil.',
    ],
    exampleAnswer: '30 pensil',
    summaryPoints: [
      'Baca soal cerita perlahan dua kali untuk memahami alurnya.',
      'Kata "total/seluruhnya" sering memakai penjumlahan atau perkalian.',
      'Kata "sisa/selisih" memakai pengurangan; "dibagi sama rata" memakai pembagian.',
    ],
    practicePrompt: 'Toko buku memiliki 4 rak, tiap rak berisi 15 buku cerita. Hari ini terjual 10 buku. Berapa buku yang tersisa?',
    practiceOptions: ['40 buku', '50 buku', '60 buku', '70 buku'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Brilian! (4 × 15) - 10 = 60 - 10 = 50 buku tersisa.',
    practiceFeedbackRetry: 'Hitung dulu semua buku: 4 × 15 = 60, lalu kurangi 10 buku yang terjual ya!',
  },

  // ===========================================================================
  // MATEMATIKA — KELAS 1, 2, 4, 5, 6 (LENGKAP JENJANG 1–6)
  // ===========================================================================
  {
    materialId: 'mat-g1-c1-s1-berhitung-20',
    subjectId: 'matematika',
    grade: 1,
    chapterNumber: 1,
    chapterTitle: 'Ayo Mengenal Bilangan 1–20',
    subchapterOrder: 1,
    subchapterTitle: 'Membilang Benda 1 sampai 20',
    title: 'Menghitung & Mengurutkan Angka 1 sampai 20',
    explanation:
      'Kita bisa menghitung apel, balok mainan, dan bintang satu per satu dari 1 sampai 20. Setiap melangkah satu angka ke kanan, jumlah benda bertambah satu!',
    exampleQuestion: 'Di keranjang ada 7 apel merah dan 5 apel hijau. Berapa jumlah semua apel?',
    exampleSteps: [
      'Mulai dari angka 7.',
      'Hitung maju 5 langkah: 8, 9, 10, 11, 12.',
      'Total seluruh apel adalah 12 buah.',
    ],
    exampleAnswer: '12 apel',
    summaryPoints: [
      'Urutan bilangan membesar dari 1 hingga 20.',
      'Penjumlahan membuat jumlah benda menjadi lebih banyak.',
    ],
    practicePrompt: 'Hasil dari 8 + 6 adalah...',
    practiceOptions: ['12', '13', '14', '15'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Hore! 8 ditambah 6 sama dengan 14.',
    practiceFeedbackRetry: 'Yuk hitung maju 6 jari setelah angka 8!',
  },
  {
    materialId: 'mat-g2-c1-s1-ratusan',
    subjectId: 'matematika',
    grade: 2,
    chapterNumber: 1,
    chapterTitle: 'Bilangan Ratusan & Perkalian Awal',
    subchapterOrder: 1,
    subchapterTitle: 'Nilai Tempat Ratusan',
    title: 'Mengenal Bilangan Ratusan (100–999)',
    explanation:
      'Sepuluh ikat puluhan membentuk satu ratusan (100). Dengan mengenal ratusan, puluhan, dan satuan, kita bisa membaca nomor rumah dan halaman buku dengan lancar.',
    exampleQuestion: 'Berapa nilai angka 2 pada bilangan 245?',
    exampleSteps: ['Posisi paling kiri pada bilangan 3 angka adalah ratusan.', '2 ratusan bernilai 200.'],
    exampleAnswer: '200 (Ratusan)',
    summaryPoints: ['10 satuan = 1 puluhan; 10 puluhan = 1 ratusan.', '245 = 200 + 40 + 5.'],
    practicePrompt: 'Bilangan 300 + 60 + 4 ditulis menjadi...',
    practiceOptions: ['346', '364', '463', '634'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Tepat! 300 + 60 + 4 = 364.',
    practiceFeedbackRetry: 'Urutkan dari ratusan (3), puluhan (6), lalu satuan (4).',
  },
  {
    materialId: 'mat-g4-c1-s1-pecahan-senilai',
    subjectId: 'matematika',
    grade: 4,
    chapterNumber: 1,
    chapterTitle: 'Petualangan Pecahan Senilai',
    subchapterOrder: 1,
    subchapterTitle: 'Pecahan Senilai & Menyederhanakan',
    title: 'Pecahan Senilai & Cara Menyederhanakan Pecahan',
    explanation:
      'Pecahan senilai adalah dua pecahan berbeda angka tetapi bernilai sama besar, seperti 1/2 = 2/4 = 3/6. Kita mendapatkannya dengan mengalikan atau membagi pembilang dan penyebut dengan angka yang sama.',
    exampleQuestion: 'Sederhanakan pecahan 6/8 ke bentuk paling sederhana!',
    exampleSteps: ['Cari faktor pembagi bersama 6 dan 8, yaitu 2.', 'Bagi pembilang 6 ÷ 2 = 3 dan penyebut 8 ÷ 2 = 4.'],
    exampleAnswer: '3/4',
    videoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
    summaryPoints: [
      'Kalikan pembilang & penyebut dengan angka yang sama untuk membuat pecahan senilai.',
      'Bagi keduanya dengan FPB untuk menyederhanakan pecahan.',
    ],
    practicePrompt: 'Pecahan yang senilai dengan 2/3 adalah...',
    practiceOptions: ['3/5', '4/6', '4/9', '2/6'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Hebat! 2/3 × 2/2 = 4/6.',
    practiceFeedbackRetry: 'Kalikan angka 2 (atas) dan angka 3 (bawah) dengan 2 ya!',
  },
  {
    materialId: 'mat-g4-c2-s1-keliling-luas',
    subjectId: 'matematika',
    grade: 4,
    chapterNumber: 2,
    chapterTitle: 'Keliling & Luas Bangun Datar',
    subchapterOrder: 1,
    subchapterTitle: 'Luas Persegi & Persegi Panjang',
    title: 'Menghitung Luas Daerah Persegi & Persegi Panjang',
    explanation:
      'Luas adalah besar permukaan di dalam bangun datar. Luas persegi dihitung dengan sisi × sisi, sedangkan luas persegi panjang adalah panjang × lebar dengan satuan persegi (cm² atau m²).',
    exampleQuestion: 'Berapakah luas taman berukuran panjang 12 m dan lebar 7 m?',
    exampleSteps: ['Gunakan rumus Luas = panjang × lebar.', 'Hitung 12 × 7 = 84 m².'],
    exampleAnswer: '84 m²',
    summaryPoints: ['Luas Persegi = s × s.', 'Luas Persegi Panjang = p × l.'],
    practicePrompt: 'Luas persegi dengan panjang sisi 8 cm adalah...',
    practiceOptions: ['16 cm²', '32 cm²', '64 cm²', '72 cm²'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Mantap! 8 × 8 = 64 cm².',
    practiceFeedbackRetry: 'Ingat, rumus luas persegi adalah sisi × sisi (8 × 8).',
  },
  {
    materialId: 'mat-g5-c1-s1-desimal-persen',
    subjectId: 'matematika',
    grade: 5,
    chapterNumber: 1,
    chapterTitle: 'Desimal, Persen & Skala',
    subchapterOrder: 1,
    subchapterTitle: 'Mengubah Pecahan ke Desimal & Persen',
    title: 'Hubungan Pecahan, Desimal, dan Persen (%)',
    explanation:
      'Persen berarti "per seratus" (%). Pecahan 1/4 sama dengan 25/100, yang dapat ditulis sebagai 0,25 dalam desimal atau 25% dalam persen.',
    exampleQuestion: 'Ubahlah pecahan 3/4 menjadi bentuk persen!',
    exampleSteps: ['Kalikan penyebut 4 dengan 25 agar menjadi 100.', 'Kalikan pembilang 3 × 25 = 75 -> 75/100 = 75%.'],
    exampleAnswer: '75%',
    summaryPoints: ['1/2 = 0,5 = 50%.', '1/4 = 0,25 = 25%; 3/4 = 0,75 = 75%.'],
    practicePrompt: 'Bentuk persen dari pecahan 2/5 adalah...',
    practiceOptions: ['20%', '25%', '40%', '50%'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Tepat sekali! 2/5 = 40/100 = 40%.',
    practiceFeedbackRetry: 'Ubah penyebut 5 menjadi 100 dengan mengalikan 20 (atas & bawah).',
  },
  {
    materialId: 'mat-g6-c1-s1-lingkaran-volume',
    subjectId: 'matematika',
    grade: 6,
    chapterNumber: 1,
    chapterTitle: 'Lingkaran & Bangun Ruang',
    subchapterOrder: 1,
    subchapterTitle: 'Keliling & Luas Lingkaran',
    title: 'Mengenal Jari-Jari, Diameter & Luas Lingkaran',
    explanation:
      'Lingkaran memiliki jari-jari (r) dari titik pusat ke tepi, dan diameter (d = 2 × r). Untuk menghitung luas lingkaran digunakan konstanta pi (π = 22/7 atau 3,14) dengan rumus L = π × r × r.',
    exampleQuestion: 'Hitung luas lingkaran berjari-jari 7 cm (π = 22/7)!',
    exampleSteps: ['Masukkan r = 7 ke rumus L = π × r × r.', 'L = (22/7) × 7 × 7 = 22 × 7 = 154 cm².'],
    exampleAnswer: '154 cm²',
    summaryPoints: ['Diameter = 2 × jari-jari.', 'Luas Lingkaran = π × r²; Keliling = 2 × π × r.'],
    practicePrompt: 'Jika jari-jari roda sepeda adalah 14 cm, berapakah diameternya?',
    practiceOptions: ['7 cm', '14 cm', '21 cm', '28 cm'],
    practiceCorrectIndex: 3,
    practiceFeedbackCorrect: 'Benar! Diameter = 2 × 14 cm = 28 cm.',
    practiceFeedbackRetry: 'Diameter selalu 2 kali panjang jari-jari ya!',
  },

  // ===========================================================================
  // BAHASA INDONESIA — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'bi-g3-c1-s1-kalimat-efektif',
    subjectId: 'bahasa-indonesia',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Membaca Cerita & Menyusun Kalimat',
    subchapterOrder: 1,
    subchapterTitle: 'Kalimat Utama & Tanda Baca',
    title: 'Menemukan Informasi Penting & Menggunakan Tanda Baca',
    explanation:
      'Setiap kalimat diawali huruf kapital dan diakhiri tanda baca sesuai maksudnya: tanda titik (.) untuk kalimat berita, tanda tanya (?) untuk bertanya, dan tanda seru (!) untuk ajakan atau perintah.',
    exampleQuestion: 'Perbaiki penulisan kalimat berikut: "kapan kita pergi ke perpustakaan"',
    exampleSteps: ['Ganti huruf pertama "k" menjadi huruf kapital "K".', 'Karena menanyakan waktu, akhiri dengan tanda tanya (?).'],
    exampleAnswer: 'Kapan kita pergi ke perpustakaan?',
    summaryPoints: [
      'Huruf kapital dipakai di awal kalimat dan nama orang/tempat.',
      'Gunakan tanda tanya (?) untuk kalimat pertanyaan (apa, siapa, kapan, di mana).',
    ],
    practicePrompt: 'Tanda baca yang tepat di akhir kalimat "Di mana kamu meletakkan buku cerita itu" adalah...',
    practiceOptions: ['Tanda titik (.)', 'Tanda tanya (?)', 'Tanda koma (,)', 'Tanda seru (!)'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Benar! Kata "Di mana" menunjukkan kalimat tanya.',
    practiceFeedbackRetry: 'Perhatikan kata tanya "Di mana" di awal kalimat ya.',
  },
  {
    materialId: 'bi-g3-c1-s2-dongeng-fabel',
    subjectId: 'bahasa-indonesia',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Membaca Cerita & Menyusun Kalimat',
    subchapterOrder: 2,
    subchapterTitle: 'Tokoh & Amanat Dongeng Fabel',
    title: 'Menemukan Tokoh, Latar, dan Pesan Moral dalam Fabel',
    explanation:
      'Fabel adalah cerita dongeng yang tokohnya adalah hewan-hewan yang bisa berbicara dan bertingkah laku seperti manusia. Dari setiap fabel kita dapat memetik amanat atau pesan kebaikan.',
    exampleQuestion: 'Dalam fabel "Semut dan Belalang", apa amanat yang kita pelajari?',
    exampleSteps: ['Amati kebiasaan Semut yang rajin menabung makanan sebelum musim hujan.', 'Simpulkan nilai kebaikan bagi kehidupan sehari-hari.'],
    exampleAnswer: 'Kita harus rajin bekerja dan bersiap sejak dini, tidak bermalas-malasan.',
    summaryPoints: ['Tokoh adalah pelaku dalam cerita.', 'Amanat adalah pesan kebaikan dari pengarang.'],
    practicePrompt: 'Dongeng yang tokoh-tokohnya berupa hewan disebut...',
    practiceOptions: ['Biografi', 'Fabel', 'Berita', 'Laporan'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Tepat! Fabel adalah dongeng bertokoh hewan.',
    practiceFeedbackRetry: 'Ingat kisah Kancil atau Semut dan Belalang — jenis dongengnya bernama Fabel!',
  },
  {
    materialId: 'bi-g4-c1-s1-ide-pokok',
    subjectId: 'bahasa-indonesia',
    grade: 4,
    chapterNumber: 1,
    chapterTitle: 'Menemukan Ide Pokok & Sinonim',
    subchapterOrder: 1,
    subchapterTitle: 'Ide Pokok Paragraf',
    title: 'Cara Jitu Menemukan Ide Pokok & Kalimat Penjelas',
    explanation:
      'Ide pokok adalah gagasan utama yang dibahas pada suatu paragraf. Kalimat yang memuat ide pokok disebut kalimat utama, sedangkan kalimat lainnya adalah kalimat penjelas.',
    exampleQuestion: 'Di manakah letak kalimat utama pada paragraf deduktif?',
    exampleSteps: ['Kenali kata "deduktif" (di depan/awal).', 'Kalimat utama berada di kalimat pertama paragraf.'],
    exampleAnswer: 'Di awal (kalimat pertama) paragraf.',
    summaryPoints: ['Ide pokok = inti paragraf.', 'Kalimat penjelas mendukung dan merinci ide pokok.'],
    practicePrompt: 'Kalimat yang menjelaskan rincian dari ide pokok disebut...',
    practiceOptions: ['Kalimat judul', 'Kalimat penjelas', 'Kalimat pembuka', 'Kalimat tanya'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Hebat! Kalimat penjelas memberikan detail bagi ide pokok.',
    practiceFeedbackRetry: 'Kalimat pendukung setelah kalimat utama bernama kalimat penjelas.',
  },

  // ===========================================================================
  // BAHASA INGGRIS — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'en-g3-c1-s1-food-drinks',
    subjectId: 'bahasa-inggris',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'My Favorite Food & Daily Habits',
    subchapterOrder: 1,
    subchapterTitle: 'Food & Drinks Vocabulary',
    title: 'Expressing Likes: I Like Fried Rice and Milk!',
    explanation:
      'Dalam Bahasa Inggris, kita menggunakan "I like..." untuk menyatakan makanan atau minuman kesukaan, dan "I do not like..." jika kurang menyukainya. Untuk bertanya ke teman, ucapkan "Do you like...?"',
    exampleQuestion: 'Bagaimana mengatakan "Saya suka makan pisang dan minum jus jeruk" dalam Bahasa Inggris?',
    exampleSteps: ['Saya suka = I like.', 'Pisang = banana; jus jeruk = orange juice.'],
    exampleAnswer: 'I like eating banana and drinking orange juice.',
    summaryPoints: ['I like ... = Saya suka ...', 'Do you like milk? -> Yes, I do / No, I do not.'],
    practicePrompt: 'Temanmu bertanya: "Do you like apples?" Jika kamu suka, jawaban yang benar adalah...',
    practiceOptions: ['Yes, I am', 'Yes, I do', 'No, I am not', 'Good morning'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Awesome! Pertanyaan "Do you..." dijawab "Yes, I do."',
    practiceFeedbackRetry: 'Perhatikan kata awal pertanyaannya: "Do you...", jadi jawabannya memakai "do"!',
  },
  {
    materialId: 'en-g4-c1-s1-greetings',
    subjectId: 'bahasa-inggris',
    grade: 4,
    chapterNumber: 1,
    chapterTitle: 'Greetings & Daily Routines',
    subchapterOrder: 1,
    subchapterTitle: 'Friendly Greetings Around the Clock',
    title: 'Polite Greetings & Telling Daily Routines',
    explanation:
      'Sapaan Bahasa Inggris menyesuaikan waktu: Good morning (pagi), Good afternoon (siang), Good evening (sore/malam saat bertemu), dan Good night (saat berpisah tidur).',
    exampleQuestion: 'Sapaan apa yang tepat pukul 13.00 siang?',
    exampleSteps: ['Pukul 13.00 sudah melewati jam 12 siang.', 'Gunakan "Good afternoon".'],
    exampleAnswer: 'Good afternoon!',
    summaryPoints: ['Good morning = pagi', 'Good afternoon = siang', 'Good evening = sore/petang'],
    practicePrompt: 'Sapaan yang tepat saat bertemu guru pukul 07.15 pagi adalah...',
    practiceOptions: ['Good night', 'Good afternoon', 'Good morning', 'Good evening'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Great job! "Good morning" untuk pagi hari.',
    practiceFeedbackRetry: 'Pukul 07.15 adalah pagi hari (morning).',
  },

  // ===========================================================================
  // IPAS (ILMU PENGETAHUAN ALAM & SOSIAL) — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'ipas-g3-c1-s1-makhluk-hidup',
    subjectId: 'ipas',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Ayo Kenali Hewan & Lingkungan Sekitar',
    subchapterOrder: 1,
    subchapterTitle: 'Ciri-Ciri Makhluk Hidup',
    title: 'Ciri-Ciri Makhluk Hidup & Daur Hidup Hewan',
    explanation:
      'Manusia, hewan, dan tumbuhan adalah makhluk hidup. Ciri utamanya adalah bernapas, bergerak, tumbuh besar, makan/minum, berkembang biak, dan peka terhadap rangsang. Kupu-kupu mengalami metamorfosis sempurna: telur -> ulat -> kepompong -> kupu-kupu.',
    exampleQuestion: 'Sebutkan urutan daur hidup kupu-kupu secara berurutan!',
    exampleSteps: ['Dimulai dari telur yang menempel di daun.', 'Menetas menjadi ulat (larva), lalu menjadi kepompong (pupa), hingga dewasa menjadi kupu-kupu.'],
    exampleAnswer: 'Telur -> Ulat (Larva) -> Kepompong (Pupa) -> Kupu-kupu',
    summaryPoints: [
      'Makhluk hidup bernapas, makan, bergerak, tumbuh, dan berkembang biak.',
      'Metamorfosis sempurna melewati fase kepompong (contoh: kupu-kupu & katak).',
    ],
    practicePrompt: 'Tahap setelah ulat (larva) pada daur hidup kupu-kupu adalah...',
    practiceOptions: ['Telur', 'Kepompong (Pupa)', 'Kupu-kupu dewasa', 'Berudu'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Hebat! Ulat akan membungkus diri menjadi kepompong sebelum menjadi kupu-kupu cantik.',
    practiceFeedbackRetry: 'Ingat urutan: Telur -> Ulat -> Kepompong -> Kupu-kupu.',
  },
  {
    materialId: 'ipas-g3-c1-s2-denah-lingkungan',
    subjectId: 'ipas',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Ayo Kenali Hewan & Lingkungan Sekitar',
    subchapterOrder: 2,
    subchapterTitle: 'Arah Mata Angin & Denah',
    title: 'Membaca Arah Mata Angin & Denah Sekolah',
    explanation:
      'Denah membantu kita menemukan lokasi tempat dengan mudah. Empat arah mata angin utama adalah Utara (atas peta), Selatan (bawah), Timur (tempat matahari terbit), dan Barat (tempat matahari terbenam).',
    exampleQuestion: 'Jika kamu menghadap matahari terbit (Timur), arah manakah yang ada di belakang punggungmu?',
    exampleSteps: ['Matahari terbit di Timur.', 'Arah yang berlawanan dengan Timur adalah Barat.'],
    exampleAnswer: 'Arah Barat',
    summaryPoints: ['Matahari terbit di Timur dan terbenam di Barat.', 'Kompas selalu menunjuk arah Utara dan Selatan.'],
    practicePrompt: 'Alat yang digunakan penjelajah untuk menunjukkan arah mata angin adalah...',
    practiceOptions: ['Termometer', 'Kompas', 'Penggaris', 'Stopwatch'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Tepat! Kompas memiliki jarum magnet penunjuk arah Utara-Selatan.',
    practiceFeedbackRetry: 'Alat penunjuk arah mata angin bernama Kompas.',
  },
  {
    materialId: 'ipas-g4-c1-s1-fotosintesis',
    subjectId: 'ipas',
    grade: 4,
    chapterNumber: 1,
    chapterTitle: 'Tumbuhan Sumber Kehidupan & Budaya Nusantara',
    subchapterOrder: 1,
    subchapterTitle: 'Fotosintesis Tumbuhan',
    title: 'Rahasia Dapur Hijau: Proses Fotosintesis Tumbuhan',
    explanation:
      'Tumbuhan memasak makanannya sendiri di daun menggunakan cahaya matahari, air dari akar, karbon dioksida dari udara, dan zat hijau daun (klorofil). Hasilnya adalah karbohidrat dan gas oksigen yang kita hirup.',
    exampleQuestion: 'Apa saja 3 bahan utama yang dibutuhkan daun untuk berfotosintesis?',
    exampleSteps: ['Air diserap akar.', 'Karbon dioksida masuk lewat stomata daun.', 'Energi cahaya matahari ditangkap klorofil.'],
    exampleAnswer: 'Air, Karbon Dioksida, dan Cahaya Matahari (dibantu klorofil).',
    summaryPoints: ['Klorofil adalah zat hijau daun.', 'Fotosintesis menghasilkan makanan dan oksigen (O₂).'],
    practicePrompt: 'Gas segar yang dilepaskan tumbuhan saat berfotosintesis adalah...',
    practiceOptions: ['Oksigen', 'Asap', 'Helium', 'Karbon monoksida'],
    practiceCorrectIndex: 0,
    practiceFeedbackCorrect: 'Benar! Oksigen sangat penting bagi pernapasan makhluk hidup.',
    practiceFeedbackRetry: 'Gas segar yang kita hirup dari tumbuhan bernama Oksigen.',
  },

  // ===========================================================================
  // PENDIDIKAN PANCASILA — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'ppkn-g3-c1-s1-hak-kewajiban',
    subjectId: 'ppkn',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Indahnya Kebersamaan & Nilai Pancasila',
    subchapterOrder: 1,
    subchapterTitle: 'Hak & Kewajiban di Sekolah',
    title: 'Seimbang Melaksanakan Kewajiban dan Menerima Hak',
    explanation:
      'Kewajiban adalah sesuatu yang harus kita lakukan dengan penuh tanggung jawab, sedangkan hak adalah sesuatu yang layak kita terima. Di sekolah, kita wajib menjaga kebersihan kelas agar mendapat hak belajar di ruang yang nyaman.',
    exampleQuestion: 'Sebutkan satu contoh kewajiban dan satu contoh hak siswa di sekolah!',
    exampleSteps: ['Kewajiban: mengikuti upacara, piket kelas, dan menghormati guru.', 'Hak: mendapat ilmu pelajaran dan menggunakan perpustakaan.'],
    exampleAnswer: 'Kewajiban: piket kebersihan kelas; Hak: belajar di kelas yang bersih dan nyaman.',
    summaryPoints: ['Dahulukan kewajiban sebelum menuntut hak.', 'Hak dan kewajiban harus berjalan seimbang.'],
    practicePrompt: 'Manakah yang merupakan KEWAJIBAN siswa di sekolah?',
    practiceOptions: ['Mendapat nilai rapor', 'Meminjam buku perpustakaan', 'Menjaga kebersihan ruang kelas', 'Mendapat penjelasan dari guru'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Mantap! Menjaga kebersihan kelas adalah tanggung jawab (kewajiban) bersama.',
    practiceFeedbackRetry: 'Kewajiban adalah hal yang harus kita kerjakan, bukan yang kita terima.',
  },
  {
    materialId: 'ppkn-g4-c1-s1-lambang-garuda',
    subjectId: 'ppkn',
    grade: 4,
    chapterNumber: 1,
    chapterTitle: 'Makna Lambang Garuda Pancasila',
    subchapterOrder: 1,
    subchapterTitle: 'Lima Simbol Sila Pancasila',
    title: 'Memahami 5 Simbol Perisai Garuda & Pengamalannya',
    explanation:
      'Perisai Burung Garuda memuat 5 simbol: Bintang (Sila 1), Rantai Emas (Sila 2), Pohon Beringin (Sila 3), Kepala Banteng (Sila 4), serta Padi dan Kapas (Sila 5).',
    exampleQuestion: 'Kegiatan bermusyawarah memilih ketua kelas sesuai dengan sila ke berapa?',
    exampleSteps: ['Musyawarah untuk mufakat adalah ciri demokrasi Pancasila.', 'Dilambangkan oleh Kepala Banteng (Sila ke-4).'],
    exampleAnswer: 'Sila ke-4 Pancasila (Kerakyatan yang dipimpin oleh hikmat kebijaksanaan...).',
    summaryPoints: ['Sila 3 = Pohon Beringin (Persatuan).', 'Sila 4 = Kepala Banteng (Musyawarah).'],
    practicePrompt: 'Simbol Pohon Beringin melambangkan Pancasila sila ke...',
    practiceOptions: ['Satu', 'Dua', 'Tiga', 'Lima'],
    practiceCorrectIndex: 2,
    practiceFeedbackCorrect: 'Betul! Pohon Beringin melambangkan Sila ke-3: Persatuan Indonesia.',
    practiceFeedbackRetry: 'Pohon Beringin yang rindang menaungi persatuan -> Sila ke-3.',
  },

  // ===========================================================================
  // PENDIDIKAN AGAMA — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'agama-g3-c1-s1-jujur-santun',
    subjectId: 'pendidikan-agama',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Akhlak Mulia & Kasih Sayang Sesama',
    subchapterOrder: 1,
    subchapterTitle: 'Sikap Jujur, Syukur & Toleransi',
    title: 'Meneladani Kejujuran, Rasa Syukur & Hormat kepada Orang Tua',
    explanation:
      'Bersikap jujur berarti berkata dan berbuat sesuai kenyataan. Anak yang jujur, rajin berdoa, bersyukur atas nikmat Tuhan, serta menyayangi orang tua dan menghormati teman berbeda keyakinan akan membawa kedamaian di mana pun berada.',
    exampleQuestion: 'Kamu menemukan dompet teman terjatuh di halaman sekolah. Sikap terpuji apa yang harus dilakukan?',
    exampleSteps: ['Ambil dompet dengan niat amanah (menjaga titipan).', 'Segera serahkan ke guru piket atau langsung kepada pemiliknya.'],
    exampleAnswer: 'Mengembalikannya segera kepada pemiliknya atau menyerahkannya ke guru.',
    summaryPoints: [
      'Jujur membuat kita dipercaya oleh orang tua, guru, dan teman.',
      'Bersyukur dilakukan lewat doa dan menjaga pemberian Tuhan dengan baik.',
      'Saling menghormati antarumat beragama menciptakan kerukunan.',
    ],
    practicePrompt: 'Mengucapkan terima kasih dan berdoa sebelum makan merupakan wujud sikap...',
    practiceOptions: ['Sombong', 'Bersyukur kepada Tuhan', 'Tergesa-gesa', 'Acuh tak acuh'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Alhamdulillah / Puji Tuhan! Berdoa sebelum makan adalah tanda syukur yang mulia.',
    practiceFeedbackRetry: 'Berdoa atas rezeki makanan menunjukkan rasa terima kasih (bersyukur).',
  },

  // ===========================================================================
  // SENI BUDAYA — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'seni-g3-c1-s1-warna-irama',
    subjectId: 'seni-budaya',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Kreasi Warna, Irama & Tari Nusantara',
    subchapterOrder: 1,
    subchapterTitle: 'Warna Primer, Sekunder & Pola Irama',
    title: 'Mencampur Warna Dasar & Mengenal Pola Irama Lagu Anak',
    explanation:
      'Dalam seni rupa ada tiga warna primer (utama): Merah, Kuning, dan Biru. Jika dua warna primer dicampur, lahirlah warna sekunder: Merah + Kuning = Oranye, Kuning + Biru = Hijau, dan Merah + Biru = Ungu!',
    exampleQuestion: 'Warna baru apa yang muncul jika kita mencampur cat air Kuning dan Biru?',
    exampleSteps: ['Siapkan cat kuning dan biru di palet.', 'Aduk keduanya secara merata hingga berubah menjadi warna daun segar.'],
    exampleAnswer: 'Warna Hijau (warna sekunder).',
    summaryPoints: [
      'Warna primer: Merah, Kuning, Biru.',
      'Warna sekunder: Oranye, Hijau, Ungu.',
      'Pola irama adalah panjang-pendek bunyi ketukan dalam sebuah lagu.',
    ],
    practicePrompt: 'Campuran warna primer Merah dan Biru akan menghasilkan warna...',
    practiceOptions: ['Hijau', 'Ungu', 'Cokelat muda', 'Putih'],
    practiceCorrectIndex: 1,
    practiceFeedbackCorrect: 'Kreatif! Merah dicampur Biru menghasilkan warna Ungu yang indah.',
    practiceFeedbackRetry: 'Ingat pasangan warna: Kuning+Biru=Hijau, Merah+Kuning=Oranye, Merah+Biru=Ungu!',
  },

  // ===========================================================================
  // MATA PELAJARAN TAMBAHAN (KODING ANAK, LITERASI DIGITAL & PJOK) — KELAS 1–6
  // ===========================================================================
  {
    materialId: 'tambahan-g3-c1-s1-berpikir-komputasional',
    subjectId: 'tambahan',
    grade: 3,
    chapterNumber: 1,
    chapterTitle: 'Koding Anak, Keamanan Digital & Gerak Sehat',
    subchapterOrder: 1,
    subchapterTitle: 'Algoritma & Urutan Langkah Koding',
    title: 'Mengenal Algoritma: Memberi Instruksi Berurutan untuk Robot!',
    explanation:
      'Algoritma adalah urutan langkah yang jelas dan teratur untuk menyelesaikan suatu tugas — sama seperti resep membuat roti lapis atau memberi perintah maju-belok kepada robot kecil agar sampai ke bintang tujuan!',
    exampleQuestion: 'Susun algoritma sederhana agar robot melangkah ke depan 2 kotak lalu belok kanan!',
    exampleSteps: ['Langkah 1: Maju 1 langkah.', 'Langkah 2: Maju 1 langkah.', 'Langkah 3: Putar ke kanan 90 derajat.'],
    exampleAnswer: 'MAJU -> MAJU -> BELOK KANAN',
    summaryPoints: [
      'Algoritma adalah daftar langkah berurutan untuk memecahkan masalah.',
      'Urutan perintah harus tepat agar robot tidak salah arah.',
      'Selalu jaga rahasia kata sandi saat belajar di dunia digital.',
    ],
    practicePrompt: 'Urutan langkah yang teratur dan jelas untuk menyelesaikan tugas dalam koding disebut...',
    practiceOptions: ['Algoritma', 'Baterai', 'Layar sentuh', 'Kertas'],
    practiceCorrectIndex: 0,
    practiceFeedbackCorrect: 'Keren sekali, Coder Cilik! Algoritma adalah fondasi semua program komputer.',
    practiceFeedbackRetry: 'Istilah koding untuk urutan langkah sistematis adalah Algoritma!',
  },
];

/**
 * Menghasilkan daftar materi lengkap untuk Kelas 1 sampai Kelas 6 pada seluruh 8 mata pelajaran.
 * Menjamin setiap siswa Kelas 1–6 di setiap 8 mata pelajaran selalu memiliki materi terstruktur yang siap dipelajari.
 */
function buildFullGrade1To6Catalog(): LearningMaterialRecord[] {
  const baseRecords = CORE_CURRICULUM_SPECS.map(toRecord);
  const existingPairs = new Set(baseRecords.map((r) => `${r.subjectId}::${r.grade}`));

  const subjectTemplates: Record<
    string,
    {
      chapterTitle: (g: number) => string;
      subchapterTitle: (g: number) => string;
      title: (g: number) => string;
      explanation: (g: number) => string;
      exampleQuestion: (g: number) => string;
      exampleSteps: string[];
      exampleAnswer: string;
      summaryPoints: string[];
      practicePrompt: (g: number) => string;
      practiceOptions: string[];
      practiceCorrectIndex: number;
      feedbackCorrect: string;
      feedbackRetry: string;
    }
  > = {
    'bahasa-indonesia': {
      chapterTitle: (g) => `Literasi & Membaca Ceria Kelas ${g}`,
      subchapterTitle: (g) => (g <= 2 ? 'Membaca Suku Kata & Cerita Pendek' : 'Memahami Bacaan & Kosakata Baku'),
      title: (g) => `Memahami Cerita & Menyusun Kalimat Rapi (Kelas ${g})`,
      explanation: (g) =>
        `Pada jenjang Kelas ${g} SD, kita melatih keterampilan membaca teliti untuk menemukan tokoh, peristiwa penting, serta menyusun kalimat dengan ejaan Bahasa Indonesia yang jelas dan santun.`,
      exampleQuestion: () => 'Kalimat manakah yang menggunakan huruf kapital dengan benar?',
      exampleSteps: ['Huruf pertama di awal kalimat wajib kapital.', 'Nama orang dan nama kota juga diawali huruf kapital.'],
      exampleAnswer: 'Bima dan Naila pergi ke Bandung pada hari Minggu.',
      summaryPoints: [
        'Membaca dengan teliti membantu menangkap informasi utama bacaan.',
        'Gunakan huruf kapital pada awal kalimat, nama orang, hari, dan kota.',
      ],
      practicePrompt: () => 'Penulisan nama kota yang benar sesuai ejaan Bahasa Indonesia adalah...',
      practiceOptions: ['surabaya', 'Surabaya', 'sURABAYA', 'SURAbaya'],
      practiceCorrectIndex: 1,
      feedbackCorrect: 'Tepat sekali! Nama kota diawali huruf kapital: Surabaya.',
      feedbackRetry: 'Ingat aturan huruf kapital: hanya huruf pertamanya yang kapital ya!',
    },
    'bahasa-inggris': {
      chapterTitle: (g) => `Fun English Exploration Grade ${g}`,
      subchapterTitle: (g) => (g <= 2 ? 'Colors, Numbers & Classroom' : 'Everyday Conversation & Reading'),
      title: (g) => `Kosakata & Percakapan Sehari-hari (Kelas ${g})`,
      explanation: (g) =>
        `Di Kelas ${g}, kita berlatih menyapa teman, menyebutkan benda sekitar, dan merangkai kalimat sederhana Bahasa Inggris dengan percaya diri setiap hari.`,
      exampleQuestion: () => 'Bagaimana cara mengucapkan terima kasih dengan sopan dalam Bahasa Inggris?',
      exampleSteps: ['Gunakan ungkapan "Thank you very much!"', 'Teman bisa membalas "You are welcome!"'],
      exampleAnswer: 'Thank you very much!',
      summaryPoints: [
        'Thank you = Terima kasih; Sorry = Maaf; Please = Tolong.',
        'Latih pengucapan kosakata dengan suara lantang agar cepat hafal.',
      ],
      practicePrompt: () => 'Jika teman membantumu mengambil pensil yang jatuh, kamu mengucapkan...',
      practiceOptions: ['Goodbye', 'Thank you', 'Good night', 'See you'],
      practiceCorrectIndex: 1,
      feedbackCorrect: 'Wonderful! "Thank you" artinya terima kasih.',
      feedbackRetry: 'Ucapan terima kasih dalam Bahasa Inggris adalah "Thank you".',
    },
    ipas: {
      chapterTitle: (g) => `Eksplorasi Alam & Lingkungan Kelas ${g}`,
      subchapterTitle: (g) => (g <= 2 ? 'Mengenal Tubuh & Lingkungan Sehat' : 'Energi, Ekosistem & Keragaman Indonesia'),
      title: (g) => `Menjaga Alam & Mengenal Energi Sekitar (Kelas ${g})`,
      explanation: (g) =>
        `Materi IPAS Kelas ${g} mengajak kita mengamati alam sekitar, sumber energi (matahari, air, angin), serta bagaimana manusia hidup rukun menjaga kelestarian lingkungan Nusantara.`,
      exampleQuestion: () => 'Sebutkan sumber energi panas dan cahaya terbesar bagi kehidupan di Bumi!',
      exampleSteps: ['Amati benda langit yang menerangi Bumi di siang hari.', 'Sinarnya membantu tumbuhan berfotosintesis dan mengeringkan pakaian.'],
      exampleAnswer: 'Matahari',
      summaryPoints: [
        'Matahari adalah sumber energi panas dan cahaya utama di Bumi.',
        'Hemat air dan listrik membantu menjaga kelestarian alam.',
      ],
      practicePrompt: () => 'Sumber energi utama yang membantu tumbuhan membuat makanan di daun adalah...',
      practiceOptions: ['Cahaya Matahari', 'Batu kerikil', 'Plastik', 'Kertas'],
      practiceCorrectIndex: 0,
      feedbackCorrect: 'Keren! Cahaya matahari adalah sumber energi terbesar di Bumi.',
      feedbackRetry: 'Tumbuhan membutuhkan sinar terang dari langit di siang hari, yaitu Cahaya Matahari!',
    },
    ppkn: {
      chapterTitle: (g) => `Karakter Pancasila & Gotong Royong Kelas ${g}`,
      subchapterTitle: () => 'Gotong Royong & Sikap Saling Menghargai',
      title: (g) => `Menerapkan Gotong Royong & Aturan Bersama (Kelas ${g})`,
      explanation: (g) =>
        `Di Kelas ${g}, kita membiasakan sikap tolong-menolong, menghargai perbedaan suku dan pendapat teman, serta menaati aturan bersama di rumah dan sekolah.`,
      exampleQuestion: () => 'Mengapa gotong royong membersihkan kelas membuat pekerjaan terasa lebih ringan?',
      exampleSteps: ['Pekerjaan dibagi rata ke seluruh anggota kelompok.', 'Semua siswa bekerja bersama sehingga lebih cepat selesai.'],
      exampleAnswer: 'Karena dikerjakan bersama-sama sehingga lebih cepat, ringan, dan mempererat persahabatan.',
      summaryPoints: [
        'Gotong royong adalah ciri khas persatuan bangsa Indonesia.',
        'Mematuhi aturan membuat suasana belajar aman dan nyaman.',
      ],
      practicePrompt: () => 'Saat teman berbeda pendapat dalam diskusi kelompok, sikap terbaik kita adalah...',
      practiceOptions: ['Memarahi teman', 'Mendengarkan dengan sopan', 'Meninggalkan kelompok', 'Menertawakannya'],
      practiceCorrectIndex: 1,
      feedbackCorrect: 'Bijaksana sekali! Mendengarkan pendapat teman mencerminkan nilai Pancasila.',
      feedbackRetry: 'Dalam musyawarah, kita selalu mendengarkan pendapat teman dengan sopan.',
    },
    'pendidikan-agama': {
      chapterTitle: (g) => `Budi Pekerti & Ibadah Anak Sholeh/Beriman Kelas ${g}`,
      subchapterTitle: () => 'Doa Harian, Kasih Sayang & Kejujuran',
      title: (g) => `Membiasakan Doa, Syukur & Berbuat Baik (Kelas ${g})`,
      explanation: (g) =>
        `Pembelajaran Pendidikan Agama Kelas ${g} menanamkan kebiasaan berdoa sebelum belajar, berkata jujur, menyayangi keluarga, serta berbagi kepada teman yang membutuhkan.`,
      exampleQuestion: () => 'Apa yang sebaiknya kita lakukan sebelum memulai kegiatan belajar setiap pagi?',
      exampleSteps: ['Duduk tenang dengan sikap sopan.', 'Berdoa memohon ilmu yang bermanfaat kepada Tuhan Yang Maha Esa.'],
      exampleAnswer: 'Berdoa memohon kemudahan dan keberkahan ilmu.',
      summaryPoints: [
        'Awali setiap kebaikan dan belajar dengan berdoa.',
        'Berkata santun kepada orang tua dan guru adalah akhlak terpuji.',
      ],
      practicePrompt: () => 'Perilaku yang mencerminkan kasih sayang kepada sesama di sekolah adalah...',
      practiceOptions: ['Berbagi alat tulis dengan teman yang lupa membawa', 'Mengejek teman yang kesulitan', 'Merusak tanaman sekolah', 'Berbicara kasar'],
      practiceCorrectIndex: 0,
      feedbackCorrect: 'Mulia sekali! Saling membantu teman adalah wujud kasih sayang.',
      feedbackRetry: 'Pilih sikap yang menolong dan membuat teman merasa senang ya!',
    },
    'seni-budaya': {
      chapterTitle: (g) => `Eksplorasi Seni Rupa, Musik & Tari Kelas ${g}`,
      subchapterTitle: () => 'Bentuk, Warna & Alat Musik Tradisional',
      title: (g) => `Berkarya Kreatif dengan Warna & Musik Nusantara (Kelas ${g})`,
      explanation: (g) =>
        `Seni Budaya Kelas ${g} melatih imajinasi lewat menggambar dekoratif, mengenal alat musik tradisional Indonesia seperti angklung dan gamelan, serta gerak tari yang ceria.`,
      exampleQuestion: () => 'Alat musik tradisional bambu dari Jawa Barat yang dimainkan dengan cara digoyangkan adalah?',
      exampleSteps: ['Terbuat dari tabung bambu berjenjang.', 'Berbunyi merdu saat digetarkan bersama-sama.'],
      exampleAnswer: 'Angklung',
      summaryPoints: [
        'Angklung adalah warisan budaya musik bambu dari Indonesia.',
        'Karya seni yang indah memadukan warna, bentuk, dan kerapian.',
      ],
      practicePrompt: () => 'Alat musik tradisional dari bambu yang dimainkan dengan digoyangkan adalah...',
      practiceOptions: ['Angklung', 'Piano', 'Biola', 'Trompet'],
      practiceCorrectIndex: 0,
      feedbackCorrect: 'Hebat! Angklung diakui dunia (UNESCO) sebagai warisan budaya Indonesia.',
      feedbackRetry: 'Alat musik bambu dari Jawa Barat bernama Angklung.',
    },
    tambahan: {
      chapterTitle: (g) => `Koding Cilik, Literasi Digital & PJOK Kelas ${g}`,
      subchapterTitle: () => 'Logika Pola, Keamanan Internet & Pola Hidup Sehat',
      title: (g) => `Berpikir Logis, Aman Berinternet & Tubuh Bugar (Kelas ${g})`,
      explanation: (g) =>
        `Mata pelajaran tambahan Kelas ${g} memadukan latihan logika koding dasar, etika keamanan digital anak (tidak membagikan password atau alamat rumah), dan kebiasaan olahraga pemanasan agar tubuh selalu bugar.`,
      exampleQuestion: () => 'Mengapa kita tidak boleh membagikan kata sandi akun belajar kepada orang asing?',
      exampleSteps: ['Kata sandi adalah kunci rahasia akun kita.', 'Menjaga kerahasiaannya melindungi data pribadi dan progres belajar kita.'],
      exampleAnswer: 'Agar akun dan data pribadi tetap aman dari penyalahgunaan.',
      summaryPoints: [
        'Jaga kerahasiaan kata sandi dan minta izin orang tua saat berselancar di internet.',
        'Lakukan pemanasan 5 menit sebelum berolahraga agar otot tidak cedera.',
      ],
      practicePrompt: () => 'Hal yang WAJIB dijaga kerahasiaannya saat menggunakan aplikasi belajar adalah...',
      practiceOptions: ['Nama mata pelajaran favorit', 'Kata sandi (password) akun', 'Warna kesukaan', 'Judul buku cerita'],
      practiceCorrectIndex: 1,
      feedbackCorrect: 'Pintar! Kata sandi bersifat rahasia dan tidak boleh dibagikan ke sembarang orang.',
      feedbackRetry: 'Kunci rahasia akun kita adalah Kata sandi (password).',
    },
  };

  for (const [subjectId, tpl] of Object.entries(subjectTemplates)) {
    for (let grade = 1; grade <= 6; grade += 1) {
      if (existingPairs.has(`${subjectId}::${grade}`)) continue;
      baseRecords.push(
        toRecord({
          materialId: `${subjectId}-g${grade}-c1-s1-utama`,
          subjectId,
          grade,
          chapterNumber: 1,
          chapterTitle: tpl.chapterTitle(grade),
          subchapterOrder: 1,
          subchapterTitle: tpl.subchapterTitle(grade),
          title: tpl.title(grade),
          explanation: tpl.explanation(grade),
          exampleQuestion: tpl.exampleQuestion(grade),
          exampleSteps: tpl.exampleSteps,
          exampleAnswer: tpl.exampleAnswer,
          summaryPoints: tpl.summaryPoints,
          practicePrompt: tpl.practicePrompt(grade),
          practiceOptions: tpl.practiceOptions,
          practiceCorrectIndex: tpl.practiceCorrectIndex,
          practiceFeedbackCorrect: tpl.feedbackCorrect,
          practiceFeedbackRetry: tpl.feedbackRetry,
        })
      );
    }
  }

  return baseRecords;
}

export const DEFAULT_CURRICULUM_MATERIALS: LearningMaterialRecord[] = buildFullGrade1To6Catalog();
