// Device media processing & IndexedDB video storage helper.
// Images are compressed client-side to compact JPEG data URLs so they persist
// cleanly inside Firestore documents (well under the 1MB limit).
// Larger videos are stored as real Blobs in IndexedDB for instant offline/reload
// playback on the device, with an extracted JPEG poster frame stored in Firestore.

const DB_NAME = 'azulo_media_v1';
const STORE_NAME = 'videos';
const IDB_PREFIX = 'idb:';

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function isIndexedDbVideoUrl(url: string): boolean {
  return Boolean(url && url.startsWith(IDB_PREFIX));
}

export async function saveVideoBlobLocal(key: string, blob: Blob): Promise<string> {
  const id = key.replace(/[^a-zA-Z0-9_-]/g, '');
  const db = await openMediaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return `${IDB_PREFIX}${id}`;
}

export async function getVideoBlobUrl(url: string): Promise<string | null> {
  if (!isIndexedDbVideoUrl(url)) return null;
  const id = url.slice(IDB_PREFIX.length);
  try {
    const db = await openMediaDb();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteVideoBlobLocal(url: string): Promise<void> {
  if (!isIndexedDbVideoUrl(url)) return;
  const id = url.slice(IDB_PREFIX.length);
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup error
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao ler a imagem selecionada.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses an image file to a safe JPEG data URL fitting within Firestore limits.
 */
export async function compressImageFile(
  file: File,
  options: { maxWidth: number; maxHeight: number; quality?: number; maxChars?: number }
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  const scale = Math.min(1, options.maxWidth / img.width, options.maxHeight / img.height);
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não suporta compressão de imagem.');

  let quality = options.quality ?? 0.78;
  const maxChars = options.maxChars ?? 220_000;

  for (let attempt = 0; attempt < 5; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length <= maxChars) return out;
    quality = Math.max(0.45, quality - 0.12);
    width = Math.max(120, Math.round(width * 0.8));
    height = Math.max(120, Math.round(height * 0.8));
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.42);
}

/**
 * Extracts a vertical poster thumbnail JPEG data URL and exact duration from a video file.
 */
export async function extractVideoPosterAndDuration(
  file: File
): Promise<{ posterDataUrl: string; durationSec: number }> {
  if (!file.type.startsWith('video/')) {
    throw new Error('Selecione um arquivo de vídeo válido (MP4, WebM ou MOV).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Não foi possível ler os metadados do vídeo.'));
    });

    const durationSec = Math.min(
      600,
      Math.max(1, Math.round(Number.isFinite(video.duration) ? video.duration : 15))
    );

    // Seek to ~0.3s to avoid solid black intro frames when possible
    const seekTime = Math.min(0.3, Math.max(0, (video.duration || 1) * 0.1));
    await new Promise<void>((resolve) => {
      const done = () => resolve();
      video.onseeked = done;
      video.onerror = done;
      try {
        video.currentTime = seekTime;
      } catch {
        resolve();
      }
      window.setTimeout(done, 1200);
    });

    const vWidth = video.videoWidth || 540;
    const vHeight = video.videoHeight || 960;
    const scale = Math.min(1, 540 / vWidth, 960 / vHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vWidth * scale));
    canvas.height = Math.max(1, Math.round(vHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Falha ao gerar miniatura do vídeo.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    let quality = 0.72;
    let posterDataUrl = canvas.toDataURL('image/jpeg', quality);
    while (posterDataUrl.length > 220_000 && quality > 0.38) {
      quality -= 0.12;
      posterDataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    return { posterDataUrl, durationSec };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
