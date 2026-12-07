-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run
create table if not exists public.financas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dados jsonb not null,
  atualizado_em timestamptz not null default now()
);
alter table public.financas enable row level security;
create policy "dono le" on public.financas for select using (auth.uid() = user_id);
create policy "dono insere" on public.financas for insert with check (auth.uid() = user_id);
create policy "dono atualiza" on public.financas for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
