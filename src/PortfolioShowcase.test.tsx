// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {describe,it,expect,vi} from 'vitest';
import {PortfolioShowcase} from './PortfolioShowcase';
const {load}=vi.hoisted(()=>({load:vi.fn()}));
vi.mock('./showcasePortfolio',()=>({loadPublishedShowcaseItems:load,showcasePublicUrl:(path:string)=>path}));
const items=[{id:'one',storagePath:'/one.jpg',titleFa:'مسیر سلولی',descriptionFa:'توضیح مسیر',altFa:'شماتیک مسیر سلولی',titleEn:'Cell pathway',altEn:'Cell pathway diagram'},{id:'two',storagePath:'/two.jpg',titleFa:'نمونه دوم',altFa:'تصویر دوم'}];
describe('Home portfolio',()=>{
  it('loads without waiting for intersection, renders image metadata, and switches slides',async()=>{
    load.mockReset().mockResolvedValue(items);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.stubGlobal('matchMedia',()=>({matches:true}));
    const host=document.createElement('div');document.body.append(host);
    const root=createRoot(host);
    try{
      await act(async()=>{root.render(<PortfolioShowcase locale="fa"/>);});
      expect(load).toHaveBeenCalledOnce();
      expect(host.querySelector('#portfolio h2')?.textContent).toBe('نمونه‌کارهای طراحی شکل علمی');
      expect(host.querySelector('.portfolio-slide.active img')?.getAttribute('src')).toBe('/one.jpg');
      expect(host.querySelector('.portfolio-slide.active img')?.getAttribute('alt')).toBe('شماتیک مسیر سلولی');
      expect(host.querySelector('.portfolio-caption')?.textContent).toContain('توضیح مسیر');
      await act(async()=>{host.querySelector<HTMLButtonElement>('[aria-label="تصویر بعدی"]')!.click();});
      expect(host.querySelector('.portfolio-slide.active img')?.getAttribute('src')).toBe('/two.jpg');
      await act(async()=>{root.render(<PortfolioShowcase locale="en"/>);});
      expect(host.querySelector('img')?.getAttribute('alt')).toBe('Cell pathway diagram');
    }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();}
  });
  it('shows a retry action rather than hiding the gallery when loading fails',async()=>{
    load.mockReset().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(items);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.stubGlobal('matchMedia',()=>({matches:true}));
    const host=document.createElement('div');document.body.append(host);
    const root=createRoot(host);
    try{
      await act(async()=>{root.render(<PortfolioShowcase locale="fa"/>);});
      expect(host.querySelector('[role="status"]')?.textContent).toContain('دریافت نمونه‌کارها کامل نشد');
      await act(async()=>{host.querySelector<HTMLButtonElement>('.portfolio-status button')!.click();});
      expect(host.querySelectorAll('.portfolio-slide')).toHaveLength(2);
    }finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();}
  });
});
