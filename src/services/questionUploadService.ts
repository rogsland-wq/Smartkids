import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import {
  detectUploadFormat,
  htmlWithMarkersToText,
  makeImageToken,
  parseExcelRowsToQuestionDrafts,
  parseTextToQuestionDrafts,
  stripImageTokens,
  validateMagicBytes,
  validateUploadFileMetadata,
} from '../core/questionImportEngine';
import { auth, db, storage } from '../lib/firebase';
import type {
  ExtractedEmbeddedImage,
  QuestionImportDraft,
  SupportedUploadFormat,
  UploadedFileRecord,
  UploadProgressState,
} from '../types/app';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const CLOUD_CHUNK_BASE64_SIZE = 440_000; // ~330 KB raw per Firestore chunk doc (strictly <= 550k rule limit)
const CLOUD_MAX_CHUNKS = 16; // up to ~5.2 MB full binary file in Cloud Firestore fallback
const CLOUD_MEDIA_MAX_DATAURL_LEN = 460_000;
const CLOUD_MEDIA_MAX_BYTES = 340_000;

// In-session cache so once Storage 404/bucket-not-found is detected, subsequent uploads don't stall
let storageBucketUnavailableInSession = false;
const cloudMediaMemoryCache = new Map<string, string>();

function sanitizeStorageFileName(rawName: string): string {
  const cleaned = rawName
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  return cleaned || 'dokumen';
}

function isStorageBucketFallbackError(error: unknown): boolean {
  const err = error as { code?: string; message?: string };
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'storage/unknown' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unauthorized' ||
    code === 'storage/retry-limit-exceeded' ||
    msg.includes('storage/unknown') ||
    msg.includes('404') ||
    msg.includes('not found') ||
    msg.includes('timeout')
  );
}

export function translateStorageError(error: unknown): string {
  const err = error as { code?: string; message?: string };
  const code = String(err?.code || '');
  const msg = String(err?.message || '');

  if (code === 'storage/unknown' || msg.includes('storage/unknown')) {
    return 'Bucket Firebase Storage belum aktif di proyek ini. Sistem akan otomatis menyimpan ke Cloud Firestore.';
  }
  if (code === 'storage/unauthorized' || msg.includes('storage/unauthorized')) {
    return 'Izin unggah ke Firebase Storage ditolak. Pastikan Anda masuk sebagai Guru/Admin terverifikasi.';
  }
  if (code === 'storage/unauthenticated' || msg.includes('storage/unauthenticated')) {
    return 'Sesi masuk belum aktif. Silakan masuk kembali dengan akun Guru atau Admin.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Kuota penyimpanan cloud telah penuh. Hubungi Admin sekolah.';
  }
  if (code === 'storage/retry-limit-exceeded' || msg.includes('TIMEOUT')) {
    return 'Koneksi ke server penyimpanan terlalu lambat. Periksa koneksi internet lalu coba lagi.';
  }
  if (code === 'storage/canceled') {
    return 'Proses unggah dibatalkan.';
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return 'Bucket Firebase Storage belum dibuat di Firebase Console.';
  }
  return msg || 'Gagal mengunggah file ke penyimpanan cloud.';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let binary = '';
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
    parts.push(binary);
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Mengompres gambar JPG/PNG di browser agar selalu ringan (<340 KB) dan cepat dimuat
 * siswa di perangkat apa pun saat disimpan ke koleksi `/question_media`.
 */
async function compressImageFileToDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; sizeBytes: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gambar tidak dapat dibaca oleh browser.'));
      el.src = objectUrl;
    });

    const maxWidths = [1080, 820, 640];
    const qualities = [0.84, 0.72, 0.58];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.');
    }

    for (const maxDim of maxWidths) {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const q of qualities) {
        const dataUrl = canvas.toDataURL('image/jpeg', q);
        const base64Part = dataUrl.split(',')[1] ?? '';
        const estBytes = Math.ceil((base64Part.length * 3) / 4);
        if (dataUrl.length <= CLOUD_MEDIA_MAX_DATAURL_LEN && estBytes <= CLOUD_MEDIA_MAX_BYTES) {
          return {
            dataUrl,
            mimeType: 'image/jpeg',
            sizeBytes: Math.max(1, estBytes),
          };
        }
      }
    }

    throw new Error(
      'Ukuran gambar terlalu besar untuk disimpan. Silakan perkecil resolusi gambar lalu coba lagi.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function uploadImageToCloudFirestoreMedia(params: {
  file: File;
  onProgress?: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Silakan masuk sebagai Guru atau Admin terlebih dahulu.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Verifikasi email akun Anda terlebih dahulu sebelum mengunggah gambar.');
  }

  params.onProgress?.(25);
  const compressed = await compressImageFileToDataUrl(params.file);
  params.onProgress?.(60);

  const mediaId = `qimg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mediaRef = doc(db, 'question_media', mediaId);

  await setDoc(mediaRef, {
    mediaId,
    fileName: params.file.name.slice(0, 180) || 'gambar_soal.jpg',
    mimeType: compressed.mimeType,
    sizeBytes: compressed.sizeBytes,
    dataUrl: compressed.dataUrl,
    ownerUid: currentUser.uid,
    createdAt: serverTimestamp(),
  });

  cloudMediaMemoryCache.set(mediaId, compressed.dataUrl);
  params.onProgress?.(100);

  return {
    storagePath: `question_media/${mediaId}`,
    downloadUrl: `cloud-media://${mediaId}`,
  };
}

/**
 * Mengunggah file asli ke Firebase Storage (jika bucket aktif).
 */
async function tryUploadToFirebaseStorage(params: {
  file: File;
  folder: 'question_sources' | 'question_images';
  onProgress?: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Silakan masuk sebagai Guru atau Admin terlebih dahulu.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Verifikasi email akun Anda terlebih dahulu sebelum mengunggah file ke cloud.');
  }

  const safeName = sanitizeStorageFileName(params.file.name);
  const storagePath = `uploads/${currentUser.uid}/${params.folder}/${Date.now()}_${safeName}`;
  const targetRef = storageRef(storage, storagePath);

  return new Promise((resolve, reject) => {
    let settled = false;

    const finishResolve = (val: { storagePath: string; downloadUrl: string }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(err);
    };

    const task = uploadBytesResumable(targetRef, params.file, {
      contentType: params.file.type || 'application/octet-stream',
      customMetadata: {
        ownerUid: currentUser.uid,
        originalName: params.file.name.slice(0, 120),
      },
    });

    const timer = window.setTimeout(() => {
      try {
        task.cancel();
      } catch {
        // ignore
      }
      finishReject({ code: 'storage/retry-limit-exceeded', message: 'TIMEOUT' });
    }, 12000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && params.onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          params.onProgress(pct);
        }
      },
      (storageErr) => {
        finishReject(storageErr);
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          finishResolve({ storagePath, downloadUrl });
        } catch (urlErr) {
          finishReject(urlErr);
        }
      }
    );
  });
}

/**
 * Fallback otomatis ke Cloud Firestore chunked archive (`/uploaded_files/{fileId}` + `/chunks/{chunkId}`)
 * ketika bucket Firebase Storage belum diaktifkan pada proyek.
 */
