/**
 * Automatically resizes and compresses images selected from a phone or computer
 * before uploading so the website loads quickly and stays lightweight.
 */
export interface OptimizedImageResult {
  blob: Blob;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
  filename: string;
}

const MAX_DIMENSION = 1400;
const TARGET_QUALITY = 0.82;

export async function optimizeImageFile(
  file: File,
  maxDimension = MAX_DIMENSION,
  quality = TARGET_QUALITY
): Promise<OptimizedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 15 MB.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = bitmapUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image optimization is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    // Prefer WebP when supported for maximum speed and compression
    const preferredMime = canvas.toDataURL('image/webp').startsWith('data:image/webp')
      ? 'image/webp'
      : 'image/jpeg';

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
        preferredMime,
        quality
      );
    });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to encode optimized image.'));
      reader.readAsDataURL(blob);
    });

    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || 'photo';
    const ext = preferredMime === 'image/webp' ? 'webp' : 'jpg';

    return {
      blob,
      dataUrl,
      mimeType: preferredMime,
      width,
      height,
      originalBytes: file.size,
      optimizedBytes: blob.size,
      filename: `${baseName}.${ext}`,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
