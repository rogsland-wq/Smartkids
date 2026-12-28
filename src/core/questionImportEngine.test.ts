import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attachDuplicateChecks,
  computePaddedCropRect,
  convertAiQuestionsToDrafts,
  detectUploadFormat,
  draftToQuestionInput,
  extractImageTokens,
  htmlWithMarkersToText,
  makeImageToken,
  parseExcelRowsToQuestionDrafts,
  parseTextToQuestionDrafts,
  stripImageTokens,
  validateDraftForQuestionBank,
  validateMagicBytes,
  validateUploadFileMetadata,
} from './questionImportEngine';
import type { AssessmentQuestionRecord } from '../types/app';

test('supports all 6 formats (PDF, DOCX, XLSX, PPTX, JPG, PNG) and validates magic bytes & size', () => {
  assert.equal(detectUploadFormat('ulangan.pdf'), 'pdf');
  assert.equal(detectUploadFormat('latihan.DOCX'), 'docx');
  assert.equal(detectUploadFormat('bank_soal.xlsx'), 'xlsx');
  assert.equal(detectUploadFormat('materi.pptx'), 'pptx');
  assert.equal(detectUploadFormat('gambar.jpg'), 'jpg');
  assert.equal(detectUploadFormat('diagram.png'), 'png');
  assert.equal(detectUploadFormat('script.exe'), null);

  // Magic byte checks
  assert.equal(validateMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'pdf'), true);
  assert.equal(validateMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), 'docx'), true);
  assert.equal(validateMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'png'), true);
  assert.equal(validateMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'jpg'), true);
  // Spoofed extension must fail
  assert.equal(validateMagicBytes(new Uint8Array([0x3c, 0x68, 0x74, 0x6d]), 'pdf'), false);

  // Size checks
  assert.equal(
    validateUploadFileMetadata({ name: 'besar.pdf', size: 20 * 1024 * 1024 }, 'document').valid,
    false
  );
  assert.equal(
    validateUploadFileMetadata({ name: 'gambar.png', size: 6 * 1024 * 1024 }, 'image').valid,
    false
  );
  assert.equal(
    validateUploadFileMetadata({ name: 'gambar.png', size: 1024 * 500 }, 'image').valid,
    true
  );
});

test('parses numbered questions, options, answer keys, and explanations from extracted document text', () => {
  const sampleText = `
1. Hasil dari 15 + 25 adalah ...
A. 30
B. 35
C. 40
D. 45
Kunci Jawaban: C
Pembahasan: 15 ditambah 25 sama dengan 40.

2. Ibu kota negara Indonesia adalah ...
A. Bandung
B. Surabaya
C. Jakarta
D. Medan
`;

  const drafts = parseTextToQuestionDrafts(sampleText, {
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: 'Bab 1: Bilangan',
  });

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].question, 'Hasil dari 15 + 25 adalah ...');
  assert.deepEqual(drafts[0].options, ['30', '35', '40', '45']);
  assert.equal(drafts[0].answerKey.correctIndex, 2);
  assert.equal(drafts[0].hasAnswerKey, true);
  assert.equal(drafts[0].needsKeyReview, false);

  // Second question has NO key -> must require teacher review and NOT fabricate a key
  assert.equal(drafts[1].hasAnswerKey, false);
  assert.equal(drafts[1].needsKeyReview, true);
  assert.equal(drafts[1].answerKey.correctIndex, undefined);
});

test('parses Excel rows across multiple question types and normalizes official subject slugs', () => {
  const { drafts, skippedRows } = parseExcelRowsToQuestionDrafts(
    [
      {
        mata_pelajaran: 'IPA',
        kelas: 4,
        bab: 'Bab 1: Tumbuhan',
        subbab: 'Fotosintesis',
        tipe_soal: 'multiple-choice',
        kesulitan: 'mudah',
        bobot: 10,
        pertanyaan: 'Bagian tumbuhan yang menyerap air dari tanah adalah ...',
        opsi_a: 'Daun',
        opsi_b: 'Akar',
        opsi_c: 'Bunga',
        opsi_d: 'Buah',
        kunci_jawaban: 'B',
        pembahasan: 'Akar berfungsi menyerap air dan mineral dari tanah.',
      },
      {
        mata_pelajaran: 'Matematika',
        kelas: 4,
        tipe_soal: 'true-false',
        pertanyaan: 'Bilangan 12 adalah bilangan genap.',
        kunci_jawaban: 'BENAR',
        pembahasan: '12 habis dibagi 2 sehingga merupakan bilangan genap.',
      },
      {
        pertanyaan: '', // empty row skipped
      },
    ],
    { subjectId: 'matematika', grade: 4, chapterTitle: 'Bab 1' }
  );

  assert.equal(skippedRows, 1);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].subjectId, 'ipas');
  assert.equal(drafts[0].answerKey.correctIndex, 1);
  assert.equal(drafts[1].type, 'true-false');
  assert.equal(drafts[1].answerKey.correctBoolean, true);
});

