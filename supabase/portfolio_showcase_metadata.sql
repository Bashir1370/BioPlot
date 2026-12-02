-- Add public editorial metadata without changing existing images or RLS.
alter table public.portfolio_showcase_items
  add column if not exists title_fa text not null default '' check (char_length(title_fa) <= 160),
  add column if not exists title_en text not null default '' check (char_length(title_en) <= 160),
  add column if not exists description_fa text not null default '' check (char_length(description_fa) <= 1200),
  add column if not exists description_en text not null default '' check (char_length(description_en) <= 1200),
  add column if not exists alt_fa text not null default '' check (char_length(alt_fa) <= 300),
  add column if not exists alt_en text not null default '' check (char_length(alt_en) <= 300);