async function uploadOriginalFileToCloudFirestoreArchive(params: {
  fileId: string;
  file: File;
  arrayBuffer: ArrayBuffer;
  format: SupportedUploadFormat;
  subjectId: string;
  grade: number;
  chapterTitle: string;
  ownerName: string;
  onProgress?: (percent: number, label: string) => void;
}): Promise<{
  storagePath: string;
  downloadUrl: string;
  alreadySavedParentDoc: boolean;
  warning?: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Verifikasi email akun Guru/Admin Anda terlebih dahulu sebelum mengunggah file ke cloud.');
  }

  const base64 = arrayBufferToBase64(params.arrayBuffer);
  const totalChunks = Math.max(1, Math.ceil(base64.length / CLOUD_CHUNK_BASE64_SIZE));
  const exceedsChunkCap = totalChunks > CLOUD_MAX_CHUNKS;

  const storagePath = exceedsChunkCap
    ? `firestore_metadata_only/${params.fileId}`
    : `firestore_chunks/${params.fileId}/${totalChunks}`;
  const downloadUrl = `cloud-file://${params.fileId}`;
  const safeGrade = Math.max(1, Math.min(6, Math.round(params.grade || 4)));
  const safeOwnerName = (params.ownerName || 'Guru Smart Kids').trim().slice(0, 80);

  params.onProgress?.(20, 'Menyimpan catatan file ke Cloud Database...');

  // 1. Create parent /uploaded_files/{fileId} FIRST to satisfy Master Gate rules for chunks
  await setDoc(doc(db, 'uploaded_files', params.fileId), {
    fileId: params.fileId,
    originalName: params.file.name.slice(0, 180),
    extension: params.format,
    mimeType: (params.file.type || 'application/octet-stream').slice(0, 120),
    sizeBytes: Math.max(1, Math.min(15728640, Math.round(params.file.size))),
    storagePath,
    downloadUrl,
    subjectId: params.subjectId,
    grade: safeGrade,
    chapterTitle: params.chapterTitle.trim().slice(0, 120),
    extractedCount: 0,
    publishedCount: 0,
    ownerUid: currentUser.uid,
    ownerName: safeOwnerName.length >= 2 ? safeOwnerName : 'Guru Smart Kids',
    createdAt: serverTimestamp(),
  });

  if (exceedsChunkCap) {
    params.onProgress?.(72, 'File > 5 MB diekstrak langsung (aktifkan Firebase Storage untuk arsip biner > 5 MB).');
    return {
      storagePath,
      downloadUrl,
      alreadySavedParentDoc: true,
      warning:
        'Ukuran file melebihi 5 MB dan bucket Firebase Storage belum diaktifkan di Firebase Console. Soal tetap diekstrak & tersimpan permanen di Bank Soal Cloud; aktifkan Firebase Storage jika ingin menyimpan file biner > 5 MB.',
    };
  }

  // 2. Upload immutable binary chunks sequentially with live progress
  for (let idx = 0; idx < totalChunks; idx += 1) {
    const start = idx * CLOUD_CHUNK_BASE64_SIZE;
    const chunkData = base64.slice(start, start + CLOUD_CHUNK_BASE64_SIZE);
    const pct = Math.min(72, 24 + Math.round(((idx + 1) / totalChunks) * 48));
    params.onProgress?.(
      pct,
      `Menyimpan file asli ke Cloud (${idx + 1}/${totalChunks} bagian)...`
    );

    await setDoc(doc(db, 'uploaded_files', params.fileId, 'chunks', `chunk_${idx}`), {
      fileId: params.fileId,
      chunkIndex: idx,
      totalChunks,
      dataBase64: chunkData,
      ownerUid: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  }

  return {
    storagePath,
    downloadUrl,
    alreadySavedParentDoc: true,
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)));
}

function normalizeZipMediaPath(baseDir: string, target: string): string {
  const cleaned = target.trim().replace(/\\/g, '/');
  if (cleaned.startsWith('/')) {
    return cleaned.slice(1);
  }
  const baseParts = baseDir.split('/').filter(Boolean);
  const relParts = cleaned.split('/').filter(Boolean);
  for (const part of relParts) {
    if (part === '.') continue;
    if (part === '..') baseParts.pop();
    else baseParts.push(part);
  }
  return baseParts.join('/');
}

function getElementsByLocalName(root: ParentNode, localName: string): Element[] {
  const result: Element[] = [];
  const all = root.querySelectorAll('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName) {
      result.push(el);
    }
  }
  return result;
}

function getAttrByLocalName(el: Element, localName: string): string | null {
  for (let i = 0; i < el.attributes.length; i += 1) {
    const attr = el.attributes[i];
    if (attr.localName === localName || attr.name === localName) {
      return attr.value;
    }
  }
  return null;
}

function detectMimeFromFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

function sniffImageMime(bytes: Uint8Array, fallbackMime: string): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
      return 'image/gif';
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return fallbackMime;
}

async function convertBlobToPngFile(blob: Blob, baseName: string): Promise<File | null> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = objectUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w < 16 || h < 16) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob || pngBlob.size < 256 || pngBlob.size > 5 * 1024 * 1024) return null;
    const cleanName = baseName.replace(/\.[^.]+$/, '') || 'gambar';
    return new File([pngBlob], `${cleanName}.png`, { type: 'image/png' });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function normalizeEmbeddedImageBlob(
  blob: Blob,
  fileName: string,
  mimeHint: string
): Promise<{ file: File; mimeType: 'image/jpeg' | 'image/png' } | null> {
  if (blob.size < 256 || blob.size > 5 * 1024 * 1024) return null;
  const header = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const detected = sniffImageMime(header, (mimeHint || blob.type || '').toLowerCase());

  if (detected === 'image/png') {
    const normalizedName = fileName.toLowerCase().endsWith('.png')
      ? fileName
      : `${fileName.replace(/\.[^.]+$/, '') || 'gambar'}.png`;
    return {
      file: new File([blob], normalizedName, { type: 'image/png' }),
      mimeType: 'image/png',
    };
  }
  if (detected === 'image/jpeg' || detected === 'image/jpg') {
    const normalizedName = /\.jpe?g$/i.test(fileName)
      ? fileName
      : `${fileName.replace(/\.[^.]+$/, '') || 'gambar'}.jpg`;
    return {
      file: new File([blob], normalizedName, { type: 'image/jpeg' }),
      mimeType: 'image/jpeg',
    };
  }
  if (detected === 'image/webp' || detected === 'image/gif' || detected === 'image/bmp') {
    const converted = await convertBlobToPngFile(blob, fileName);
    if (!converted) return null;
    return { file: converted, mimeType: 'image/png' };
  }
  return null;
}

const MAX_EXTRACTED_IMAGES = 40;

async function extractZipImages(
  zip: JSZip,
  mediaPrefix: string
): Promise<ExtractedEmbeddedImage[]> {
  const images: ExtractedEmbeddedImage[] = [];
  const entries = Object.keys(zip.files)
    .filter((name) => name.startsWith(mediaPrefix) && !zip.files[name].dir)
    .sort();

  for (const entryPath of entries) {
    if (images.length >= MAX_EXTRACTED_IMAGES) break;
    const blob = await zip.files[entryPath].async('blob');
    const filename = entryPath.split('/').pop() || `gambar_${images.length + 1}.png`;
    const normalized = await normalizeEmbeddedImageBlob(
      blob,
      filename,
      detectMimeFromFilename(filename)
    );
    if (!normalized) continue;
    const previewUrl = URL.createObjectURL(normalized.file);
    images.push({
      id: `emb_${Date.now()}_${images.length}`,
      label: `Gambar ${images.length + 1} (${normalized.file.name})`,
      mimeType: normalized.mimeType,
      file: normalized.file,
      previewUrl,
    });
  }
  return images;
}

async function extractDocxWithImageMarkers(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  images: ExtractedEmbeddedImage[];
}> {
  const images: ExtractedEmbeddedImage[] = [];
  const baseTs = Date.now();

  try {
    const result = await mammoth.convertToHtml(
      { arrayBuffer },
      {
        convertImage: mammoth.images.imgElement(async (element) => {
          if (images.length >= MAX_EXTRACTED_IMAGES) {
            return { src: '' };
          }
          try {
            const base64 = await element.read('base64');
            if (!base64) return { src: '' };
            const bytes = base64ToUint8Array(base64);
            const rawMime = (element.contentType || 'image/png').toLowerCase();
            const ext = rawMime.includes('jpeg') || rawMime.includes('jpg') ? 'jpg' : 'png';
            const blob = new Blob([bytes.buffer as ArrayBuffer], { type: rawMime });
            const rawName = `docx_gambar_${images.length + 1}.${ext}`;
            const normalized = await normalizeEmbeddedImageBlob(blob, rawName, rawMime);
            if (!normalized) return { src: '' };

            const tokenId = `docx_${images.length}`;
            const previewUrl = URL.createObjectURL(normalized.file);
            images.push({
              id: `emb_${baseTs}_${images.length}`,
              tokenId,
              label: `Gambar ${images.length + 1} (${normalized.file.name})`,
              mimeType: normalized.mimeType,
              file: normalized.file,
              previewUrl,
            });
            return { src: makeImageToken(tokenId) };
          } catch {
            return { src: '' };
          }
        }),
      }
    );

    const text = htmlWithMarkersToText(result.value || '');
    if (text.length > 0 || images.length > 0) {
      return { text, images };
    }
  } catch {
    // Fallback ke raw text + dump zip bila convertToHtml gagal
  }

  for (const img of images) {
    try {
      URL.revokeObjectURL(img.previewUrl);
    } catch {
      // ignore
    }
  }
  const raw = await mammoth.extractRawText({ arrayBuffer });
  const zip = await JSZip.loadAsync(arrayBuffer);
  const fallbackImages = await extractZipImages(zip, 'word/media/');
  return {
    text: (raw.value || '').trim(),
    images: fallbackImages,
  };
}

type PdfMatrix = [number, number, number, number, number, number];

