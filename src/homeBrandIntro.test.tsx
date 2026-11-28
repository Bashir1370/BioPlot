import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const mocks = vi.hoisted(() => ({read: vi.fn(), upsert: vi.fn(), user: vi.fn()}));
vi.mock('./supabaseClient', () => ({
  supabase: {
    auth: {getUser: mocks.user},
    from: () => ({
      select: () => ({eq: () => ({maybeSingle: mocks.read})}),
      upsert: mocks.upsert,
    }),
  },
}));

import {HomeBrandIntro} from './HomeBrandIntro';
import {
  HOME_BRAND_INTRO_DEFAULTS,
  normalizeHomeBrandIntro,
} from './homeBrandIntroContent';
import {
  HOME_TEXT_DEFAULTS,
  loadHomeContent,
  normalizeHomeContent,
  saveHomeContent,
} from './homeContent';
import {readFileSync} from 'node:fs';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({data: {user: {id: 'admin'}}, error: null});
  mocks.upsert.mockResolvedValue({error: null});
});

describe('BioPlot Home brand introduction', () => {
  it('shows the chosen Persian name below the unchanged hero and before services', () => {
    const layout = readFileSync('src/DashboardApp.tsx', 'utf8');
    expect(layout.indexOf('<HomeBanner locale={locale}/>')).toBeLessThan(layout.indexOf('<HomeBrandIntro locale={locale}/>'));
    expect(layout.indexOf('<HomeBrandIntro locale={locale}/>')).toBeLessThan(layout.indexOf('<HomeOrderServices locale={locale}/>'));
    expect(layout).toContain('<HomeHeader locale={locale}');
    const html = renderToStaticMarkup(createElement(HomeBrandIntro, {locale: 'fa'}));
    expect(html).toContain('<h2 id="home-brand-intro-title">بیوپلات؛ از ایده پژوهشی تا تصویر علمی</h2>');
    expect(html).toContain('در بیوپلات، ایده‌ها و یافته‌های پژوهشی را');
    expect(html).toContain('dir="rtl"');
    expect(html).not.toContain('<h1');
    expect(html).not.toContain('<img');
  });

  it('uses an English translation when the visitor switches language', () => {
    const html = renderToStaticMarkup(createElement(HomeBrandIntro, {locale: 'en'}));
    expect(html).toContain(HOME_BRAND_INTRO_DEFAULTS.en.title);
    expect(html).toContain('dir="ltr"');
    expect(html).not.toContain(HOME_BRAND_INTRO_DEFAULTS.fa.title);
  });

  it('preserves existing CMS banner and service pages when saving brand intro', async () => {
    const previous = normalizeHomeContent({
      ...structuredClone(HOME_TEXT_DEFAULTS),
      banner: {
        fa: {title: 'بنر فعلی', subtitle: 'کوتاه', primaryText: 'سفارش', secondaryText: 'نمونه‌کار'},
        en: {title: 'Current hero', subtitle: 'Clear', primaryText: 'Order', secondaryText: 'Portfolio'},
      },
      servicePages: {'scientific-illustration:fa': {lead: 'Existing admin edit'}},
    });
    const result = {...previous, brandIntro: normalizeHomeBrandIntro(undefined)};
    result.brandIntro.fa.description = 'توضیح ویرایش‌شده در ادمین';
    expect(normalizeHomeContent(result)).toEqual(result);
    await saveHomeContent(result);
    const saved = mocks.upsert.mock.calls[0][0].content;
    expect(saved.brandIntro.fa.description).toBe('توضیح ویرایش‌شده در ادمین');
    expect(saved.banner).toEqual(previous.banner);
    expect(saved.servicePages).toEqual(previous.servicePages);
    mocks.read.mockResolvedValue({data: {content: result}, error: null});
    expect((await loadHomeContent()).brandIntro?.fa.description).toBe('توضیح ویرایش‌شده در ادمین');
  });

  it('supports partial translations and prevents oversized text writes', async () => {
    expect(normalizeHomeBrandIntro({fa: {title: 'متن شخصی'}}).fa).toEqual({
      ...HOME_BRAND_INTRO_DEFAULTS.fa,
      title: 'متن شخصی',
    });
    const data = {...structuredClone(HOME_TEXT_DEFAULTS), brandIntro: normalizeHomeBrandIntro(undefined)};
    data.brandIntro.fa.description = 'x'.repeat(2001);
    await expect(saveHomeContent(data)).rejects.toThrow(/۲۰۰۰/);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('keeps the introduction editable from the existing Home admin and responsive', () => {
    const admin = readFileSync('src/AdminHomeBanner.tsx', 'utf8');
    const style = readFileSync('src/home-brand-intro.css', 'utf8');
    expect(admin).toContain('HOME_BRAND_INTRO_FIELDS.map');
    expect(admin).toContain('brandIntro: content.brandIntro');
    expect(admin).toContain('معرفی مستقل برند در Home');
    expect(style).toContain('margin: clamp(28px, 3vw, 40px) auto 0;');
    expect(style).toContain('margin-top: 22px;');
    expect(style).toContain('@media (max-width: 767px)');
  });
});
