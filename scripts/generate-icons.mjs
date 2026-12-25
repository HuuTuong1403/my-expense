// Draws the app icons: `node scripts/generate-icons.mjs`. Only needed again
// when the logo or its colour changes. `sharp` comes with Next.js.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const BACKGROUND = "#0b4f49"; // --hero in app/globals.css

/** The lucide "wallet" icon, `scale` of the width, on the brand colour. */
function svg({ scale, radius }) {
  const size = 512 * scale;
  const offset = (512 - size) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" rx="${radius}" fill="${BACKGROUND}"/>
  <g transform="translate(${offset} ${offset}) scale(${size / 24})" fill="none" stroke="#ffffff"
    stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/>
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>
  </g>
</svg>`);
}

const rounded = svg({ scale: 0.58, radius: 112 });
// Phones crop these themselves, so the colour goes to the edges. Android may
// cut a maskable icon down to the middle 80%.
const maskable = svg({ scale: 0.46, radius: 0 });
const square = svg({ scale: 0.56, radius: 0 });

await mkdir(`${root}public/icons`, { recursive: true });
await Promise.all([
  sharp(rounded).resize(192).png().toFile(`${root}public/icons/icon-192.png`),
  sharp(rounded).png().toFile(`${root}public/icons/icon-512.png`),
  sharp(maskable).png().toFile(`${root}public/icons/icon-maskable-512.png`),
  sharp(square)
    .resize(180)
    .flatten({ background: BACKGROUND })
    .png()
    .toFile(`${root}app/apple-icon.png`),
]);