test('blocks drafts missing answer key or out-of-scope grade and flags duplicates', () => {
  const existingBank: AssessmentQuestionRecord[] = [
    {
      questionId: 'q_existing_1',
      subjectId: 'matematika',
      grade: 4,
      chapterTitle: 'Bab 1',
      subchapterTitle: 'Sub 1',
      type: 'multiple-choice',
      difficulty: 'mudah',
      weight: 10,
      question: 'Hasil dari 15 + 25 adalah ...',
      storyContext: '',
      imageKey: '',
      options: ['30', '35', '40', '45'],
      matchingLeft: [],
      matchingRight: [],
      answerKey: { correctIndex: 2 },
      explanation: '15 + 25 = 40.',
      published: true,
      accessKeys: ['PUB_G4_ALL'],
      authorId: 't1',
      authorName: 'Bu Sari',
    },
  ];

  const drafts = parseTextToQuestionDrafts(
    `1. Hasil dari 15 + 25 adalah ...
A. 30
B. 35
C. 40
D. 45

2. Berapakah hasil dari 9 x 9?
A. 72
B. 81
C. 90
D. 99
Kunci Jawaban: B
Pembahasan: 9 dikali 9 sama dengan 81.`,
    { subjectId: 'matematika', grade: 4, chapterTitle: 'Bab 1' }
  );

  const checked = attachDuplicateChecks(drafts, existingBank);
  assert.equal(checked[0].duplicateOfId, 'q_existing_1');
  assert.equal(checked[1].duplicateOfId, undefined);

  // Draft 0 missing answer key -> blocked
  const v0 = validateDraftForQuestionBank(checked[0], [4]);
  assert.equal(v0.valid, false);
  assert.ok(v0.errors.some((e) => e.toLowerCase().includes('kunci jawaban')));

  // Draft 1 valid for grade 4, blocked if teacher only has grade 2
  assert.equal(validateDraftForQuestionBank(checked[1], [4]).valid, true);
  assert.equal(validateDraftForQuestionBank(checked[1], [2]).valid, false);
});

test('image marker helpers encode, extract, strip tokens and preserve DOCX HTML order', () => {
  const token = makeImageToken('docx_0');
  assert.equal(token, '[[SKA_IMG_docx_0]]');
  assert.deepEqual(extractImageTokens(`Teks ${token} dan [[SKA_IMG_docx_1]]`), ['docx_0', 'docx_1']);
  assert.equal(stripImageTokens(`Perhatikan ${token} berikut!`), 'Perhatikan berikut!');

  const html = `<p>1. Perhatikan bangun berikut:</p><p><img src="${makeImageToken('docx_0')}" /></p><p>A. Persegi</p><p>B. Segitiga</p>`;
  const text = htmlWithMarkersToText(html);
  const lines = text.split('\n').filter(Boolean);
  assert.deepEqual(lines, [
    '1. Perhatikan bangun berikut:',
    '[[SKA_IMG_docx_0]]',
    'A. Persegi',
    'B. Segitiga',
  ]);
});

test('matches stem images to their exact question and leaves zero token leaks', () => {
  const docText = `
1. Perhatikan gambar berikut!
[[SKA_IMG_docx_0]]
Nama bangun datar pada gambar adalah ...
A. Segitiga
B. Persegi
C. Lingkaran
D. Trapesium
Kunci Jawaban: B
Pembahasan: Bangun tersebut memiliki 4 sisi sama panjang.

2. Hitung luas bangun di bawah ini: [[SKA_IMG_docx_1]]
A. 12 cm2
B. 24 cm2
C. 36 cm2
D. 48 cm2
Kunci Jawaban: B
Pembahasan: Rumus luas sesuai gambar.

3. Hasil dari 8 + 7 adalah ...
A. 14
B. 15
C. 16
D. 17
Kunci Jawaban: B
Pembahasan: 8 + 7 = 15.
`;

  const drafts = parseTextToQuestionDrafts(docText, {
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: 'Bab 3: Bangun Datar',
  });

  assert.equal(drafts.length, 3);
  assert.equal(drafts[0].matchedImageToken, 'docx_0');
  assert.equal(drafts[1].matchedImageToken, 'docx_1');
  assert.equal(drafts[2].matchedImageToken, undefined);

  for (const d of drafts) {
    assert.ok(!d.question.includes('SKA_IMG_'), `token leaked in question: ${d.question}`);
    assert.ok(!d.explanation.includes('SKA_IMG_'), `token leaked in explanation: ${d.explanation}`);
    for (const opt of d.options) {
      assert.ok(!opt.includes('SKA_IMG_'), `token leaked in option: ${opt}`);
    }
  }
});

