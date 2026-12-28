import type { EduGameId } from '../types/app';

export interface EduGameCatalogItem {
  id: EduGameId;
  title: string;
  subtitle: string;
  subjectId: string;
  subjectName: string;
  badgeLabel: string;
  estimatedMinutes: number;
  accentTheme: 'blue' | 'purple' | 'emerald';
  howToPlay: string;
}

export interface MathGameRound {
  id: string;
  prompt: string;
  options: number[];
  correctAnswer: number;
  hint: string;
}

export interface MemoryPairItem {
  pairId: string;
  leftText: string;
  rightText: string;
  category: string;
}

export interface MemoryCardTile {
  tileId: string;
  pairId: string;
  text: string;
  side: 'left' | 'right';
  category: string;
}

export interface QuickFactRound {
  id: string;
  statement: string;
  isTrue: boolean;
  topic: string;
  explanation: string;
}

export interface EduGameRewardSummary {
  score: number;
  accuracyPercent: number;
  starsEarned: number;
  xpEarned: number;
  predicate: 'Luar Biasa!' | 'Hebat!' | 'Bagus!' | 'Terus Berlatih!';
}

export const EDU_GAME_CATALOG: EduGameCatalogItem[] = [
  {
    id: 'hitung-cepat',
    title: 'Balon Hitung Cepat',
    subtitle: 'Pecahkan soal hitung seru sesuai kelas SD dan kumpulkan kombo bintang!',
    subjectId: 'matematika',
    subjectName: 'Matematika',
    badgeLabel: 'Adu Cepat Berhitung',
    estimatedMinutes: 3,
    accentTheme: 'blue',
    howToPlay: 'Pilih jawaban paling tepat dari 4 pilihan sebelum nyawa habis. Jawaban beruntun memberi bonus kombo!',
  },
  {
    id: 'memori-ilmu',
    title: 'Kartu Memori Ilmu',
    subtitle: 'Buka dan pasangkan kartu konsep IPAS, Bahasa, dan Pengetahuan SD.',
    subjectId: 'bahasa-indonesia',
    subjectName: 'Bahasa & IPAS',
    badgeLabel: 'Latih Daya Ingat',
    estimatedMinutes: 4,
    accentTheme: 'purple',
    howToPlay: 'Klik 2 kartu untuk mencari pasangan konsep yang cocok. Makin sedikit langkah, makin banyak bintang!',
  },
  {
    id: 'fakta-kilat',
    title: 'Tebak Fakta Kilat',
    subtitle: 'Tentukan apakah fakta sains, alam, dan Pancasila ini Benar atau Salah!',
    subjectId: 'ipas',
    subjectName: 'IPAS & Pancasila',
    badgeLabel: 'Benar atau Salah',
    estimatedMinutes: 3,
    accentTheme: 'emerald',
    howToPlay: 'Baca pernyataan singkat dengan teliti, lalu tekan tombol BENAR atau SALAH untuk membaca penjelasannya.',
  },
];

