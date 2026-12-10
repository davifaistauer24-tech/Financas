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

-- Fotos do Quadro (v0.27): bucket privado "quadro", cada usuário só vê a própria pasta. Rodar uma vez.
insert into storage.buckets (id, name, public) values ('quadro', 'quadro', false) on conflict (id) do nothing;
create policy "quadro dono le" on storage.objects for select using (bucket_id = 'quadro' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "quadro dono insere" on storage.objects for insert with check (bucket_id = 'quadro' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "quadro dono atualiza" on storage.objects for update using (bucket_id = 'quadro' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "quadro dono apaga" on storage.objects for delete using (bucket_id = 'quadro' and (storage.foldername(name))[1] = auth.uid()::text);