function multiplyPdfMatrices(m1: PdfMatrix, m2: PdfMatrix): PdfMatrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function transformPdfPoint(m: PdfMatrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

async function resolvePdfObj(
  page: pdfjsLib.PDFPageProxy,
  objName: string
): Promise<unknown | null> {
  const tryPool = (pool: { has?: (id: string) => boolean; get: (id: string, cb?: (v: unknown) => void) => unknown } | undefined) =>
    new Promise<unknown | null>((resolve) => {
      if (!pool) {
        resolve(null);
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 800);
      try {
        if (typeof pool.has === 'function' && pool.has(objName)) {
          const val = pool.get(objName);
          settled = true;
          window.clearTimeout(timer);
          resolve(val ?? null);
          return;
        }
        pool.get(objName, (val) => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve(val ?? null);
          }
        });
      } catch {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve(null);
        }
      }
    });

  const fromPage = await tryPool(
    page.objs as unknown as { has?: (id: string) => boolean; get: (id: string, cb?: (v: unknown) => void) => unknown }
  );
  if (fromPage) return fromPage;
  return tryPool(
    page.commonObjs as unknown as { has?: (id: string) => boolean; get: (id: string, cb?: (v: unknown) => void) => unknown }
  );
}

async function pdfImageObjToPngFile(obj: unknown, fileName: string): Promise<File | null> {
  if (!obj || typeof obj !== 'object') return null;
  const candidate = obj as {
    width?: number;
    height?: number;
    data?: Uint8Array | Uint8ClampedArray;
    kind?: number;
    bitmap?: ImageBitmap;
  };
  const width = Number(candidate.width ?? 0);
  const height = Number(candidate.height ?? 0);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 24 || height < 24) {
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  try {
    if (
      (typeof ImageBitmap !== 'undefined' && obj instanceof ImageBitmap) ||
      (typeof HTMLImageElement !== 'undefined' && obj instanceof HTMLImageElement) ||
      (typeof HTMLCanvasElement !== 'undefined' && obj instanceof HTMLCanvasElement)
    ) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(obj as CanvasImageSource, 0, 0, width, height);
    } else if (candidate.bitmap && typeof ImageBitmap !== 'undefined') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(candidate.bitmap, 0, 0, width, height);
    } else if (candidate.data && candidate.data.length > 0) {
      const src = candidate.data;
      const rgba = new Uint8ClampedArray(width * height * 4);
      const pixelCount = width * height;
      if (candidate.kind === 1) {
        // 1bpp monochrome or grayscale
        if (src.length >= pixelCount) {
          for (let i = 0; i < pixelCount; i += 1) {
            const v = src[i];
            const o = i * 4;
            rgba[o] = v;
            rgba[o + 1] = v;
            rgba[o + 2] = v;
            rgba[o + 3] = 255;
          }
        } else {
          const rowBytes = Math.ceil(width / 8);
          for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
              const byteIdx = y * rowBytes + (x >> 3);
              const bit = (src[byteIdx] >> (7 - (x & 7))) & 1;
              const v = bit ? 255 : 0;
              const o = (y * width + x) * 4;
              rgba[o] = v;
              rgba[o + 1] = v;
              rgba[o + 2] = v;
              rgba[o + 3] = 255;
            }
          }
        }
      } else if (candidate.kind === 2 || src.length === pixelCount * 3) {
        for (let i = 0; i < pixelCount; i += 1) {
          const s = i * 3;
          const o = i * 4;
          rgba[o] = src[s];
          rgba[o + 1] = src[s + 1];
          rgba[o + 2] = src[s + 2];
          rgba[o + 3] = 255;
        }
      } else if (candidate.kind === 3 || src.length === pixelCount * 4) {
        rgba.set(src.subarray(0, rgba.length));
      } else {
        return null;
      }
      ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
    } else {
      return null;
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!blob || blob.size < 256 || blob.size > 5 * 1024 * 1024) return null;
    return new File([blob], fileName, { type: 'image/png' });
  } catch {
    return null;
  }
}

interface PdfImageCandidate {
  pageIndex: number;
  topY: number;
  minX: number;
  objName?: string;
  inlineObj?: unknown;
}

async function extractPdfWithImageMarkers(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  pageCount: number;
  images: ExtractedEmbeddedImage[];
}> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 40);
  const OPS = pdfjsLib.OPS;

  const pageObjects: pdfjsLib.PDFPageProxy[] = [];
  const pageTextLines: Array<Array<{ y: number; x: number; text: string }>> = [];
  const pageImgCandidates: PdfImageCandidate[][] = [];
  const objPageSets = new Map<string, Set<number>>();

  for (let p = 1; p <= maxPages; p += 1) {
    const page = await pdf.getPage(p);
    pageObjects.push(page);
    const viewport = page.getViewport({ scale: 1 });

    // 1. Collect text lines with vertical position
    const content = await page.getTextContent();
    const lines: Array<{ y: number; x: number; text: string }> = [];
    let currentLine = '';
    let lastY: number | null = null;
    let firstX = 0;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      const x = Array.isArray(item.transform) ? item.transform[4] : 0;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) {
          lines.push({ y: lastY, x: firstX, text: currentLine.trim() });
        }
        currentLine = item.str;
        firstX = x;
      } else {
        if (!currentLine) firstX = x;
        currentLine += (currentLine && item.str ? ' ' : '') + item.str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim() && lastY !== null) {
      lines.push({ y: lastY, x: firstX, text: currentLine.trim() });
    }
    pageTextLines.push(lines);

    // 2. Walk operator list to detect image positions (CTM matrix stack)
    const imgHits: PdfImageCandidate[] = [];
    try {
      const opList = await page.getOperatorList();
      let ctm: PdfMatrix = [1, 0, 0, 1, 0, 0];
      const stack: PdfMatrix[] = [];

      for (let i = 0; i < opList.fnArray.length; i += 1) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];

        if (fn === OPS.save) {
          stack.push([...ctm] as PdfMatrix);
        } else if (fn === OPS.restore) {
          ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
        } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
          ctm = multiplyPdfMatrices(ctm, args.slice(0, 6) as PdfMatrix);
        } else if (fn === OPS.paintFormXObjectBegin) {
          stack.push([...ctm] as PdfMatrix);
          if (Array.isArray(args) && Array.isArray(args[0]) && args[0].length >= 6) {
            ctm = multiplyPdfMatrices(ctm, args[0].slice(0, 6) as PdfMatrix);
          }
        } else if (fn === OPS.paintFormXObjectEnd) {
          ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
        } else if (
          fn === OPS.paintImageXObject ||
          fn === OPS.paintImageXObjectRepeat ||
          fn === OPS.paintInlineImageXObject
        ) {
          const corners = [
            transformPdfPoint(ctm, 0, 0),
            transformPdfPoint(ctm, 1, 0),
            transformPdfPoint(ctm, 0, 1),
            transformPdfPoint(ctm, 1, 1),
          ];
          const xs = corners.map((c) => c[0]);
          const ys = corners.map((c) => c[1]);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          const boxW = maxX - minX;
          const boxH = maxY - minY;

          // Lewati ikon sangat kecil atau scan satu halaman penuh
          if (boxW < 36 || boxH < 36) continue;
          if (boxW >= viewport.width * 0.9 && boxH >= viewport.height * 0.9) continue;

          if (fn === OPS.paintInlineImageXObject) {
            imgHits.push({ pageIndex: p - 1, topY: maxY, minX, inlineObj: args?.[0] });
          } else if (typeof args?.[0] === 'string') {
            const objName = args[0];
            imgHits.push({ pageIndex: p - 1, topY: maxY, minX, objName });
            let set = objPageSets.get(objName);
            if (!set) {
              set = new Set<number>();
              objPageSets.set(objName, set);
            }
            set.add(p - 1);
          }
        }
      }
    } catch {
      // Abaikan bila operator list gagal pada halaman tertentu; teks tetap utuh
    }
    pageImgCandidates.push(imgHits);
  }

  // Filter logo/header berulang lintas halaman
  const repeatedObjNames = new Set<string>();
  if (maxPages >= 3) {
    for (const [objName, pages] of objPageSets.entries()) {
      if (pages.size >= 3 && pages.size >= maxPages * 0.5) {
        repeatedObjNames.add(objName);
      }
    }
  }

  const images: ExtractedEmbeddedImage[] = [];
  const baseTs = Date.now();
  const pageTexts: string[] = [];

  for (let pIdx = 0; pIdx < maxPages; pIdx += 1) {
    const combined: Array<{ y: number; x: number; text: string }> = [...pageTextLines[pIdx]];
    const page = pageObjects[pIdx];
    const candidates = pageImgCandidates[pIdx].sort((a, b) => b.topY - a.topY || a.minX - b.minX);

    for (const cand of candidates) {
      if (images.length >= MAX_EXTRACTED_IMAGES) break;
      if (cand.objName && repeatedObjNames.has(cand.objName)) continue;

      try {
        const obj = cand.inlineObj ?? (cand.objName ? await resolvePdfObj(page, cand.objName) : null);
        if (!obj) continue;
        const fileName = `pdf_hal${pIdx + 1}_gambar_${images.length + 1}.png`;
        const file = await pdfImageObjToPngFile(obj, fileName);
        if (!file) continue;

        const tokenId = `pdf_${images.length}`;
        const previewUrl = URL.createObjectURL(file);
        images.push({
          id: `emb_${baseTs}_${images.length}`,
          tokenId,
          label: `Hal ${pIdx + 1} · Gambar ${images.length + 1}`,
          mimeType: 'image/png',
          file,
          previewUrl,
        });
        combined.push({ y: cand.topY, x: cand.minX, text: makeImageToken(tokenId) });
      } catch {
        // Lewati satu gambar PDF bermasalah tanpa mengganggu halaman
      }
    }

    combined.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
    pageTexts.push(combined.map((item) => item.text).join('\n'));
  }

  return {
    text: pageTexts.join('\n\n').trim(),
    pageCount: pdf.numPages,
    images,
  };
}

