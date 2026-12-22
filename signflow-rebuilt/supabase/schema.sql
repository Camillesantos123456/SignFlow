-- SignFlow database schema (execute in Supabase SQL Editor)
create extension if not exists pgcrypto;
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'Pendente' check (status in ('Pendente','Assinado','Rascunho')),
  storage_path text,
  created_at timestamptz not null default now()
);
create table if not exists public.signers (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  name text not null,
  email text not null,
  status text not null default 'Pendente' check (status in ('Pendente','Assinado')),
  signed_at timestamptz
);
alter table public.documents enable row level security;
alter table public.signers enable row level security;
create policy "Owners can manage their documents" on public.documents for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "Owners can manage signers of their documents" on public.signers for all using (
  exists(select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid())
) with check (
  exists(select 1 from public.documents d where d.id = document_id and d.owner_id = auth.uid())
);
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('signflow-documents','signflow-documents',false,20971520,array['application/pdf'])
on conflict (id) do nothing;
create policy "Users upload own PDFs" on storage.objects for insert to authenticated
with check (bucket_id = 'signflow-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users read own PDFs" on storage.objects for select to authenticated
using (bucket_id = 'signflow-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users delete own PDFs" on storage.objects for delete to authenticated
using (bucket_id = 'signflow-documents' and (storage.foldername(name))[1] = auth.uid()::text);
