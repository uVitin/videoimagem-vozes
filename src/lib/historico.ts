// Histórico de locuções: dados no banco e áudio guardado como arquivo.
// Em produção usa o Supabase. Sem Supabase, só em desenvolvimento, guarda numa pasta local.

import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config, supabaseConfigurado } from "./config";
import { supabaseAdmin } from "./supabase/server";
import type { Locucao } from "./tipos";

const BUCKET = "locucoes";
const LIMITE = 100;

export type NovaLocucao = Omit<Locucao, "id" | "criadaEm">;

type Linha = {
  id: string;
  criada_em: string;
  usuario_email: string;
  usuario_nome: string;
  voz_id: string;
  voz_nome: string;
  texto: string;
  modo: string;
  modelo: string;
  ajustes: Locucao["ajustes"];
  caracteres: number;
  creditos: number | null;
  duracao_seg: number | null;
  arquivo: string;
};

function daLinha(l: Linha): Locucao {
  return {
    id: l.id,
    criadaEm: l.criada_em,
    usuarioEmail: l.usuario_email,
    usuarioNome: l.usuario_nome,
    vozId: l.voz_id,
    vozNome: l.voz_nome,
    texto: l.texto,
    modo: l.modo as Locucao["modo"],
    modelo: l.modelo as Locucao["modelo"],
    ajustes: l.ajustes,
    caracteres: l.caracteres,
    creditos: l.creditos,
    duracaoSeg: l.duracao_seg,
  };
}

function usarLocal(): boolean {
  if (supabaseConfigurado) return false;
  if (config.isProd) throw new Error("O Supabase não está configurado (veja o guia de configuração).");
  return true;
}

// ---------- Supabase ----------

async function salvarSupabase(nova: NovaLocucao, mp3: Buffer): Promise<Locucao> {
  const sb = supabaseAdmin();
  const id = randomUUID();
  const arquivo = `${nova.vozId}/${id}.mp3`;
  const up = await sb.storage.from(BUCKET).upload(arquivo, mp3, { contentType: "audio/mpeg", upsert: false });
  if (up.error) throw new Error(`Não foi possível guardar o áudio: ${up.error.message}`);

  const { data, error } = await sb
    .from("locucoes")
    .insert({
      id,
      usuario_email: nova.usuarioEmail,
      usuario_nome: nova.usuarioNome,
      voz_id: nova.vozId,
      voz_nome: nova.vozNome,
      texto: nova.texto,
      modo: nova.modo,
      modelo: nova.modelo,
      ajustes: nova.ajustes,
      caracteres: nova.caracteres,
      creditos: nova.creditos,
      duracao_seg: nova.duracaoSeg,
      arquivo,
    })
    .select()
    .single();
  if (error) {
    await sb.storage.from(BUCKET).remove([arquivo]);
    throw new Error(`Não foi possível salvar no histórico: ${error.message}`);
  }
  return daLinha(data as Linha);
}

// ---------- Pasta local (só desenvolvimento) ----------

const PASTA = path.join(/*turbopackIgnore: true*/ process.cwd(), ".dados-dev");
const INDICE = path.join(PASTA, "locucoes.json");

async function lerIndice(): Promise<Locucao[]> {
  try {
    return JSON.parse(await readFile(INDICE, "utf8")) as Locucao[];
  } catch {
    return [];
  }
}

async function salvarLocal(nova: NovaLocucao, mp3: Buffer): Promise<Locucao> {
  await mkdir(path.join(PASTA, "audios"), { recursive: true });
  const loc: Locucao = { ...nova, id: randomUUID(), criadaEm: new Date().toISOString() };
  await writeFile(path.join(PASTA, "audios", `${loc.id}.mp3`), mp3);
  const todas = await lerIndice();
  todas.unshift(loc);
  await writeFile(INDICE, JSON.stringify(todas, null, 2));
  return loc;
}

// ---------- Interface usada pelas rotas ----------

export async function salvarLocucao(nova: NovaLocucao, mp3: Buffer): Promise<Locucao> {
  return usarLocal() ? salvarLocal(nova, mp3) : salvarSupabase(nova, mp3);
}

export async function listarLocucoes(vozId: string): Promise<Locucao[]> {
  if (usarLocal()) return (await lerIndice()).filter((l) => l.vozId === vozId).slice(0, LIMITE);
  const { data, error } = await supabaseAdmin()
    .from("locucoes")
    .select("*")
    .eq("voz_id", vozId)
    .order("criada_em", { ascending: false })
    .limit(LIMITE);
  if (error) throw new Error(`Não foi possível ler o histórico: ${error.message}`);
  return (data as Linha[]).map(daLinha);
}

/** Quantas locuções cada voz já tem (para os cartões). */
export async function contarPorVoz(): Promise<Record<string, number>> {
  const contagem: Record<string, number> = {};
  if (usarLocal()) {
    for (const l of await lerIndice()) contagem[l.vozId] = (contagem[l.vozId] ?? 0) + 1;
    return contagem;
  }
  const { data, error } = await supabaseAdmin().from("locucoes").select("voz_id").limit(50_000);
  if (error) throw new Error(`Não foi possível contar as locuções: ${error.message}`);
  for (const l of data as { voz_id: string }[]) contagem[l.voz_id] = (contagem[l.voz_id] ?? 0) + 1;
  return contagem;
}

export async function lerAudio(id: string): Promise<{ locucao: Locucao; mp3: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;

  if (usarLocal()) {
    const loc = (await lerIndice()).find((l) => l.id === id);
    if (!loc) return null;
    return { locucao: loc, mp3: await readFile(path.join(PASTA, "audios", `${id}.mp3`)) };
  }

  const sb = supabaseAdmin();
  const { data, error } = await sb.from("locucoes").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Não foi possível ler a locução: ${error.message}`);
  if (!data) return null;
  const linha = data as Linha;
  const arq = await sb.storage.from(BUCKET).download(linha.arquivo);
  if (arq.error) throw new Error(`Não foi possível baixar o áudio: ${arq.error.message}`);
  return { locucao: daLinha(linha), mp3: Buffer.from(await arq.data.arrayBuffer()) };
}