interface PptxPositionedItem {
  kind: 'text' | 'image';
  y: number;
  x: number;
  order: number;
  text?: string;
  mediaPath?: string;
}

function readShapeOffset(el: Element): { y: number; x: number; hasOffset: boolean } {
  const offs = getElementsByLocalName(el, 'off');
  for (const off of offs) {
    const xRaw = off.getAttribute('x');
    const yRaw = off.getAttribute('y');
    if (xRaw !== null && yRaw !== null) {
      const x = Number(xRaw);
      const y = Number(yRaw);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        return { x, y, hasOffset: true };
      }
    }
  }
  return { x: 0, y: 0, hasOffset: false };
}

function collectPptxSpTreeItems(
  node: Element,
  relsMap: Record<string, string>,
  out: PptxPositionedItem[],
  baseOffset = { x: 0, y: 0 },
  counter = { val: 0 }
): void {
  const children = node.children;
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const tag = child.localName;
    if (tag === 'sp') {
      const off = readShapeOffset(child);
      const paragraphs = getElementsByLocalName(child, 'p');
      const lines: string[] = [];
      for (const p of paragraphs) {
        const textRuns = getElementsByLocalName(p, 't')
          .map((t) => t.textContent || '')
          .join('')
          .trim();
        if (textRuns) lines.push(textRuns);
      }
      if (lines.length > 0) {
        out.push({
          kind: 'text',
          y: baseOffset.y + off.y,
          x: baseOffset.x + off.x,
          order: counter.val++,
          text: lines.join('\n'),
        });
      }
    } else if (tag === 'pic') {
      const off = readShapeOffset(child);
      const blips = getElementsByLocalName(child, 'blip');
      for (const blip of blips) {
        const rId = getAttrByLocalName(blip, 'embed');
        if (rId && relsMap[rId]) {
          out.push({
            kind: 'image',
            y: baseOffset.y + off.y,
            x: baseOffset.x + off.x,
            order: counter.val++,
            mediaPath: relsMap[rId],
          });
        }
      }
    } else if (tag === 'grpSp') {
      const off = readShapeOffset(child);
      collectPptxSpTreeItems(
        child,
        relsMap,
        out,
        { x: baseOffset.x + off.x, y: baseOffset.y + off.y },
        counter
      );
    } else if (tag === 'graphicFrame') {
      const paragraphs = getElementsByLocalName(child, 'p');
      const lines: string[] = [];
      for (const p of paragraphs) {
        const textRuns = getElementsByLocalName(p, 't')
          .map((t) => t.textContent || '')
          .join('')
          .trim();
        if (textRuns) lines.push(textRuns);
      }
      if (lines.length > 0) {
        const off = readShapeOffset(child);
        out.push({
          kind: 'text',
          y: baseOffset.y + off.y,
          x: baseOffset.x + off.x,
          order: counter.val++,
          text: lines.join('\n'),
        });
      }
    }
  }
}

async function extractPptxInBrowser(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  slideCount: number;
  images: ExtractedEmbeddedImage[];
}> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const nA = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nB = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return nA - nB;
    });

  const parser = new DOMParser();
  const slideItemsList: PptxPositionedItem[][] = [];
  const mediaSlideSets = new Map<string, Set<number>>();

  for (let i = 0; i < slideFiles.length; i += 1) {
    const slidePath = slideFiles[i];
    const slideName = slidePath.split('/').pop() || '';
    const relsPath = `ppt/slides/_rels/${slideName}.rels`;
    const relsMap: Record<string, string> = {};

    if (zip.files[relsPath]) {
      const relsXml = await zip.files[relsPath].async('string');
      const relsDoc = parser.parseFromString(relsXml, 'application/xml');
      const rels = getElementsByLocalName(relsDoc, 'Relationship');
      for (const rel of rels) {
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        const type = (rel.getAttribute('Type') || '').toLowerCase();
        if (!id || !target || (type && !type.includes('image'))) continue;
        const norm = normalizeZipMediaPath('ppt/slides', target);
        if (zip.files[norm]) {
          relsMap[id] = norm;
        }
      }
    }

    const xml = await zip.files[slidePath].async('string');
    const docXml = parser.parseFromString(xml, 'application/xml');
    const spTree = getElementsByLocalName(docXml, 'spTree')[0];
    const items: PptxPositionedItem[] = [];

    if (spTree) {
      collectPptxSpTreeItems(spTree, relsMap, items);
    } else {
      const paragraphs = xml.match(/<a:p[\s\S]*?<\/a:p>/g) ?? [];
      for (const p of paragraphs) {
        const runs = [...p.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g)]
          .map((m) => decodeXmlEntities(m[1]))
          .join('')
          .trim();
        if (runs) {
          items.push({ kind: 'text', y: items.length * 100, x: 0, order: items.length, text: runs });
        }
      }
    }

    // Track frequency of each image across slides to ignore template logos/backgrounds
    for (const item of items) {
      if (item.kind === 'image' && item.mediaPath) {
        let set = mediaSlideSets.get(item.mediaPath);
        if (!set) {
          set = new Set<number>();
          mediaSlideSets.set(item.mediaPath, set);
        }
        set.add(i);
      }
    }

    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 40000) return a.y - b.y;
      if (Math.abs(a.x - b.x) > 40000) return a.x - b.x;
      return a.order - b.order;
    });
    slideItemsList.push(items);
  }

  const repeatedMedia = new Set<string>();
  if (slideFiles.length >= 3) {
    for (const [mediaPath, slides] of mediaSlideSets.entries()) {
      if (slides.size >= 3 && slides.size > slideFiles.length * 0.6) {
        repeatedMedia.add(mediaPath);
      }
    }
  }

  const images: ExtractedEmbeddedImage[] = [];
  const baseTs = Date.now();
  const slideTexts: string[] = [];

  for (let i = 0; i < slideItemsList.length; i += 1) {
    const lines: string[] = [];
    for (const item of slideItemsList[i]) {
      if (item.kind === 'text' && item.text) {
        lines.push(item.text);
      } else if (item.kind === 'image' && item.mediaPath) {
        if (repeatedMedia.has(item.mediaPath)) continue;
        if (images.length >= MAX_EXTRACTED_IMAGES) continue;
        try {
          const entry = zip.files[item.mediaPath];
          if (!entry) continue;
          const blob = await entry.async('blob');
          const rawName = item.mediaPath.split('/').pop() || `slide${i + 1}_img.png`;
          const normalized = await normalizeEmbeddedImageBlob(
            blob,
            rawName,
            detectMimeFromFilename(rawName)
          );
          if (!normalized) continue;

          const tokenId = `pptx_${images.length}`;
          const previewUrl = URL.createObjectURL(normalized.file);
          images.push({
            id: `emb_${baseTs}_${images.length}`,
            tokenId,
            label: `Slide ${i + 1} · ${normalized.file.name}`,
            mimeType: normalized.mimeType,
            file: normalized.file,
            previewUrl,
          });
          lines.push(makeImageToken(tokenId));
        } catch {
          // Lewati gambar slide yang tidak terbaca
        }
      }
    }
    if (lines.length > 0) {
      slideTexts.push(lines.join('\n'));
    }
  }

  return {
    text: slideTexts.join('\n\n').trim(),
    slideCount: Math.max(1, slideFiles.length),
    images,
  };
}

