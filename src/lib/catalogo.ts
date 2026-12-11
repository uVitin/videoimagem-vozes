// Catálogo de locutores do app: quem aparece na tela, com nome, tons, idiomas e demo.
// É do próprio app: mexer na lista do site do ElevenLabs não muda nada aqui.
// Em produção fica no Supabase (tabela "locutores" e pasta "demos").
// Sem Supabase, só em desenvolvimento, fica numa pasta local.

import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { config, supabaseConfigurado } from "./config";
import { supabaseAdmin } from "./supabase/server";
import type { DadosLocutor, Locutor, Situacao } from "./tipos";

const BUCKET = "demos";

export type Registro = DadosLocutor & {
  id: string;
  criadoEm: string;
  criadoPor: string;
  previewElevenLabs: string | null;
  demoArquivo: string | null;
  situacao: Situacao;
  /** ID usado para gerar. Igual ao id, a não ser que o ElevenLabs dê outro ao salvar a voz na conta. */
  idGeracao: string;
  dono: string | null;
  indisponivel: boolean;
  saiEm: string | null;
  oculto: boolean;
  verificadoEm: string | null;
};

type Linha = {
  voz_id: string;
  criado_em: string;
  criado_por: string;
  nome: string;
  sexo: string;
  idiomas: string[];
  tons: string[];
  preview_elevenlabs: string | null;
  demo_arquivo: string | null;
  situacao: string;
  id_geracao: string | null;
  dono_publico: string | null;
  indisponivel: boolean;
  sai_em: string | null;
  oculto: boolean;
  verificado_em: string | null;
};

function daLinha(l: Linha): Registro {
  return {
    id: l.voz_id,
    criadoEm: l.criado_em,
    criadoPor: l.criado_por,
    nome: l.nome,
    sexo: l.sexo,
    idiomas: l.idiomas ?? [],
    tons: l.tons ?? [],
    previewElevenLabs: l.preview_elevenlabs,
    demoArquivo: l.demo_arquivo,
    situacao: l.situacao === "biblioteca" ? "biblioteca" : "conta",
    idGeracao: l.id_geracao || l.voz_id,
    dono: l.dono_publico,
    indisponivel: l.indisponivel,
    saiEm: l.sai_em,
    oculto: l.oculto,
    verificadoEm: l.verificado_em,
  };
}

const COLUNAS: Record<keyof Omit<Registro, "id">, keyof Linha> = {
  criadoEm: "criado_em",
  criadoPor: "criado_por",
  nome: "nome",
  sexo: "sexo",
  idiomas: "idiomas",
  tons: "tons",
  previewElevenLabs: "preview_elevenlabs",
  demoArquivo: "demo_arquivo",
  situacao: "situacao",
  idGeracao: "id_geracao",
  dono: "dono_publico",
  indisponivel: "indisponivel",
  saiEm: "sai_em",
  oculto: "oculto",
  verificadoEm: "verificado_em",
};

function paraLinha(r: Partial<Registro>): Partial<Linha> {
  const linha: Record<string, unknown> = {};
  if (r.id !== undefined) linha.voz_id = r.id;
  for (const [chave, coluna] of Object.entries(COLUNAS)) {
    const valor = r[chave as keyof Registro];
    if (valor !== undefined) linha[coluna] = valor;
  }
  return linha as Partial<Linha>;
}

/** O que a tela recebe. O demo próprio passa pelo app (a pasta é privada). */
export function paraLocutor(r: Registro): Locutor {
  const versao = r.demoArquivo ? createHash("sha1").update(r.demoArquivo).digest("hex").slice(0, 8) : "";
  return {
    id: r.id,
    nome: r.nome,
    sexo: r.sexo,
    idiomas: r.idiomas,
    idioma: r.idiomas[0] ?? "Não informado",
    tons: r.tons,
    previewUrl: r.demoArquivo ? `/api/locutores/${encodeURIComponent(r.id)}/demo?v=${versao}` : r.previewElevenLabs,
    demoProprio: Boolean(r.demoArquivo),
    situacao: r.situacao,
    indisponivel: r.indisponivel,
    saiEm: r.saiEm,
    oculto: r.oculto,
    podeSalvarNaConta: r.situacao === "biblioteca" && Boolean(r.dono),
  };
}

