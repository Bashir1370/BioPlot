import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Reuse the existing BioPlot homepage artwork. Social crawlers receive a
// static JPEG, independent of React, Supabase or browser rendering.
export async function makeSocialPreview(source = resolve('public/images/scientific-design-banner-1280.webp')) {
  const artwork = await sharp(source).resize(680, 630, {fit:'cover', position:'centre'}).toBuffer();
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect x="650" y="0" width="550" height="630" fill="#F4F9F8"/>
    <rect x="650" y="0" width="8" height="630" fill="#087f79"/>
    <rect x="704" y="91" width="78" height="78" rx="18" fill="#087f79"/>
    <text x="743" y="148" text-anchor="middle" font-family="DejaVu Sans,sans-serif" font-size="57" font-weight="700" fill="#fff">B</text>
    <text x="795" y="148" font-family="DejaVu Sans,sans-serif" font-size="53" font-weight="700" fill="#087f79">ioplot</text>
    <rect x="708" y="215" width="82" height="5" rx="2.5" fill="#7FC9C3"/>
    <text x="708" y="288" font-family="DejaVu Sans,sans-serif" font-size="39" font-weight="700" fill="#173642">Scientific</text>
    <text x="708" y="343" font-family="DejaVu Sans,sans-serif" font-size="39" font-weight="700" fill="#173642">Illustration</text>
    <text x="708" y="398" font-family="DejaVu Sans,sans-serif" font-size="39" font-weight="700" fill="#173642">&amp; Design</text>
    <text x="710" y="535" font-family="DejaVu Sans,sans-serif" font-size="29" font-weight="600" fill="#087f79">bioplot.ir</text>
  </svg>`);
  return sharp({create:{width:1200,height:630,channels:3,background:'#F4F9F8'}})
    .composite([{input:artwork,top:0,left:0},{input:overlay,top:0,left:0}])
    .jpeg({quality:86,mozjpeg:true}).toBuffer();
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const out = resolve('dist/images/bioplot-social-v1.jpg');
  await mkdir(dirname(out), {recursive:true});
  const data = await makeSocialPreview();
  const meta = await sharp(data).metadata();
  if (meta.format !== 'jpeg' || meta.width !== 1200 || meta.height !== 630 || data.length > 500000) throw new Error('Invalid social preview output');
  await writeFile(out,data);
  console.log('Generated 1200 x 630 JPEG social preview: ' + data.length + ' bytes');
}