function createSeededRandom(seed: number): () => number {
  let state = Math.abs(Math.floor(seed)) % 2147483647;
  if (state === 0) state = 12345;
  return () => {
    state = (state * 48271) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function shuffleWithRandom<T>(items: T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildNumericOptions(correct: number, rand: () => number, spread: number): number[] {
  const set = new Set<number>([correct]);
  const offsets = [-spread, -Math.max(1, Math.floor(spread / 2)), -2, -1, 1, 2, Math.max(2, Math.floor(spread / 2)), spread, spread + 2];
  const shuffledOffsets = shuffleWithRandom(offsets, rand);

  for (const offset of shuffledOffsets) {
    if (set.size >= 4) break;
    const candidate = correct + offset;
    if (candidate >= 0 || correct < 0) {
      set.add(candidate);
    }
  }

  let fallback = 1;
  while (set.size < 4) {
    set.add(correct + fallback);
    fallback += 1;
  }

  return shuffleWithRandom(Array.from(set), rand);
}

/**
 * Membangkitkan ronde permainan "Balon Hitung Cepat" sesuai kelas SD (1-6).
 */
export function generateMathGameRounds(
  grade: number,
  roundCount = 8,
  seed = Date.now()
): MathGameRound[] {
  const safeGrade = Math.max(1, Math.min(6, Math.round(grade || 4)));
  const safeCount = Math.max(3, Math.min(12, Math.round(roundCount)));
  const rand = createSeededRandom(seed);
  const rounds: MathGameRound[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    let prompt = '';
    let answer = 0;
    let hint = '';
    let spread = 5;

    if (safeGrade === 1) {
      const isAdd = i % 2 === 0;
      const a = Math.floor(rand() * 10) + 2;
      const b = Math.floor(rand() * 9) + 1;
      if (isAdd) {
        prompt = `${a} + ${b} = ?`;
        answer = a + b;
        hint = `Hitung maju ${b} langkah dari angka ${a}.`;
      } else {
        const big = Math.max(a, b) + 3;
        const small = Math.min(a, b);
        prompt = `${big} − ${small} = ?`;
        answer = big - small;
        hint = `Hitung mundur ${small} langkah dari ${big}.`;
      }
      spread = 4;
    } else if (safeGrade === 2) {
      const mode = i % 3;
      if (mode === 0) {
        const a = Math.floor(rand() * 35) + 15;
        const b = Math.floor(rand() * 25) + 10;
        prompt = `${a} + ${b} = ?`;
        answer = a + b;
        hint = 'Jumlahkan satuan dulu, lalu jumlahkan puluhannya.';
        spread = 8;
      } else if (mode === 1) {
        const a = Math.floor(rand() * 40) + 35;
        const b = Math.floor(rand() * 25) + 8;
        prompt = `${a} − ${b} = ?`;
        answer = a - b;
        hint = 'Kurangkan satuan terlebih dahulu dengan teliti.';
        spread = 8;
      } else {
        const a = Math.floor(rand() * 5) + 2;
        const b = Math.floor(rand() * 6) + 2;
        prompt = `${a} × ${b} = ?`;
        answer = a * b;
        hint = `${a} × ${b} sama dengan menjumlahkan ${b} sebanyak ${a} kali.`;
        spread = 6;
      }
    } else if (safeGrade === 3) {
      const mode = i % 3;
      if (mode === 0) {
        const a = Math.floor(rand() * 7) + 3;
        const b = Math.floor(rand() * 8) + 2;
        prompt = `${a} × ${b} = ?`;
        answer = a * b;
        hint = `Ingat tabel perkalian ${a}.`;
        spread = 8;
      } else if (mode === 1) {
        const divisor = Math.floor(rand() * 7) + 2;
        const quotient = Math.floor(rand() * 8) + 2;
        const dividend = divisor * quotient;
        prompt = `${dividend} ÷ ${divisor} = ?`;
        answer = quotient;
        hint = `Berapa dikali ${divisor} yang hasilnya ${dividend}?`;
        spread = 4;
      } else {
        const a = Math.floor(rand() * 90) + 110;
        const b = Math.floor(rand() * 80) + 25;
        prompt = `${a} + ${b} = ?`;
        answer = a + b;
        hint = 'Jumlahkan ratusan, puluhan, dan satuannya secara berurutan.';
        spread = 12;
      }
    } else if (safeGrade === 4) {
      const mode = i % 3;
      if (mode === 0) {
        const a = Math.floor(rand() * 9) + 4;
        const b = Math.floor(rand() * 8) + 3;
        const c = Math.floor(rand() * 15) + 5;
        prompt = `(${a} × ${b}) + ${c} = ?`;
        answer = a * b + c;
        hint = 'Kerjakan operasi perkalian di dalam kurung lebih dulu.';
        spread = 10;
      } else if (mode === 1) {
        const sisi = Math.floor(rand() * 11) + 4;
        prompt = `Keliling persegi bersisi ${sisi} cm = ? cm`;
        answer = sisi * 4;
        hint = 'Keliling persegi = 4 × panjang sisi.';
        spread = 8;
      } else {
        const divisor = Math.floor(rand() * 8) + 3;
        const quotient = Math.floor(rand() * 10) + 5;
        prompt = `${divisor * quotient} ÷ ${divisor} = ?`;
        answer = quotient;
        hint = `Bagi ${divisor * quotient} secara merata ke dalam ${divisor} kelompok.`;
        spread = 5;
      }
    } else if (safeGrade === 5) {
      const mode = i % 3;
      if (mode === 0) {
        const p = Math.floor(rand() * 10) + 6;
        const l = Math.floor(rand() * 7) + 4;
        prompt = `Luas persegi panjang ${p} cm × ${l} cm = ? cm²`;
        answer = p * l;
        hint = 'Luas persegi panjang = panjang × lebar.';
        spread = 12;
      } else if (mode === 1) {
        const persen = [10, 20, 25, 50][Math.floor(rand() * 4)];
        const base = ([20, 40, 60, 80, 100, 120, 200][Math.floor(rand() * 7)]);
        prompt = `${persen}% dari ${base} = ?`;
        answer = Math.round((persen / 100) * base);
        hint = `${persen}% berarti ${persen}/100 dikalikan ${base}.`;
        spread = 8;
      } else {
        const base = Math.floor(rand() * 8) + 3;
        prompt = `${base}² + 10 = ?`;
        answer = base * base + 10;
        hint = `${base}² artinya ${base} × ${base}, lalu ditambah 10.`;
        spread = 10;
      }
    } else {
      // Kelas 6
      const mode = i % 3;
      if (mode === 0) {
        const rusuk = Math.floor(rand() * 5) + 3;
        prompt = `Volume kubus berrusuk ${rusuk} cm = ? cm³`;
        answer = rusuk * rusuk * rusuk;
        hint = 'Volume kubus = rusuk × rusuk × rusuk.';
        spread = 15;
      } else if (mode === 1) {
        const a = Math.floor(rand() * 15) + 12;
        const b = Math.floor(rand() * 8) + 4;
        const c = Math.floor(rand() * 5) + 2;
        prompt = `${a} + (${b} × ${c}) = ?`;
        answer = a + b * c;
        hint = 'Dahulukan perkalian sebelum penjumlahan.';
        spread = 10;
      } else {
        const root = Math.floor(rand() * 9) + 4;
        const sq = root * root;
        prompt = `√${sq} × 3 = ?`;
        answer = root * 3;
        hint = `Cari akar kuadrat dari ${sq} terlebih dahulu, lalu kali 3.`;
        spread = 6;
      }
    }

    rounds.push({
      id: `math_g${safeGrade}_${i + 1}`,
      prompt,
      options: buildNumericOptions(answer, rand, spread),
      correctAnswer: answer,
      hint,
    });
  }

  return rounds;
}

const MEMORY_PAIRS_LOWER_SD: MemoryPairItem[] = [
  { pairId: 'p1', leftText: 'Kucing', rightText: 'Hewan Darat', category: 'IPAS' },
  { pairId: 'p2', leftText: 'Ikan', rightText: 'Bernapas Insang', category: 'IPAS' },
  { pairId: 'p3', leftText: 'Matahari', rightText: 'Sumber Cahaya', category: 'IPAS' },
  { pairId: 'p4', leftText: 'Besar ↔', rightText: 'Kecil', category: 'Bahasa' },
  { pairId: 'p5', leftText: 'Siang ↔', rightText: 'Malam', category: 'Bahasa' },
  { pairId: 'p6', leftText: 'Sila 1', rightText: 'Bintang Emas', category: 'Pancasila' },
];

const MEMORY_PAIRS_MIDDLE_SD: MemoryPairItem[] = [
  { pairId: 'm1', leftText: 'Fotosintesis', rightText: 'Klorofil Daun', category: 'IPAS' },
  { pairId: 'm2', leftText: 'Cair → Gas', rightText: 'Menguap', category: 'IPAS' },
  { pairId: 'm3', leftText: 'Gaya Gravitasi', rightText: 'Tarik ke Bumi', category: 'IPAS' },
  { pairId: 'm4', leftText: 'Sinonim Pintar', rightText: 'Cerdas', category: 'Bahasa' },
  { pairId: 'm5', leftText: 'Sila 3', rightText: 'Pohon Beringin', category: 'Pancasila' },
  { pairId: 'm6', leftText: 'Library', rightText: 'Perpustakaan', category: 'B. Inggris' },
];

const MEMORY_PAIRS_UPPER_SD: MemoryPairItem[] = [
  { pairId: 'u1', leftText: 'Paru-paru', rightText: 'Sistem Pernapasan', category: 'IPAS' },
  { pairId: 'u2', leftText: 'Planet Merah', rightText: 'Mars', category: 'IPAS' },
  { pairId: 'u3', leftText: 'Konduksi', rightText: 'Hantaran Panas', category: 'IPAS' },
  { pairId: 'u4', leftText: 'Majas Personifikasi', rightText: 'Benda Seolah Hidup', category: 'Bahasa' },
  { pairId: 'u5', leftText: 'Sila 5', rightText: 'Padi & Kapas', category: 'Pancasila' },
  { pairId: 'u6', leftText: 'Environment', rightText: 'Lingkungan', category: 'B. Inggris' },
];

/**
 * Membangkitkan dek 12 kartu (6 pasang) untuk game "Kartu Memori Ilmu".
 */
export function generateMemoryGameDeck(grade: number, seed = Date.now()): MemoryCardTile[] {
  const safeGrade = Math.max(1, Math.min(6, Math.round(grade || 4)));
  const rand = createSeededRandom(seed);
  const source =
    safeGrade <= 2
      ? MEMORY_PAIRS_LOWER_SD
      : safeGrade <= 4
        ? MEMORY_PAIRS_MIDDLE_SD
        : MEMORY_PAIRS_UPPER_SD;

  const tiles: MemoryCardTile[] = [];
  for (const pair of source) {
    tiles.push({
      tileId: `${pair.pairId}_L`,
      pairId: pair.pairId,
      text: pair.leftText,
      side: 'left',
      category: pair.category,
    });
    tiles.push({
      tileId: `${pair.pairId}_R`,
      pairId: pair.pairId,
      text: pair.rightText,
      side: 'right',
      category: pair.category,
    });
  }

  return shuffleWithRandom(tiles, rand);
}

const FACTS_LOWER_SD: Omit<QuickFactRound, 'id'>[] = [
  {
    statement: 'Tumbuhan membutuhkan air dan cahaya matahari untuk tumbuh subur.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Air dan cahaya matahari membantu tumbuhan membuat makanan.',
  },
  {
    statement: 'Ikan bernapas menggunakan paru-paru seperti kucing.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Ikan bernapas menggunakan insang di dalam air.',
  },
  {
    statement: 'Lambang sila pertama Pancasila adalah Bintang Emas.',
    isTrue: true,
    topic: 'Pancasila',
    explanation: 'Benar! Sila pertama berbunyi Ketuhanan Yang Maha Esa dengan lambang Bintang.',
  },
  {
    statement: 'Matahari terbit dari arah barat pada pagi hari.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Matahari terbit dari arah timur dan terbenam di arah barat.',
  },
  {
    statement: 'Membuang sampah pada tempatnya menjaga lingkungan tetap bersih.',
    isTrue: true,
    topic: 'Pancasila',
    explanation: 'Benar! Kebersihan lingkungan adalah tanggung jawab kita bersama.',
  },
  {
    statement: 'Lawan kata dari "tinggi" adalah "besar".',
    isTrue: false,
    topic: 'Bahasa Indonesia',
    explanation: 'Salah! Lawan kata dari "tinggi" adalah "rendah" atau "pendek".',
  },
  {
    statement: 'Satu minggu terdiri dari 7 hari.',
    isTrue: true,
    topic: 'Matematika',
    explanation: 'Benar! Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, dan Minggu.',
  },
  {
    statement: 'Es batu yang dibiarkan di ruang terbuka akan membeku.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Es batu di suhu ruang akan mencair menjadi air.',
  },
];

const FACTS_MIDDLE_SD: Omit<QuickFactRound, 'id'>[] = [
  {
    statement: 'Proses tumbuhan hijau membuat makanan dengan bantuan cahaya disebut fotosintesis.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Fotosintesis berlangsung di daun yang mengandung klorofil.',
  },
  {
    statement: 'Perubahan wujud dari gas menjadi cair disebut menguap.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Gas menjadi cair disebut mengembun, sedangkan cair menjadi gas disebut menguap.',
  },
  {
    statement: 'Lambang sila ketiga Pancasila adalah Pohon Beringin.',
    isTrue: true,
    topic: 'Pancasila',
    explanation: 'Benar! Pohon Beringin melambangkan Persatuan Indonesia.',
  },
  {
    statement: 'Bunyi dapat merambat dengan cepat di ruang hampa udara.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Bunyi memerlukan medium (padat, cair, atau gas) untuk merambat.',
  },
  {
    statement: 'Kata "rajin" dan "giat" merupakan pasangan sinonim.',
    isTrue: true,
    topic: 'Bahasa Indonesia',
    explanation: 'Benar! Sinonim adalah kata yang memiliki arti sama atau hampir sama.',
  },
  {
    statement: 'Segitiga sama sisi memiliki tiga sudut yang besarnya berbeda-beda.',
    isTrue: false,
    topic: 'Matematika',
    explanation: 'Salah! Ketiga sisi dan ketiga sudut segitiga sama sisi besarnya sama (60°).',
  },
  {
    statement: 'Energi matahari termasuk sumber energi alternatif yang dapat diperbarui.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Energi surya tersedia melimpah dan ramah lingkungan.',
  },
  {
    statement: 'Gotong royong membersihkan kelas mencerminkan pengamalan Pancasila.',
    isTrue: true,
    topic: 'Pancasila',
    explanation: 'Benar! Gotong royong memperkuat persatuan dan kepedulian sosial.',
  },
];

const FACTS_UPPER_SD: Omit<QuickFactRound, 'id'>[] = [
  {
    statement: 'Planet terbesar dalam tata surya kita adalah Jupiter.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Jupiter adalah raksasa gas dengan diameter terbesar di tata surya.',
  },
  {
    statement: 'Rotasi Bumi mengelilingi porosnya menyebabkan terjadinya pergantian musim.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Rotasi Bumi menyebabkan siang dan malam, sedangkan revolusi Bumi menyebabkan pergantian musim.',
  },
  {
    statement: 'Alveolus di dalam paru-paru berfungsi sebagai tempat pertukaran oksigen dan karbon dioksida.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Gelembung-gelembung halus alveolus menukar O₂ dan CO₂ dengan pembuluh darah.',
  },
  {
    statement: 'Indonesia memiliki semboyan Bhinneka Tunggal Ika yang artinya berbeda-beda tetapi tetap satu jua.',
    isTrue: true,
    topic: 'Pancasila',
    explanation: 'Benar! Semboyan ini tertulis pada pita yang dicengkeram Garuda Pancasila.',
  },
  {
    statement: 'Rangkaian listrik seri tetap menyala semua apabila salah satu lampunya putus.',
    isTrue: false,
    topic: 'IPAS',
    explanation: 'Salah! Pada rangkaian seri, jika satu lampu putus maka aliran arus terputus sehingga semua lampu padam.',
  },
  {
    statement: 'Kalimat utama dalam paragraf deduktif terletak di awal paragraf.',
    isTrue: true,
    topic: 'Bahasa Indonesia',
    explanation: 'Benar! Deduktif = di depan (awal), sedangkan induktif = di akhir paragraf.',
  },
  {
    statement: 'Bilangan prima terkecil adalah angka 1.',
    isTrue: false,
    topic: 'Matematika',
    explanation: 'Salah! Bilangan prima terkecil adalah 2 karena hanya memiliki tepat dua faktor: 1 dan dirinya sendiri.',
  },
  {
    statement: 'Besi dan tembaga adalah contoh bahan konduktor panas yang baik.',
    isTrue: true,
    topic: 'IPAS',
    explanation: 'Benar! Logam seperti besi, tembaga, dan aluminium mudah menghantarkan panas.',
  },
];

/**
 * Membangkitkan daftar ronde "Tebak Fakta Kilat" sesuai kelas SD (1-6).
 */
export function generateQuickFactRounds(
  grade: number,
  count = 8,
  seed = Date.now()
): QuickFactRound[] {
  const safeGrade = Math.max(1, Math.min(6, Math.round(grade || 4)));
  const rand = createSeededRandom(seed);
  const pool =
    safeGrade <= 2 ? FACTS_LOWER_SD : safeGrade <= 4 ? FACTS_MIDDLE_SD : FACTS_UPPER_SD;

  return shuffleWithRandom(pool, rand)
    .slice(0, Math.min(count, pool.length))
    .map((item, idx) => ({
      ...item,
      id: `fact_g${safeGrade}_${idx + 1}`,
    }));
}

/**
 * Menghitung skor akhir, bintang, dan XP dari hasil Game Edukasi.
 */
export function calculateEduGameRewards(params: {
  correctCount: number;
  totalRounds: number;
  bestCombo?: number;
  efficiencyBonus?: number;
}): EduGameRewardSummary {
  const total = Math.max(1, Math.round(params.totalRounds));
  const correct = Math.max(0, Math.min(total, Math.round(params.correctCount)));
  const accuracyPercent = Math.round((correct / total) * 100);
  const comboBonus = Math.min(25, Math.max(0, Math.round((params.bestCombo ?? 0) * 3)));
  const effBonus = Math.min(20, Math.max(0, Math.round(params.efficiencyBonus ?? 0)));
  const score = Math.min(100, Math.max(0, accuracyPercent));

  const starsEarned =
    accuracyPercent >= 90 ? 3 : accuracyPercent >= 65 ? 2 : accuracyPercent >= 35 ? 1 : 0;
  const xpEarned = Math.max(15, Math.round(correct * 12 + comboBonus + effBonus));

  const predicate: EduGameRewardSummary['predicate'] =
    accuracyPercent >= 90
      ? 'Luar Biasa!'
      : accuracyPercent >= 75
        ? 'Hebat!'
        : accuracyPercent >= 50
          ? 'Bagus!'
          : 'Terus Berlatih!';

  return {
    score,
    accuracyPercent,
    starsEarned,
    xpEarned,
    predicate,
  };
}