function usarLocal(): boolean {
  if (supabaseConfigurado) return false;
  if (config.isProd) throw new Error("O Supabase não está configurado (veja o guia de configuração).");
  return true;
}

// ---------- Pasta local (só desenvolvimento) ----------

const PASTA = path.join(/*turbopackIgnore: true*/ process.cwd(), ".dados-dev");
const INDICE = path.join(PASTA, "locutores.json");
const PASTA_DEMOS = path.join(PASTA, "demos");

async function lerLocal(): Promise<Registro[]> {
  try {
    return JSON.parse(await readFile(INDICE, "utf8")) as Registro[];
  } catch {
    return [];
  }
}

async function gravarLocal(todos: Registro[]): Promise<void> {
  await mkdir(PASTA, { recursive: true });
  await writeFile(INDICE, JSON.stringify(todos, null, 2));
}

function arquivoLocal(arquivo: string): string {
  // O nome vem do próprio app, mas conferimos para nunca sair da pasta de demos.
  const destino = path.join(PASTA_DEMOS, arquivo);
  if (!destino.startsWith(PASTA_DEMOS + path.sep)) throw new Error("Caminho de demo inválido.");
  return destino;
}

// ---------- Interface usada pelas rotas ----------

export async function listarRegistros(): Promise<Registro[]> {
  let todos: Registro[];
  if (usarLocal()) {
    todos = await lerLocal();
  } else {
    const { data, error } = await supabaseAdmin().from("locutores").select("*").limit(2000);
    if (error) throw new Error(`Não foi possível ler o catálogo de locutores: ${error.message}`);
    todos = (data as Linha[]).map(daLinha);
  }
  return todos.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export async function obterRegistro(id: string): Promise<Registro | null> {
  if (usarLocal()) return (await lerLocal()).find((r) => r.id === id) ?? null;
  const { data, error } = await supabaseAdmin().from("locutores").select("*").eq("voz_id", id).maybeSingle();
  if (error) throw new Error(`Não foi possível ler o locutor: ${error.message}`);
  return data ? daLinha(data as Linha) : null;
}

export async function inserirRegistro(r: Registro): Promise<Registro> {
  if (usarLocal()) {
    const todos = await lerLocal();
    if (todos.some((x) => x.id === r.id)) throw new Error("Esse locutor já está no catálogo.");
    todos.push(r);
    await gravarLocal(todos);
    return r;
  }
  const { data, error } = await supabaseAdmin().from("locutores").insert(paraLinha(r)).select().single();
  if (error) {
    if (error.code === "23505") throw new Error("Esse locutor já está no catálogo.");
    throw new Error(`Não foi possível salvar o locutor: ${error.message}`);
  }
  return daLinha(data as Linha);
}

export async function atualizarRegistro(id: string, campos: Partial<Omit<Registro, "id">>): Promise<Registro | null> {
  if (usarLocal()) {
    const todos = await lerLocal();
    const i = todos.findIndex((r) => r.id === id);
    if (i < 0) return null;
    todos[i] = { ...todos[i], ...campos };
    await gravarLocal(todos);
    return todos[i];
  }
  const { data, error } = await supabaseAdmin().from("locutores").update(paraLinha(campos)).eq("voz_id", id).select().maybeSingle();
  if (error) throw new Error(`Não foi possível atualizar o locutor: ${error.message}`);
  return data ? daLinha(data as Linha) : null;
}

/** Tira o locutor do catálogo (e apaga o demo próprio). O histórico de locuções continua guardado. */
export async function removerRegistro(id: string): Promise<void> {
  const r = await obterRegistro(id);
  if (!r) return;
  if (r.demoArquivo) await apagarArquivoDeDemo(r.demoArquivo);
  if (usarLocal()) {
    await gravarLocal((await lerLocal()).filter((x) => x.id !== id));
    return;
  }
  const { error } = await supabaseAdmin().from("locutores").delete().eq("voz_id", id);
  if (error) throw new Error(`Não foi possível remover o locutor: ${error.message}`);
}

// ---------- Demos próprios ----------

async function apagarArquivoDeDemo(arquivo: string): Promise<void> {
  try {
    if (usarLocal()) await rm(arquivoLocal(arquivo), { force: true });
    else await supabaseAdmin().storage.from(BUCKET).remove([arquivo]);
  } catch {
    // Um arquivo antigo que sobrou não atrapalha nada.
  }
}

function pastaDaVoz(id: string): string {
  return id.replace(/[^A-Za-z0-9_-]/g, "_");
}

/** Guarda o MP3 como demo do locutor e apaga o demo anterior. */
export async function guardarDemo(id: string, mp3: Buffer): Promise<Registro> {
  const r = await obterRegistro(id);
  if (!r) throw new Error("Locutor não encontrado no catálogo.");
  const arquivo = `${pastaDaVoz(id)}/${randomUUID()}.mp3`;
  if (usarLocal()) {
    const destino = arquivoLocal(arquivo);
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, mp3);
  } else {
    const up = await supabaseAdmin().storage.from(BUCKET).upload(arquivo, mp3, { contentType: "audio/mpeg", upsert: false });
    if (up.error) throw new Error(`Não foi possível guardar o demo: ${up.error.message}`);
  }
  const atualizado = await atualizarRegistro(id, { demoArquivo: arquivo });
  if (r.demoArquivo) await apagarArquivoDeDemo(r.demoArquivo);
  return atualizado ?? { ...r, demoArquivo: arquivo };
}

