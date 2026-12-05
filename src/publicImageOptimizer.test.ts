// @vitest-environment jsdom
import {describe,it,expect,vi,afterEach} from 'vitest';
import {fitImage,displayFileName,optimizePublicImage} from './publicImageOptimizer';
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
describe('Public display image optimization',()=>{
 it('preserves aspect ratio and never upscales',()=>{
  expect(fitImage(3200,2000,1600)).toEqual({width:1600,height:1000});
  expect(fitImage(1000,2000,800)).toEqual({width:400,height:800});
  expect(fitImage(200,100,800)).toEqual({width:200,height:100});
  expect(()=>fitImage(0,1,800)).toThrow();
  expect(displayFileName('My Scientific FIGURE.PNG','webp')).toBe('my-scientific-figure.webp');
 });
 function mockCanvas(blob:Blob,width=3200,height=2000){
  const revoke=vi.fn();
  vi.stubGlobal('URL',{createObjectURL:()=> 'blob:test',revokeObjectURL:revoke});
  vi.stubGlobal('Image',class {
   naturalWidth=width;naturalHeight=height;onload:()=>void=()=>{};
   set src(_:string){this.onload();}
  });
  const drawImage=vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage} as never);
  const encode=vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(cb=>cb(blob));
  return {drawImage,revoke,encode};
 }
 it('creates WebP display copies, retaining ratio and freeing resources',async()=>{
  const {drawImage,revoke,encode}=mockCanvas(new Blob([new Uint8Array(100)],{type:'image/webp'}));
  const file=new File([new Uint8Array(1000)],'diagram.png',{type:'image/png'});
  const result=await optimizePublicImage(file,'cover');
  expect(result.file.type).toBe('image/webp');expect(result.file.size).toBe(100);
  expect([result.width,result.height]).toEqual([1600,1000]);
  expect(drawImage).toHaveBeenCalledOnce();expect(encode).toHaveBeenCalledOnce();expect(revoke).toHaveBeenCalledOnce();
 });
 it('keeps an existing smaller raster if conversion increases bytes',async()=>{
  mockCanvas(new Blob([new Uint8Array(200)],{type:'image/webp'}),100,100);
  const file=new File([new Uint8Array(100)],'small.png',{type:'image/png'});
  expect((await optimizePublicImage(file,'figure')).file).toBe(file);
 });
 it('rejects mislabeled browser output and SVG originals',async()=>{
  const {revoke}=mockCanvas(new Blob(['bad'],{type:'image/png'}));
  await expect(optimizePublicImage(new File(['image'],'x.png',{type:'image/png'}),'figure')).rejects.toThrow('WebP');
  expect(revoke).toHaveBeenCalledOnce();
  await expect(optimizePublicImage(new File(['<svg/>'],'x.svg',{type:'image/svg+xml'}),'figure')).rejects.toThrow();
 });
});
