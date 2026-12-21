// Generates public/og-card.png, the 1200x630 picture shown when a Hisaab link
// is shared (WhatsApp, X, Slack, ...; see the og:image tags in index.html).
//
//   npm run og-card
//
// The artwork is scripts/og-card.svg: the light "ledger" theme (colours from
// src/index.css), with its text already turned into outlines from the app's own
// fonts (Fraunces and Geist, shaped with HarfBuzz), so it looks the same on any
// machine without those fonts installed. This script draws it with sharp and
// adds the app icon (public/icons/icon-512.png) with rounded corners.
// The output is committed, so this only needs re-running when the artwork or
// the icon changes.

import sharp from 'sharp';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SVG = path.join(root, 'scripts', 'og-card.svg');
const ICON = path.join(root, 'public', 'icons', 'icon-512.png');
const OUT = path.join(root, 'public', 'og-card.png');

// Where the SVG leaves room for the icon (see its ICON comment).
const icon = { left: 136, top: 66, size: 104, radius: 24 };

const corners = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${icon.size}" height="${icon.size}">` +
    `<rect width="${icon.size}" height="${icon.size}" rx="${icon.radius}" fill="#fff"/></svg>`,
);
const roundedIcon = await sharp(ICON)
  .resize(icon.size, icon.size)
  .composite([{ input: corners, blend: 'dest-in' }])
  .png()
  .toBuffer();

await sharp(SVG)
  .composite([{ input: roundedIcon, left: icon.left, top: icon.top }])
  .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
  .toFile(OUT);

const { width, height } = await sharp(OUT).metadata();
console.log(`public/og-card.png ${width}x${height}, ${(statSync(OUT).size / 1024).toFixed(1)} KB`);
