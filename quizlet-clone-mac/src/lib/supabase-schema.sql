-- ═══════════════════════════════════════════════════════════════════════════
-- QuizCraft — Supabase Schema
-- Run this in your Supabase SQL Editor (Dashboard → SQL Editor → New Query)
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Decks ────────────────────────────────────────────────────────────────
create table if not exists public.decks (
  id          text        primary key,
  user_id     uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  title       text        not null,
  description text        default '',
  color       text        default '#4F46E5',
  created_at  timestamptz default now(),
  updated_at  timestamptz not null default now()
);

alter table public.decks enable row level security;

create policy "Users can read own decks"    on public.decks for select using (auth.uid() = user_id);
create policy "Users can insert own decks"  on public.decks for insert with check (auth.uid() = user_id);
create policy "Users can update own decks"  on public.decks for update using (auth.uid() = user_id);
create policy "Users can delete own decks"  on public.decks for delete using (auth.uid() = user_id);


-- ── 2. Cards ────────────────────────────────────────────────────────────────
create table if not exists public.cards (
  id              text        primary key,
  deck_id         text        not null references public.decks(id) on delete cascade,
  user_id         uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  term            text        not null,
  definition      text        not null,
  box_level       int         default 1,
  last_reviewed   timestamptz,
  times_correct   int         default 0,
  times_incorrect int         default 0,
  updated_at      timestamptz not null default now()
);

alter table public.cards enable row level security;

create policy "Users can read own cards"    on public.cards for select using (auth.uid() = user_id);
create policy "Users can insert own cards"  on public.cards for insert with check (auth.uid() = user_id);
create policy "Users can update own cards"  on public.cards for update using (auth.uid() = user_id);
create policy "Users can delete own cards"  on public.cards for delete using (auth.uid() = user_id);


-- ── 3. Progress ─────────────────────────────────────────────────────────────
create table if not exists public.progress (
  deck_id          text        not null references public.decks(id) on delete cascade,
  user_id          uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  match_high_score int,
  test_scores      jsonb       default '[]'::jsonb,
  primary key (deck_id, user_id)
);

alter table public.progress enable row level security;

create policy "Users can read own progress"    on public.progress for select using (auth.uid() = user_id);
create policy "Users can insert own progress"  on public.progress for insert with check (auth.uid() = user_id);
create policy "Users can update own progress"  on public.progress for update using (auth.uid() = user_id);
create policy "Users can delete own progress"  on public.progress for delete using (auth.uid() = user_id);


-- ── 4. Blast Scores ─────────────────────────────────────────────────────────
create table if not exists public.blast_scores (
  deck_id     text        not null references public.decks(id) on delete cascade,
  user_id     uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  best_score  int         default 0,
  primary key (deck_id, user_id)
);

alter table public.blast_scores enable row level security;

create policy "Users can read own blast scores"    on public.blast_scores for select using (auth.uid() = user_id);
create policy "Users can insert own blast scores"  on public.blast_scores for insert with check (auth.uid() = user_id);
create policy "Users can update own blast scores"  on public.blast_scores for update using (auth.uid() = user_id);
create policy "Users can delete own blast scores"  on public.blast_scores for delete using (auth.uid() = user_id);


-- ── 5. Anki Data ────────────────────────────────────────────────────────────
create table if not exists public.anki_data (
  card_id     text        not null references public.cards(id) on delete cascade,
  user_id     uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  interval_d  int         default 1,
  ease_factor numeric(3,2) default 2.50,
  due_date    timestamptz,
  reviews     int         default 0,
  primary key (card_id, user_id)
);

alter table public.anki_data enable row level security;

create policy "Users can read own anki data"    on public.anki_data for select using (auth.uid() = user_id);
create policy "Users can insert own anki data"  on public.anki_data for insert with check (auth.uid() = user_id);
create policy "Users can update own anki data"  on public.anki_data for update using (auth.uid() = user_id);
create policy "Users can delete own anki data"  on public.anki_data for delete using (auth.uid() = user_id);


-- ═══════════════════════════════════════════════════════════════════════════
-- Timestamp conflict resolution — auto-set updated_at on every UPDATE
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.set_updated_at()
returns trigger as $$
begin
  NEW.updated_at = now();
  return NEW;
end;
$$ language plpgsql;

create trigger decks_set_updated_at
  before update on public.decks
  for each row execute function public.set_updated_at();

create trigger cards_set_updated_at
  before update on public.cards
  for each row execute function public.set_updated_at();
