-- ==========================================
-- カンパイ調整（Party Scheduler）用 Supabase スキーマ
-- Supabase Dashboard -> SQL Editor に貼り付けて Run するだけで構築完了します
-- ==========================================

-- 1. イベントテーブル
create table if not exists public.party_events (
  id text primary key,
  title text not null,
  description text not null default '',
  organizer_name text not null default '',
  candidate_dates jsonb not null default '[]'::jsonb,
  enable_preference_poll boolean not null default true,
  enable_bill_splitter boolean not null default true,
  confirmed_date_id text,
  venue_name text not null default '',
  venue_url text not null default '',
  total_bill_amount integer not null default 0,
  payment_link text not null default '',
  paid_participant_ids jsonb not null default '[]'::jsonb,
  weight_overrides jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. 参加者の出欠回答テーブル
create table if not exists public.party_responses (
  id text primary key,
  event_id text not null references public.party_events(id) on delete cascade,
  participant_name text not null,
  answers jsonb not null default '{}'::jsonb,
  participation_tags jsonb not null default '[]'::jsonb,
  favorite_cuisines jsonb not null default '[]'::jsonb,
  budget_preference text not null default '',
  dietary_notes text not null default '',
  comment text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_party_responses_event_id on public.party_responses(event_id);

-- 3. URLを知っている全員がログイン不要で閲覧・回答できるようにRLSポリシーを設定
alter table public.party_events enable row level security;
alter table public.party_responses enable row level security;

drop policy if exists "Allow public select party_events" on public.party_events;
create policy "Allow public select party_events" on public.party_events for select using (true);

drop policy if exists "Allow public insert party_events" on public.party_events;
create policy "Allow public insert party_events" on public.party_events for insert with check (true);

drop policy if exists "Allow public update party_events" on public.party_events;
create policy "Allow public update party_events" on public.party_events for update using (true);

drop policy if exists "Allow public select party_responses" on public.party_responses;
create policy "Allow public select party_responses" on public.party_responses for select using (true);

drop policy if exists "Allow public insert party_responses" on public.party_responses;
create policy "Allow public insert party_responses" on public.party_responses for insert with check (true);

drop policy if exists "Allow public update party_responses" on public.party_responses;
create policy "Allow public update party_responses" on public.party_responses for update using (true);

drop policy if exists "Allow public delete party_responses" on public.party_responses;
create policy "Allow public delete party_responses" on public.party_responses for delete using (true);
