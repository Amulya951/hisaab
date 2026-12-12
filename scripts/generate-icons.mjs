// Generates favicon + PWA icon sizes from public/icon.png (the user-supplied logo).
//
//   npm run icons
//
// If the source image is not square, it is padded (never stretched) onto a
// square canvas using the app's dark background colour, centred.
// Outputs are committed to public/icons/, so this only needs re-running when
// public/icon.png changes.

import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'public', 'icon.png');
const OUT_DIR = path.join(root, 'public', 'icons');

// Matches the darkest corner of the supplied icon so padding is invisible.
const PAD_BG = { r: 6, g: 54, b: 43, alpha: 1 }; // #06362b

const TARGETS = [
  { file: 'favicon-32.png', size: 32 },
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
];

async function squareSource() {
  const img = sharp(SRC);
  const { width, height } = await img.metadata();
  if (!width || !height) throw new Error(`Could not read dimensions of ${SRC}`);
  if (width === height) return img.png().toBuffer();

  const side = Math.max(width, height);
  console.log(`Source is ${width}x${height}; padding to ${side}x${side}.`);
  return img
    .extend({
      top: Math.floor((side - height) / 2),
      bottom: Math.ceil((side - height) / 2),
      left: Math.floor((side - width) / 2),
      right: Math.ceil((side - width) / 2),
      background: PAD_BG,
    })
    .png()
    .toBuffer();
}

const square = await squareSource();
await mkdir(OUT_DIR, { recursive: true });

for (const { file, size } of TARGETS) {
  await sharp(square)
    .resize(size, size, { fit: 'contain', background: PAD_BG, kernel: 'lanczos3' })
    // iOS renders transparent apple-touch-icons with a black fill, so flatten.
    .flatten({ background: PAD_BG })
    .png({ compressionLevel: 9 })
    .toFile(path.join(OUT_DIR, file));
  console.log(`✓ public/icons/${file} (${size}x${size})`);
}