async function extractXlsxRowImages(
  arrayBuffer: ArrayBuffer,
  rows: Record<string, unknown>[],
  drafts: QuestionImportDraft[]
): Promise<ExtractedEmbeddedImage[]> {
  const images: ExtractedEmbeddedImage[] = [];
  if (drafts.length === 0) return images;

  try {
    const zip = await JSZip.loadAsync(arrayBuffer);
    const parser = new DOMParser();

    // Map Excel data-row index (0-based after header) -> draft index (accounting for skipped empty rows)
    const dataRowToDraftIdx = new Map<number, number>();
    let nextDraftIdx = 0;
    for (let r = 0; r < rows.length; r += 1) {
      const entry = Object.entries(rows[r]).find(([k]) => {
        const nk = k.trim().toLowerCase().replace(/\s+/g, '_');
        return nk === 'pertanyaan' || nk === 'soal' || nk === 'question';
      });
      const qText = entry ? String(entry[1] ?? '').trim() : '';
      if (qText.length >= 5 && nextDraftIdx < drafts.length) {
        dataRowToDraftIdx.set(r, nextDraftIdx);
        nextDraftIdx += 1;
      }
    }

    const sheetRelsPath = 'xl/worksheets/_rels/sheet1.xml.rels';
    if (!zip.files[sheetRelsPath]) return images;
    const sheetRelsXml = await zip.files[sheetRelsPath].async('string');
    const sheetRelsDoc = parser.parseFromString(sheetRelsXml, 'application/xml');
    const drawingPaths: string[] = [];
    for (const rel of getElementsByLocalName(sheetRelsDoc, 'Relationship')) {
      const type = (rel.getAttribute('Type') || '').toLowerCase();
      const target = rel.getAttribute('Target') || '';
      if (type.includes('drawing') && target) {
        const norm = normalizeZipMediaPath('xl/worksheets', target);
        if (zip.files[norm]) drawingPaths.push(norm);
      }
    }

    const baseTs = Date.now();
    for (const drawingPath of drawingPaths) {
      const dir = drawingPath.slice(0, drawingPath.lastIndexOf('/'));
      const name = drawingPath.slice(drawingPath.lastIndexOf('/') + 1);
      const drawRelsPath = `${dir}/_rels/${name}.rels`;
      if (!zip.files[drawRelsPath]) continue;

      const drawRelsDoc = parser.parseFromString(
        await zip.files[drawRelsPath].async('string'),
        'application/xml'
      );
      const relsMap: Record<string, string> = {};
      for (const rel of getElementsByLocalName(drawRelsDoc, 'Relationship')) {
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        if (!id || !target) continue;
        const norm = normalizeZipMediaPath(dir, target);
        if (zip.files[norm]) relsMap[id] = norm;
      }

      const drawDoc = parser.parseFromString(
        await zip.files[drawingPath].async('string'),
        'application/xml'
      );
      const anchors = [
        ...getElementsByLocalName(drawDoc, 'twoCellAnchor'),
        ...getElementsByLocalName(drawDoc, 'oneCellAnchor'),
      ];

      for (const anchor of anchors) {
        if (images.length >= MAX_EXTRACTED_IMAGES) break;
        const fromEl = getElementsByLocalName(anchor, 'from')[0];
        const rowEl = fromEl ? getElementsByLocalName(fromEl, 'row')[0] : null;
        const excelRow = rowEl ? Number(rowEl.textContent) : NaN;
        if (!Number.isFinite(excelRow) || excelRow < 1) continue;
        const dataRowIdx = excelRow - 1;
        const draftIdx = dataRowToDraftIdx.get(dataRowIdx);

        const blip = getElementsByLocalName(anchor, 'blip')[0];
        const rId = blip ? getAttrByLocalName(blip, 'embed') : null;
        const mediaPath = rId ? relsMap[rId] : undefined;
        if (!mediaPath || !zip.files[mediaPath]) continue;

        const blob = await zip.files[mediaPath].async('blob');
        const rawName = mediaPath.split('/').pop() || `excel_baris${excelRow + 1}.png`;
        const normalized = await normalizeEmbeddedImageBlob(
          blob,
          rawName,
          detectMimeFromFilename(rawName)
        );
        if (!normalized) continue;

        const tokenId = `xlsx_${images.length}`;
        const previewUrl = URL.createObjectURL(normalized.file);
        images.push({
          id: `emb_${baseTs}_${images.length}`,
          tokenId,
          label: `Baris ${excelRow + 1} · ${normalized.file.name}`,
          mimeType: normalized.mimeType,
          file: normalized.file,
          previewUrl,
        });

        if (draftIdx !== undefined) {
          const targetDraft = drafts[draftIdx];
          if (targetDraft && !targetDraft.imageKey && !targetDraft.matchedImageToken) {
            targetDraft.matchedImageToken = tokenId;
          }
        }
      }
    }
  } catch {
    // Jika file Excel tidak memiliki gambar drawing XML yang standar, lanjutkan ekstraksi baris teks
  }

  return images;
}

async function computeFileContentHash(blob: Blob): Promise<string> {
  try {
    const buffer = await blob.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  return `sz_${blob.size}_${blob.type}`;
}

function findBytes(haystack: Uint8Array, needle: number[], fromIdx = 0): number {
  const limit = haystack.length - needle.length;
  for (let i = fromIdx; i <= limit; i += 1) {
    let ok = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

function extractReadableTextFromBinaryDoc(bytes: Uint8Array): string {
  // Prefer UTF-16LE runs if dense, plus clean ASCII runs
  const chunks: string[] = [];
  let current = '';
  for (let i = 0; i < bytes.length; i += 1) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 8 && /[a-zA-Z]{3,}/.test(current)) {
        chunks.push(current.trim());
      }
      current = '';
    }
  }
  if (current.trim().length >= 8) chunks.push(current.trim());

  const noiseFilter = (line: string) =>
    !/^(Microsoft Word|Normal\.dot|Times New Roman|Calibri|Arial|Root Entry|WordDocument|SummaryInformation)/i.test(
      line
    ) &&
    !/^[A-Za-z0-9+/=]{24,}$/.test(line);

  return chunks
    .join('\n')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 4 && noiseFilter(l))
    .slice(0, 600)
    .join('\n');
}

function stripRtfControlWords(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\line/g, '\n')
    .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
    .replace(/\\\{\s*/g, '')
    .replace(/\\\}\s*/g, '')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

async function extractDocBinaryWithImages(arrayBuffer: ArrayBuffer): Promise<{
  text: string;
  images: ExtractedEmbeddedImage[];
}> {
  const bytes = new Uint8Array(arrayBuffer);
  // 1. Renamed DOCX inside .doc extension
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    return extractDocxWithImageMarkers(arrayBuffer);
  }
  // 2. RTF saved with .doc extension
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x7b &&
    bytes[1] === 0x5c &&
    bytes[2] === 0x72 &&
    bytes[3] === 0x74 &&
    bytes[4] === 0x66
  ) {
    const rawStr = new TextDecoder('latin1').decode(bytes);
    return { text: stripRtfControlWords(rawStr), images: [] };
  }

  // 3. Classic Word 97-2003 OLE2 binary stream carving for original PNG/JPEG images
  const images: ExtractedEmbeddedImage[] = [];
  const seenHashes = new Set<string>();
  const baseTs = Date.now();
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const pngEnd = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  const jpgSig = [0xff, 0xd8, 0xff];

  let pos = 0;
  while (images.length < MAX_EXTRACTED_IMAGES) {
    const start = findBytes(bytes, pngSig, pos);
    if (start < 0) break;
    const end = findBytes(bytes, pngEnd, start + pngSig.length);
    if (end < 0) break;
    const slice = bytes.slice(start, end + pngEnd.length);
    pos = end + pngEnd.length;
    if (slice.length < 512 || slice.length > 5 * 1024 * 1024) continue;
    const blob = new Blob([slice.buffer as ArrayBuffer], { type: 'image/png' });
    const hash = await computeFileContentHash(blob);
    if (seenHashes.has(hash)) continue;
    const normalized = await normalizeEmbeddedImageBlob(blob, `doc_gambar_${images.length + 1}.png`, 'image/png');
    if (!normalized) continue;
    seenHashes.add(hash);
    const tokenId = `doc_${images.length}`;
    images.push({
      id: `emb_${baseTs}_${images.length}`,
      tokenId,
      label: `Gambar DOC ${images.length + 1}`,
      mimeType: normalized.mimeType,
      file: normalized.file,
      previewUrl: URL.createObjectURL(normalized.file),
      contentHash: hash,
      sourceKind: 'embedded',
    });
  }

  pos = 0;
  while (images.length < MAX_EXTRACTED_IMAGES) {
    const start = findBytes(bytes, jpgSig, pos);
    if (start < 0) break;
    const nextByte = bytes[start + 3];
    if (nextByte !== 0xe0 && nextByte !== 0xe1 && nextByte !== 0xdb && nextByte !== 0xee) {
      pos = start + 3;
      continue;
    }
    const end = findBytes(bytes, [0xff, 0xd9], start + 4);
    if (end < 0) break;
    const sliceLen = end + 2 - start;
    pos = end + 2;
    if (sliceLen < 1024 || sliceLen > 5 * 1024 * 1024) continue;
    const blob = new Blob([bytes.slice(start, end + 2).buffer as ArrayBuffer], { type: 'image/jpeg' });
    const hash = await computeFileContentHash(blob);
    if (seenHashes.has(hash)) continue;
    const normalized = await normalizeEmbeddedImageBlob(blob, `doc_gambar_${images.length + 1}.jpg`, 'image/jpeg');
    if (!normalized) continue;
    seenHashes.add(hash);
    const tokenId = `doc_${images.length}`;
    images.push({
      id: `emb_${baseTs}_${images.length}`,
      tokenId,
      label: `Gambar DOC ${images.length + 1}`,
      mimeType: normalized.mimeType,
      file: normalized.file,
      previewUrl: URL.createObjectURL(normalized.file),
      contentHash: hash,
      sourceKind: 'embedded',
    });
  }

  const text = extractReadableTextFromBinaryDoc(bytes);
  return { text, images };
}

