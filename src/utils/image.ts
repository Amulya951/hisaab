/**
 * Turns a picked photo into a small square JPEG data URL for the profile.
 *
 * Why not Firebase Storage? Since late 2024 it needs the paid (Blaze) plan.
 * A 192×192 JPEG is ~10–25 KB, small enough to live inside the Firestore
 * profile document on the free plan (the rules cap it at 200 KB).
 */
export async function photoToDataUrl(file: File, size = 192): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please pick an image file.');
  const img = await loadImage(file);

  // Centre-crop to a square, then scale down.
  const side = Math.min(img.width, img.height);
  const sx = (img.width - side) / 2;
  const sy = (img.height - side) / 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the image.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img.source, sx, sy, side, side, 0, 0, size, size);

  // JPEG works everywhere (Safari can't encode WebP from a canvas).
  for (const quality of [0.82, 0.7, 0.55]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= 150_000) return url;
  }
  throw new Error('That photo is too large. Try a different one.');
}

async function loadImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number }> {
  // createImageBitmap applies the photo's EXIF rotation in modern browsers.
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height };
    } catch {
      /* fall back below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const el = new Image();
    el.src = url;
    await el.decode();
    return { source: el, width: el.naturalWidth, height: el.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}
