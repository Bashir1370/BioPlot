import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import sharp from 'sharp';
import {makeSocialPreview} from '../scripts/generateSocialPreview.mjs';
describe('Homepage social link preview',()=>{
 it('exposes static absolute Open Graph metadata and the JPEG size',()=>{
  const html=readFileSync('index.html','utf8');
  const head=html.split('</head>')[0];
  const image='https://bioplot.ir/images/bioplot-social-v1.jpg';
  for(const entry of ['property="og:title"','property="og:description"','property="og:image" content="'+image+'"','property="og:image:type" content="image/jpeg"','property="og:image:width" content="1200"','property="og:image:height" content="630"','name="twitter:image" content="'+image+'"'])expect(head).toContain(entry);
  expect(head.match(/property="og:image"/g)).toHaveLength(1);
 });
 it('renders a lightweight actual JPEG from the existing artwork',async()=>{
  const buffer=await makeSocialPreview();
  const m=await sharp(buffer).metadata();
  expect(m.format).toBe('jpeg');expect(m.width).toBe(1200);expect(m.height).toBe(630);
  expect(buffer.length).toBeLessThan(500000);
 });
});