async function autoAttachMatchedImagesToCloud(params: {
  drafts: QuestionImportDraft[];
  embeddedImages: ExtractedEmbeddedImage[];
  fileName: string;
  onProgress: (state: UploadProgressState) => void;
}): Promise<{ attachedCount: number; unmatchedCount: number; failedCount: number }> {
  const tokenToImage = new Map<string, ExtractedEmbeddedImage>();
  for (const img of params.embeddedImages) {
    if (img.tokenId) {
      tokenToImage.set(img.tokenId, img);
    }
  }

  // Group draft indices by matchedImageToken (supports 1-to-many shared images!)
  const tokenToDraftIndices = new Map<string, number[]>();
  params.drafts.forEach((draft, idx) => {
    if (draft.imageKey) return;
    const primaryToken = draft.matchedImageToken || draft.matchedImageTokens?.[0];
    if (!primaryToken || !tokenToImage.has(primaryToken)) return;
    const list = tokenToDraftIndices.get(primaryToken) ?? [];
    list.push(idx);
    tokenToDraftIndices.set(primaryToken, list);
  });

  // Deduplicate uploads by SHA-256 contentHash so identical shared pictures upload ONCE
  const hashToUploadedUrl = new Map<string, string>();
  const uniqueTokens = Array.from(tokenToDraftIndices.keys());
  let attachedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < uniqueTokens.length; i += 1) {
    const tokenId = uniqueTokens[i];
    const img = tokenToImage.get(tokenId);
    const draftIndices = tokenToDraftIndices.get(tokenId) ?? [];
    if (!img || draftIndices.length === 0) continue;

    params.onProgress({
      phase: 'validating_ai',
      percent: Math.min(97, 84 + Math.round(((i + 1) / Math.max(1, uniqueTokens.length)) * 13)),
      label: `Memvalidasi & mengunggah gambar asli (${i + 1}/${uniqueTokens.length})...`,
      detail: `${params.fileName} · ${img.label}`,
    });

    try {
      const contentHash = img.contentHash || (await computeFileContentHash(img.file));
      img.contentHash = contentHash;
      let downloadUrl = hashToUploadedUrl.get(contentHash);
      if (!downloadUrl) {
        const uploaded = await questionUploadService.uploadQuestionImage({ file: img.file });
        downloadUrl = uploaded.downloadUrl;
        hashToUploadedUrl.set(contentHash, downloadUrl);
      }

      img.uploadedUrl = downloadUrl;
      img.matchedQuestionNumbers = draftIndices.map((idx) => idx + 1);
      for (const dIdx of draftIndices) {
        const draft = params.drafts[dIdx];
        if (!draft) continue;
        draft.imageKey = downloadUrl;
        draft.autoAttachedImage = true;
        draft.imageSource = 'document_extraction';
        if (!draft.imageMatchStatus) {
          draft.imageMatchStatus = 'verified';
        }
        if (typeof draft.imageConfidence !== 'number') {
          draft.imageConfidence = 0.85;
        }
        draft.extractionNote =
          draft.imageMatchReason ||
          'Gambar otomatis diambil dari dokumen sumber.';
        attachedCount += 1;
      }
    } catch {
      failedCount += 1;
    }
  }

  const unmatchedCount = params.embeddedImages.filter(
    (img) => !img.matchedQuestionNumbers || img.matchedQuestionNumbers.length === 0
  ).length;

  return { attachedCount, unmatchedCount, failedCount };
}

export interface BankSoalFileImportResult {
  fileRecord: UploadedFileRecord;
  drafts: QuestionImportDraft[];
  embeddedImages: ExtractedEmbeddedImage[];
  extractedTextPreview: string;
  warnings: string[];
  usedCloudFirestoreFallback: boolean;
  aiVisionStatus: 'ok' | 'fallback' | 'skipped';
  aiVisionError?: string;
  totalPagesProcessed?: number;
}

export function isCloudImageReference(imageKey: string): boolean {
  const trimmed = (imageKey || '').trim();
  return trimmed.startsWith('https://') || trimmed.startsWith('cloud-media://');
}

/**
 * Mengambil URL gambar siap render (`https://` atau `data:image/...` dari `/question_media/{mediaId}`).
 * Menggunakan cache memori agar setiap gambar hanya dibaca 1x per sesi.
 */
export async function resolveQuestionImageUrl(imageKey: string): Promise<string | null> {
  const trimmed = (imageKey || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://')) return trimmed;
  if (!trimmed.startsWith('cloud-media://')) return null;

  const mediaId = trimmed.slice('cloud-media://'.length);
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(mediaId)) return null;

  const cached = cloudMediaMemoryCache.get(mediaId);
  if (cached) return cached;

  try {
    const snap = await getDoc(doc(db, 'question_media', mediaId));
    if (!snap.exists()) return null;
    const data = snap.data() as { dataUrl?: unknown };
    if (typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
      cloudMediaMemoryCache.set(mediaId, data.dataUrl);
      return data.dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Mengunduh kembali file asli dari Cloud (Firebase Storage URL atau Cloud Firestore chunks)
 * dari perangkat mana saja.
 */
export async function downloadArchivedQuestionFile(record: UploadedFileRecord): Promise<void> {
  if (record.downloadUrl.startsWith('https://')) {
    const a = document.createElement('a');
    a.href = record.downloadUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = record.originalName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  if (record.storagePath.startsWith('firestore_metadata_only/')) {
    throw new Error(
      'File berukuran > 5 MB ini hanya menyimpan metadata & soal hasil ekstraksinya. Aktifkan Firebase Storage untuk menyimpan biner > 5 MB.'
    );
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Silakan masuk terlebih dahulu untuk mengunduh file arsip.');
  }

  const chunksCol = collection(db, 'uploaded_files', record.fileId, 'chunks');
  const q =
    record.ownerUid === currentUser.uid
      ? query(chunksCol, where('ownerUid', '==', currentUser.uid))
      : query(chunksCol);
  const snap = await getDocs(q);

  if (snap.empty) {
    throw new Error('Isi file arsip tidak ditemukan di cloud.');
  }

  const ordered = snap.docs
    .map((d) => d.data() as { chunkIndex?: number; dataBase64?: string })
    .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0));

  const combinedBase64 = ordered.map((c) => c.dataBase64 || '').join('');
  const bytes = base64ToUint8Array(combinedBase64);
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: record.mimeType || 'application/octet-stream',
  });
  const blobUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = record.originalName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
  }
}

