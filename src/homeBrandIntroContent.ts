export const HOME_BRAND_INTRO_FIELDS = ['eyebrow', 'title', 'description'] as const;

export type HomeBrandIntroCopy = Record<typeof HOME_BRAND_INTRO_FIELDS[number], string>;
export type HomeBrandIntroContent = Record<'fa' | 'en', HomeBrandIntroCopy>;

export const HOME_BRAND_INTRO_DEFAULTS: HomeBrandIntroContent = {
  fa: {
    eyebrow: 'آشنایی با بیوپلات',
    title: 'بیوپلات؛ از ایده پژوهشی تا تصویر علمی',
    description: 'در بیوپلات، ایده‌ها و یافته‌های پژوهشی را به شکل‌های علمی، چکیده‌های تصویری و پوسترهای پژوهشی تبدیل می‌کنیم؛ با تمرکز بر دقت علمی، خوانایی و طراحی هدفمند.',
  },
  en: {
    eyebrow: 'INTRODUCING BIOPLOT',
    title: 'BioPlot; from research ideas to scientific visuals',
    description: 'At BioPlot, we turn research ideas and findings into scientific figures, graphical abstracts, and research posters, focusing on scientific accuracy, clarity, and purposeful design.',
  },
};

export function normalizeHomeBrandIntro(value: unknown): HomeBrandIntroContent {
  const input = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Partial<Record<'fa' | 'en', Partial<HomeBrandIntroCopy>>>
    : {};
  return Object.fromEntries((['fa', 'en'] as const).map(locale => [
    locale,
    Object.fromEntries(HOME_BRAND_INTRO_FIELDS.map(field => [
      field,
      typeof input[locale]?.[field] === 'string'
        ? input[locale]![field]!
        : HOME_BRAND_INTRO_DEFAULTS[locale][field],
    ])),
  ])) as HomeBrandIntroContent;
}
