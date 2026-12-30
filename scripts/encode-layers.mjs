// node scripts/encode-layers.mjs <debug-dir>  -> public/hero/*.webp
import sharp from 'sharp';
import { statSync } from 'node:fs';
const from = process.argv[2], to = 'public/hero';
await Promise.all([
  sharp(`${from}/plate.png`).webp({ quality: 80, alphaQuality: 92, effort: 6, smartSubsample: true }).toFile(`${to}/plate.webp`),
  sharp(`${from}/depth.png`).webp({ quality: 90, effort: 6 }).toFile(`${to}/depth.webp`),
  sharp(`${from}/flowers.png`).webp({ quality: 86, alphaQuality: 95, effort: 6, smartSubsample: true }).toFile(`${to}/flowers.webp`),
  sharp(`${from}/wing.png`).webp({ quality: 88, alphaQuality: 100 }).toFile(`${to}/wing.webp`),
  sharp(`${from}/clouds.png`).webp({ quality: 82 }).toFile(`${to}/clouds.webp`),
]);
for (const f of ['plate', 'flowers', 'depth', 'wing', 'clouds']) console.log(f, Math.round(statSync(`${to}/${f}.webp`).size / 1024), 'KB');