export const questionUploadService = {
  /**
   * Pipeline lengkap Import Soal di Bank Soal:
   * 1. Validasi ekstensi, ukuran, & magic bytes file (PDF, DOCX, XLSX, PPTX, JPG, PNG)
   * 2. Upload file asli ke Firebase Storage (atau otomatis fallback ke Cloud Firestore Chunks bila bucket Storage belum aktif)
   * 3. Ekstrak teks & gambar pendukung sesuai format file langsung di browser
   * 4. Kembalikan draf soal siap review & validasi guru (TIDAK pernah langsung diterbitkan)
   */
  async uploadAndExtractQuestionFile(params: {
    file: File;
    subjectId: string;
    grade: number;
    chapterTitle: string;
    ownerUid: string;
    ownerName: string;
    useAiVision?: boolean;
    onProgress: (state: UploadProgressState) => void;
  }): Promise<BankSoalFileImportResult> {
    params.onProgress({
      phase: 'validating',
      percent: 8,
      label: 'Memvalidasi format, ukuran, dan keaslian file...',
      detail: params.file.name,
    });

    const metaCheck = validateUploadFileMetadata(params.file, 'document');
    if (!metaCheck.valid || !metaCheck.format) {
      throw new Error(metaCheck.error || 'Format file tidak didukung.');
    }
    const format: SupportedUploadFormat = metaCheck.format;

    const arrayBuffer = await params.file.arrayBuffer();
    const headerBytes = new Uint8Array(arrayBuffer.slice(0, 16));
    if (!validateMagicBytes(headerBytes, format)) {
      throw new Error(
        `Isi file tidak cocok dengan format .${format.toUpperCase()}. Pastikan file tidak rusak atau salah ekstensi.`
      );
    }

    const fileId = `qfile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const warnings: string[] = [];
    let storagePath = '';
    let downloadUrl = '';
    let usedCloudFirestoreFallback = false;

    if (!storageBucketUnavailableInSession) {
      params.onProgress({
        phase: 'uploading_storage',
        percent: 15,
        label: 'Mengunggah file asli ke Firebase Storage (0%)...',
        detail: params.file.name,
      });

      try {
        const uploaded = await tryUploadToFirebaseStorage({
          file: params.file,
          folder: 'question_sources',
          onProgress: (pct) => {
            params.onProgress({
              phase: 'uploading_storage',
              percent: Math.min(72, 15 + Math.round(pct * 0.57)),
              label: `Mengunggah file asli ke Firebase Storage (${pct}%)...`,
              detail: params.file.name,
            });
          },
        });
        storagePath = uploaded.storagePath;
        downloadUrl = uploaded.downloadUrl;
      } catch (storageErr) {
        if (!isStorageBucketFallbackError(storageErr)) {
          throw new Error(translateStorageError(storageErr));
        }
        storageBucketUnavailableInSession = true;
        usedCloudFirestoreFallback = true;
      }
    } else {
      usedCloudFirestoreFallback = true;
    }

    if (usedCloudFirestoreFallback) {
      const cloudRes = await uploadOriginalFileToCloudFirestoreArchive({
        fileId,
        file: params.file,
        arrayBuffer,
        format,
        subjectId: params.subjectId,
        grade: params.grade,
        chapterTitle: params.chapterTitle,
        ownerName: params.ownerName,
        onProgress: (pct, label) => {
          params.onProgress({
            phase: 'uploading_storage',
            percent: pct,
            label,
            detail: params.file.name,
          });
        },
      });
      storagePath = cloudRes.storagePath;
      downloadUrl = cloudRes.downloadUrl;
      if (cloudRes.warning) {
        warnings.push(cloudRes.warning);
      }
    }

    params.onProgress({
      phase: 'extracting',
      percent: 42,
      label: `Mengekstrak teks & struktur dari file ${format.toUpperCase()}...`,
      detail: 'File sumber sudah tersimpan aman di cloud.',
    });

    let extractedText = '';
    let embeddedImages: ExtractedEmbeddedImage[] = [];
    let drafts: QuestionImportDraft[] = [];
    let totalPagesProcessed: number | undefined;
    const aiVisionStatus: 'ok' | 'fallback' | 'skipped' = 'skipped';
    const aiVisionError: string | undefined = undefined;

    if (format === 'xlsx') {
      const wb = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        warnings.push('File Excel tidak memiliki lembar kerja (sheet).');
      } else {
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
          defval: '',
        });
        const parsed = parseExcelRowsToQuestionDrafts(rows, {
          subjectId: params.subjectId,
          grade: params.grade,
          chapterTitle: params.chapterTitle,
          sourceFileId: fileId,
          sourceFileName: params.file.name,
        });
        drafts = parsed.drafts;
        embeddedImages = await extractXlsxRowImages(arrayBuffer, rows, drafts);
        if (parsed.skippedRows > 0) {
          warnings.push(`${parsed.skippedRows} baris kosong atau belum memiliki pertanyaan dilewati.`);
        }
        extractedText = `Sheet "${firstSheet}" · ${rows.length} baris dibaca.`;
      }
    } else if (format === 'pdf') {
      params.onProgress({
        phase: 'detecting_images',
        percent: 50,
        label: 'Mendeteksi gambar asli & tata letak halaman PDF...',
        detail: params.file.name,
      });
      try {
        const pdfRes = await extractPdfWithImageMarkers(arrayBuffer);
        extractedText = pdfRes.text;
        embeddedImages = pdfRes.images;
        totalPagesProcessed = pdfRes.pageCount;
        drafts = parseTextToQuestionDrafts(extractedText, {
          subjectId: params.subjectId,
          grade: params.grade,
          chapterTitle: params.chapterTitle,
          sourceFileId: fileId,
          sourceFileName: params.file.name,
        });
      } catch {
        warnings.push(
          'Sebagian struktur PDF tidak dapat diekstrak otomatis. File asli tetap tersimpan aman di cloud.'
        );
      }
    } else if (format === 'docx') {
      params.onProgress({
        phase: 'detecting_images',
        percent: 52,
        label: 'Mendeteksi gambar asli di dalam dokumen DOCX...',
        detail: params.file.name,
      });
      const docxRes = await extractDocxWithImageMarkers(arrayBuffer);
      extractedText = docxRes.text;
      embeddedImages = docxRes.images;
      drafts = parseTextToQuestionDrafts(extractedText, {
        subjectId: params.subjectId,
        grade: params.grade,
        chapterTitle: params.chapterTitle,
        sourceFileId: fileId,
        sourceFileName: params.file.name,
      });
    } else if (format === 'doc') {
      params.onProgress({
        phase: 'detecting_images',
        percent: 52,
        label: 'Membaca dokumen Word (.DOC) & mengekstrak gambar asli...',
        detail: params.file.name,
      });
      const docRes = await extractDocBinaryWithImages(arrayBuffer);
      extractedText = docRes.text;
      embeddedImages = docRes.images;
      drafts = parseTextToQuestionDrafts(extractedText, {
        subjectId: params.subjectId,
        grade: params.grade,
        chapterTitle: params.chapterTitle,
        sourceFileId: fileId,
        sourceFileName: params.file.name,
      });
    } else if (format === 'pptx') {
      params.onProgress({
        phase: 'detecting_images',
        percent: 52,
        label: 'Mendeteksi gambar asli di dalam slide PPTX...',
        detail: params.file.name,
      });
      const pptxRes = await extractPptxInBrowser(arrayBuffer);
      extractedText = pptxRes.text;
      embeddedImages = pptxRes.images;
      totalPagesProcessed = pptxRes.slideCount;
      drafts = parseTextToQuestionDrafts(extractedText, {
        subjectId: params.subjectId,
        grade: params.grade,
        chapterTitle: params.chapterTitle,
        sourceFileId: fileId,
        sourceFileName: params.file.name,
      });
    } else {
      // JPG / JPEG / PNG / WEBP uploaded directly (client-side attachment)
      params.onProgress({
        phase: 'detecting_images',
        percent: 52,
        label: 'Menyiapkan gambar soal...',
        detail: params.file.name,
      });
      totalPagesProcessed = 1;

      const normalizedDirect = await normalizeEmbeddedImageBlob(
        params.file,
        params.file.name,
        params.file.type || detectMimeFromFilename(params.file.name)
      );
      if (normalizedDirect) {
        embeddedImages = [
          {
            id: `doc_photo_${Date.now()}`,
            tokenId: 'photo_0',
            label: `Foto Dokumen (${params.file.name})`,
            mimeType: normalizedDirect.mimeType,
            file: normalizedDirect.file,
            previewUrl: URL.createObjectURL(normalizedDirect.file),
            pageNumber: 1,
            sourceKind: 'document_photo',
          },
        ];
      }
      extractedText = `File gambar "${params.file.name}" siap dipasang pada draf soal.`;
    }

    // Create single editable draft when uploading a direct photo
    if (drafts.length === 0 && (format === 'jpg' || format === 'png' || format === 'webp')) {
      let imageKeyForDraft = downloadUrl;
      if (usedCloudFirestoreFallback || format === 'webp') {
        const fileForUpload = embeddedImages[0]?.file ?? params.file;
        const mediaUploaded = await uploadImageToCloudFirestoreMedia({ file: fileForUpload });
        imageKeyForDraft = mediaUploaded.downloadUrl;
      }
      drafts = [
        {
          draftId: `img_draft_${Date.now()}`,
          subjectId: params.subjectId,
          grade: params.grade,
          chapterTitle: params.chapterTitle.trim() || 'Bab 1: Materi Utama',
          subchapterTitle: 'Soal Bergambar',
          type: 'image-based',
          difficulty: 'sedang',
          weight: 10,
          question: '',
          storyContext: '',
          imageKey: imageKeyForDraft,
          imageSource: 'document_extraction',
          imageMatchStatus: 'needs_review',
          imageConfidence: 0.5,
          imageMatchReason: 'Gambar asli terpasang; silakan lengkapi teks pertanyaan dan kunci jawaban.',
          needsImageReview: true,
          autoAttachedImage: true,
          options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
          matchingLeft: [],
          matchingRight: [],
          answerKey: {},
          explanation: '',
          published: true,
          hasAnswerKey: false,
          needsKeyReview: true,
          selectedForPublish: true,
          sourceFileId: fileId,
          sourceFileName: params.file.name,
          extractionNote:
            'Gambar soal sudah tersimpan di cloud. Lengkapi pertanyaan, pilihan jawaban, dan kunci jawaban lalu klik Simpan Semua Soal.',
        },
      ];
    }

    if (drafts.length === 0) {
      drafts = [
        {
          draftId: `manual_draft_${Date.now()}`,
          subjectId: params.subjectId,
          grade: params.grade,
          chapterTitle: params.chapterTitle.trim() || 'Bab 1: Materi Utama',
          subchapterTitle: 'Soal #1',
          type: 'multiple-choice',
          difficulty: 'sedang',
          weight: 10,
          question: '',
          storyContext: '',
          imageKey: '',
          imageSource: 'none',
          options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
          matchingLeft: [],
          matchingRight: [],
          answerKey: {},
          explanation: '',
          published: true,
          hasAnswerKey: false,
          needsKeyReview: true,
          selectedForPublish: true,
          sourceFileId: fileId,
          sourceFileName: params.file.name,
          extractionNote:
            'Silakan lengkapi pertanyaan, opsi, dan kunci jawaban berdasarkan isi dokumen.',
        },
      ];
    }

    // Validasi hasil & otomatis unggah gambar yang cocok (dengan deduplikasi hash)
    if (embeddedImages.length > 0 && drafts.length > 0) {
      const attachSummary = await autoAttachMatchedImagesToCloud({
        drafts,
        embeddedImages,
        fileName: params.file.name,
        onProgress: params.onProgress,
      });
      if (attachSummary.attachedCount > 0) {
        warnings.unshift(
          `Berhasil memasang otomatis ${attachSummary.attachedCount} gambar asli sesuai konteks & posisi soal.`
        );
      }
      if (attachSummary.failedCount > 0) {
        warnings.push(
          `${attachSummary.failedCount} gambar gagal diunggah otomatis. Anda masih bisa memasangnya manual dari galeri gambar di bawah.`
        );
      }
      if (attachSummary.unmatchedCount > 0) {
        warnings.push(
          `Tersisa ${attachSummary.unmatchedCount} gambar di galeri yang belum dipasangkan otomatis (mis. logo atau ilustrasi tambahan).`
        );
      }
    }

    const cleanPreviewText = stripImageTokens(extractedText);

    const fileRecord: UploadedFileRecord = {
      fileId,
      originalName: params.file.name.slice(0, 180),
      extension: format,
      mimeType: params.file.type || 'application/octet-stream',
      sizeBytes: params.file.size,
      storagePath,
      downloadUrl,
      subjectId: params.subjectId,
      grade: params.grade,
      chapterTitle: params.chapterTitle.trim().slice(0, 120),
      extractedCount: drafts.length,
      publishedCount: 0,
      ownerUid: params.ownerUid,
      ownerName: params.ownerName,
      createdAtMs: Date.now(),
    };

    params.onProgress({
      phase: 'ready',
      percent: 100,
      label: `Selesai! ${drafts.length} soal siap diperiksa & disimpan ke Firebase.`,
      detail: params.file.name,
    });

    return {
      fileRecord,
      drafts,
      embeddedImages,
      extractedTextPreview: cleanPreviewText.slice(0, 3000),
      warnings,
      usedCloudFirestoreFallback,
      aiVisionStatus,
      aiVisionError,
      totalPagesProcessed,
    };
  },

  /**
   * Unggah gambar pendukung soal (JPG/PNG) ke Firebase Storage, dengan fallback otomatis
   * ke Cloud Firestore `/question_media` bila bucket Storage belum diaktifkan.
   */
  async uploadQuestionImage(params: {
    file: File;
    onProgress?: (percent: number) => void;
  }): Promise<{ downloadUrl: string; storagePath: string }> {
    const check = validateUploadFileMetadata(params.file, 'image');
    if (!check.valid || !check.format) {
      throw new Error(check.error || 'Format gambar tidak didukung.');
    }
    const header = new Uint8Array(await params.file.slice(0, 16).arrayBuffer());
    if (!validateMagicBytes(header, check.format)) {
      throw new Error('File gambar tidak valid atau rusak. Gunakan file JPG, JPEG, PNG, atau WEBP asli.');
    }

    if (!storageBucketUnavailableInSession) {
      try {
        return await tryUploadToFirebaseStorage({
          file: params.file,
          folder: 'question_images',
          onProgress: params.onProgress,
        });
      } catch (storageErr) {
        if (!isStorageBucketFallbackError(storageErr)) {
          throw new Error(translateStorageError(storageErr));
        }
        storageBucketUnavailableInSession = true;
      }
    }

    return uploadImageToCloudFirestoreMedia({
      file: params.file,
      onProgress: params.onProgress,
    });
  },

  /**
   * Unduh template Excel resmi (.xlsx) langsung dari browser.
   */
  downloadOfficialQuestionExcelTemplate(): void {
    const wb = XLSX.utils.book_new();
    const sampleRows = [
      {
        mata_pelajaran: 'matematika',
        kelas: 4,
        bab: 'Bab 2: Perkalian & Pembagian',
        subbab: 'Perkalian Bilangan Cacah',
        tipe_soal: 'multiple-choice',
        kesulitan: 'mudah',
        bobot: 10,
        pertanyaan: 'Hasil dari 12 x 8 adalah ...',
        konteks_cerita: '',
        opsi_a: '84',
        opsi_b: '96',
        opsi_c: '104',
        opsi_d: '112',
        kunci_jawaban: 'B',
        pembahasan: '12 x 8 = (10 x 8) + (2 x 8) = 80 + 16 = 96.',
        url_gambar: '',
      },
      {
        mata_pelajaran: 'ipas',
        kelas: 4,
        bab: 'Bab 1: Tumbuhan Sumber Kehidupan',
        subbab: 'Fotosintesis',
        tipe_soal: 'true-false',
        kesulitan: 'mudah',
        bobot: 10,
        pertanyaan: 'Tumbuhan memerlukan cahaya matahari untuk melakukan fotosintesis.',
        konteks_cerita: '',
        opsi_a: '',
        opsi_b: '',
        opsi_c: '',
        opsi_d: '',
        kunci_jawaban: 'BENAR',
        pembahasan: 'Cahaya matahari merupakan energi utama dalam fotosintesis.',
        url_gambar: '',
      },
      {
        mata_pelajaran: 'bahasa-indonesia',
        kelas: 4,
        bab: 'Bab 1: Ide Pokok',
        subbab: 'Kalimat Utama',
        tipe_soal: 'short-answer',
        kesulitan: 'sedang',
        bobot: 15,
        pertanyaan: 'Kalimat yang menjadi dasar pengembangan paragraf disebut kalimat ...',
        konteks_cerita: '',
        opsi_a: '',
        opsi_b: '',
        opsi_c: '',
        opsi_d: '',
        kunci_jawaban: 'utama|kalimat utama',
        pembahasan: 'Kalimat utama memuat gagasan pokok paragraf.',
        url_gambar: '',
      },
    ];
    const guideRows = [
      {
        kolom: 'mata_pelajaran',
        keterangan:
          'matematika | bahasa-indonesia | bahasa-inggris | ipas | ppkn | pendidikan-agama | seni-budaya | tambahan',
      },
      { kolom: 'kelas', keterangan: 'Angka 1 sampai 6 (Kelas SD)' },
      {
        kolom: 'tipe_soal',
        keterangan:
          'multiple-choice | complex-multiple-choice | true-false | short-answer | matching | essay | image-based | story-problem',
      },
      { kolom: 'kesulitan', keterangan: 'mudah | sedang | sulit' },
      {
        kolom: 'kunci_jawaban',
        keterangan:
          'Pilihan Ganda: A/B/C/D | PG Kompleks: A,C | Benar/Salah: BENAR atau SALAH | Isian/Uraian: pisahkan variasi dengan |',
      },
    ];

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sampleRows), 'Template_Soal');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(guideRows), 'Panduan_Isi');
    XLSX.writeFile(wb, 'Template_Import_Soal_SmartKidsAcademy.xlsx');
  },
};

export { detectUploadFormat };
