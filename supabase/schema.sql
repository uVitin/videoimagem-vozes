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

-- ---------- Catálogo de locutores (adicionados pelo voice ID) ----------
-- A lista de locutores é do app: mexer em "My Voices" no site do ElevenLabs não muda nada aqui.

create table if not exists public.locutores (
  voz_id             text primary key,
  criado_em          timestamptz not null default now(),
  criado_por         text not null default '',
  nome               text not null,
  sexo               text not null default 'Não informado',
  idiomas            text[] not null default '{}',
  tons               text[] not null default '{}',
  preview_elevenlabs text,
  demo_arquivo       text,
  situacao           text not null default 'conta',   -- 'conta' ou 'biblioteca'
  id_geracao         text,                            -- ID usado para gerar, se o ElevenLabs der outro
  dono_publico       text,                            -- para salvar uma voz da biblioteca na conta
  indisponivel       boolean not null default false,
  sai_em             timestamptz,
  oculto             boolean not null default false,
  verificado_em      timestamptz
);

alter table public.locutores enable row level security;

-- Pasta privada para os demos próprios.
insert into storage.buckets (id, name, public)
values ('demos', 'demos', false)
on conflict (id) do nothing;

-- ---------- Cópia no Google Drive ----------
-- Pasta de cada locutor no Drive (continua registrada mesmo se o locutor sair do catálogo).
create table if not exists public.drive_pastas (
  voz_id   text primary key,
  pasta_id text not null,
  nome     text not null
);

alter table public.drive_pastas enable row level security;

-- Arquivos (MP3 e WAV) de cada locução no Drive. Vazio = ainda não subiu.
alter table public.locucoes add column if not exists drive_arquivos   text[];
alter table public.locucoes add column if not exists drive_enviada_em timestamptz;