test('binds preamble image before Q1 and routes trailing image via Indonesian "di atas" rule', () => {
  const docText = `
[[SKA_IMG_pdf_0]]
1. Bagian tumbuhan pada gambar di atas yang menyerap air adalah ...
A. Daun
B. Akar
C. Batang
D. Bunga
Kunci Jawaban: B
Pembahasan: Akar menyerap air.

[[SKA_IMG_pdf_1]]

2. Perhatikan gambar di atas! Fungsi bagian yang ditunjuk panah adalah ...
A. Bernapas
B. Menyerap air
C. Fotosintesis
D. Perkembangbiakan
Kunci Jawaban: C
Pembahasan: Daun berfungsi untuk fotosintesis.
`;

  const drafts = parseTextToQuestionDrafts(docText, {
    subjectId: 'ipas',
    grade: 4,
    chapterTitle: 'Bab 1: Tumbuhan',
  });

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].matchedImageToken, 'pdf_0');
  assert.equal(drafts[1].matchedImageToken, 'pdf_1');
});

test('keeps trailing image on Q1 when Q1 has no image and references visual cue while Q2 does not say "di atas"', () => {
  const docText = `
1. Perhatikan diagram batang berikut. Berapakah jumlah siswa kelas 4?
A. 20
B. 24
C. 28
D. 32
Kunci Jawaban: C
Pembahasan: Sesuai diagram.
[[SKA_IMG_pptx_0]]

2. Ibu kota Provinsi Jawa Barat adalah ...
A. Bogor
B. Bandung
C. Bekasi
D. Cirebon
Kunci Jawaban: B
Pembahasan: Bandung adalah ibu kota Jawa Barat.
`;

  const drafts = parseTextToQuestionDrafts(docText, {
    subjectId: 'matematika',
    grade: 4,
    chapterTitle: 'Bab 5: Data',
  });

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].matchedImageToken, 'pptx_0');
  assert.equal(drafts[1].matchedImageToken, undefined);
});

test('supports DOC and WEBP formats and validates magic bytes correctly', () => {
  assert.equal(detectUploadFormat('soal_lama.doc'), 'doc');
  assert.equal(detectUploadFormat('hewan.WEBP'), 'webp');

  // OLE2 .doc magic bytes (D0 CF 11 E0 A1 B1 1A E1)
  assert.equal(
    validateMagicBytes(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'doc'),
    true
  );
  // RTF .doc magic bytes ({\rtf)
  assert.equal(
    validateMagicBytes(new Uint8Array([0x7b, 0x5c, 0x72, 0x74, 0x66, 0x31]), 'doc'),
    true
  );
  // Invalid .doc header
  assert.equal(
    validateMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]), 'doc'),
    false
  );

  // WEBP magic bytes (RIFF....WEBP)
  assert.equal(
    validateMagicBytes(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]),
      'webp'
    ),
    true
  );
  // Truncated/spoofed WEBP
  assert.equal(
    validateMagicBytes(
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x41, 0x56, 0x49, 0x20]),
      'webp'
    ),
    false
  );

  assert.equal(
    validateUploadFileMetadata({ name: 'gambar.webp', size: 1024 * 300 }, 'image').valid,
    true
  );
  assert.equal(
    validateUploadFileMetadata({ name: 'arsip.doc', size: 1024 * 400 }, 'document').valid,
    true
  );
});

test('computePaddedCropRect adds margin, clamps edges, handles inverted coords, and rejects tiny boxes', () => {
  // Normal box with 2.5% padding on 1000x1000 canvas
  const rect = computePaddedCropRect([200, 100, 600, 500], 1000, 1000, 0.025);
  assert.deepEqual(rect, { sx: 90, sy: 190, sw: 420, sh: 420 });

  // Edge box clamps safely to canvas bounds
  const clamped = computePaddedCropRect([0, 0, 1000, 1000], 800, 600, 0.05);
  assert.deepEqual(clamped, { sx: 0, sy: 0, sw: 800, sh: 600 });

  // Inverted coordinates are normalized
  const inverted = computePaddedCropRect([500, 400, 200, 100], 1000, 1000, 0);
  assert.deepEqual(inverted, { sx: 100, sy: 200, sw: 300, sh: 300 });

  // Tiny boxes or invalid dimensions are rejected
  assert.equal(computePaddedCropRect([100, 100, 110, 110], 1000, 1000), null);
  assert.equal(computePaddedCropRect([0, 0, 500, 500], 10, 10), null);
  assert.equal(computePaddedCropRect([0, 0, 500], 1000, 1000), null);
});

