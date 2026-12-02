// Writes the logo files from the pixel art in logo-art.ts:
//   public/favicon.svg         the mark, used as the site icon
//   docs/assets/logo.svg       the mark
//   docs/assets/banner.svg     the mark with the EVENHOUR wordmark (for the README)
//   public/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png   the install icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { bannerPixels, markPixels, renderIcon, toSvg } from './logo-art.ts';
import { encodePng } from './png.ts';

const root = new URL('..', import.meta.url), out = (p: string): URL => new URL(p, root);
mkdirSync(out('docs/assets/'), { recursive: true });
const mark = toSvg(markPixels(), { title: 'Evenhour' });
writeFileSync(out('public/favicon.svg'), mark);
writeFileSync(out('docs/assets/logo.svg'), mark);
writeFileSync(out('docs/assets/banner.svg'), toSvg(bannerPixels('#5b67d6'), { title: 'Evenhour' }));
// the install icons: the scene filling the whole square (phones round or mask it themselves). The maskable one is the same art: its important parts already sit in the safe zone.
const png = (file: string, size: number): void => writeFileSync(out(file), encodePng(size, size, renderIcon(size)));
png('public/icon-192.png', 192); png('public/icon-512.png', 512); png('public/icon-maskable-512.png', 512); png('public/apple-touch-icon.png', 180);
console.log('logo: public/favicon.svg, public/*icon*.png, docs/assets/{logo,banner}.svg');
