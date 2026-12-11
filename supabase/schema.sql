-- App Vozes Videoimagem · estrutura do banco no Supabase.
-- Rode uma vez no SQL Editor do projeto (Supabase > SQL Editor > New query > Run).

create table if not exists public.locucoes (
  id            uuid primary key default gen_random_uuid(),
  criada_em     timestamptz not null default now(),
  usuario_email text not null,
  usuario_nome  text not null default '',
  voz_id        text not null,
  voz_nome      text not null,
  texto         text not null,
  modo          text not null,
  modelo        text not null,
  ajustes       jsonb not null,
  caracteres    integer not null,
  creditos      integer,
  duracao_seg   real,
  arquivo       text not null
);

create index if not exists locucoes_voz_data on public.locucoes (voz_id, criada_em desc);

-- Segurança: ninguém acessa a tabela pelo navegador. Só o servidor do app,
-- com a chave secreta, lê e grava (depois de conferir o login @videoimagem.com).
alter table public.locucoes enable row level security;

-- Pasta privada para os áudios.
insert into storage.buckets (id, name, public)
values ('locucoes', 'locucoes', false)
on conflict (id) do nothing;