test('convertAiQuestionsToDrafts preserves shared images, flags low confidence, avoids fake keys, and emits crop requests', () => {
  const { drafts, cropRequests } = convertAiQuestionsToDrafts(
    [
      {
        questionNumber: 1,
        sourcePageNumber: 1,
        questionText: 'Perhatikan gambar berikut! Hewan apakah yang terdapat pada gambar?',
        type: 'multiple-choice',
        difficulty: 'mudah',
        options: ['Anjing', 'Kucing', 'Kelinci', 'Kambing'],
        correctAnswerLetters: ['B'],
        explanation: 'Gambar menunjukkan seekor kucing.',
        matchedImageTokens: ['pdf_0'],
        imageConfidence: 0.96,
        imageMatchStatus: 'verified',
        imageMatchReason: 'Gambar kucing tepat berada di bawah Soal 1.',
      },
      {
        questionNumber: 2,
        sourcePageNumber: 1,
        questionText: 'Berdasarkan gambar yang sama, berapakah jumlah kakinya?',
        type: 'multiple-choice',
        difficulty: 'mudah',
        options: ['2', '4', '6', '8'],
        // No answer key provided -> must NOT fabricate
        matchedImageTokens: ['pdf_0'],
        imageConfidence: 0.62,
        imageMatchStatus: 'verified',
        imageMatchReason: 'Berbagi gambar dengan soal sebelumnya namun perlu dicek.',
      },
      {
        questionNumber: 3,
        sourcePageNumber: 2,
        questionText: 'Amati diagram batang pada halaman ini!',
        type: 'multiple-choice',
        difficulty: 'sedang',
        options: ['10', '20', '30', '40'],
        correctAnswerLetters: ['C'],
        visualCropBoxes: [{ pageNumber: 2, box2d: [150, 100, 550, 900], label: 'Diagram batang' }],
        imageConfidence: 0.88,
        imageMatchStatus: 'verified',
      },
    ],
    {
      subjectId: 'IPA',
      grade: 4,
      chapterTitle: 'Bab 1: Makhluk Hidup',
      sourceFileId: 'qfile_1',
      sourceFileName: 'Soal_IPA.pdf',
    }
  );

  assert.equal(drafts.length, 3);
  assert.equal(drafts[0].subjectId, 'ipas');
  assert.equal(drafts[0].matchedImageToken, 'pdf_0');
  assert.equal(drafts[0].imageMatchStatus, 'verified');
  assert.equal(drafts[0].imageSource, 'document_extraction');
  assert.equal(drafts[0].selectedForPublish, true);
  assert.equal(drafts[0].answerKey.correctIndex, 1);

  // Q2 shares pdf_0 with Q1, has no fake key, and low confidence forces needs_review
  assert.equal(drafts[1].matchedImageToken, 'pdf_0');
  assert.deepEqual(drafts[1].matchedImageTokens, ['pdf_0']);
  assert.equal(drafts[1].hasAnswerKey, false);
  assert.equal(drafts[1].needsKeyReview, true);
  assert.equal(drafts[1].answerKey.correctIndex, undefined);
  assert.equal(drafts[1].imageMatchStatus, 'needs_review');
  assert.equal(drafts[1].needsImageReview, true);
  assert.equal(drafts[1].selectedForPublish, false);

  // Q3 had no embedded token -> emits visual crop request for draftIdx 2
  assert.equal(cropRequests.length, 1);
  assert.equal(cropRequests[0].draftIdx, 2);
  assert.equal(cropRequests[0].crop.pageNumber, 2);

  // draftToQuestionInput forwards optional AI metadata cleanly
  const input = draftToQuestionInput(drafts[0]);
  assert.equal(input.imageSource, 'document_extraction');
  assert.equal(input.imageMatchStatus, 'verified');
  assert.equal(input.imageConfidence, 0.96);
  assert.equal(input.imageMatchReason, 'Gambar kucing tepat berada di bawah Soal 1.');
});

test('allows saving drafts without explanation and fills a valid fallback string', () => {
  const [draft] = parseTextToQuestionDrafts(
    `1. Berapakah hasil dari 7 + 8?
A. 13
B. 14
C. 15
D. 16
Kunci Jawaban: C`,
    { subjectId: 'matematika', grade: 4, chapterTitle: 'Bab 1' }
  );

  draft.explanation = '';
  const validation = validateDraftForQuestionBank(draft, [4]);
  assert.equal(validation.valid, true);
  assert.equal(validation.errors.length, 0);

  const input = draftToQuestionInput(draft);
  assert.ok(input.explanation.length >= 4);
});