/** Volta a usar a prévia do ElevenLabs. */
export async function removerDemo(id: string): Promise<Registro | null> {
  const r = await obterRegistro(id);
  if (!r) return null;
  const atualizado = await atualizarRegistro(id, { demoArquivo: null });
  if (r.demoArquivo) await apagarArquivoDeDemo(r.demoArquivo);
  return atualizado;
}

export async function lerDemo(id: string): Promise<Buffer | null> {
  const r = await obterRegistro(id);
  if (!r?.demoArquivo) return null;
  if (usarLocal()) return readFile(arquivoLocal(r.demoArquivo));
  const arq = await supabaseAdmin().storage.from(BUCKET).download(r.demoArquivo);
  if (arq.error) throw new Error(`Não foi possível ler o demo: ${arq.error.message}`);
  return Buffer.from(await arq.data.arrayBuffer());
}

// ---------- Envio de arquivo grande direto para o Supabase ----------
// A Vercel só aceita pedidos de até ~4,5 MB. Um WAV de demo passa disso, então o navegador
// envia o arquivo original direto para o Supabase (com uma autorização de uso único)
// e o app converte depois.

const PREFIXO_ENVIO = "envios/";

/** null quando não há Supabase (teste local): aí o navegador manda o arquivo direto para o app. */
export async function autorizarEnvio(id: string, extensao: string): Promise<{ caminho: string; token: string } | null> {
  if (usarLocal()) return null;
  const ext = extensao.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "audio";
  const caminho = `${PREFIXO_ENVIO}${pastaDaVoz(id)}/${randomUUID()}.${ext}`;
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUploadUrl(caminho);
  if (error) throw new Error(`Não foi possível preparar o envio: ${error.message}`);
  return { caminho: data.path, token: data.token };
}

/** Lê e apaga o arquivo original enviado pelo navegador. */
export async function pegarEnvio(id: string, caminho: string): Promise<Buffer> {
  if (!caminho.startsWith(`${PREFIXO_ENVIO}${pastaDaVoz(id)}/`) || caminho.includes("..")) {
    throw new Error("Envio inválido.");
  }
  const sb = supabaseAdmin().storage.from(BUCKET);
  const arq = await sb.download(caminho);
  if (arq.error) throw new Error(`Não foi possível ler o arquivo enviado: ${arq.error.message}`);
  const dados = Buffer.from(await arq.data.arrayBuffer());
  await sb.remove([caminho]);
  return dados;
}
