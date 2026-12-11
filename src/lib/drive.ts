// Cópia das locuções no Google Drive.
// Cada locutor tem uma pasta (com o nome dele) dentro da pasta do app no drive JOBS,
// e cada locução gerada sobe para lá em MP3 e WAV. Quem escreve é uma conta de serviço
// do Google Cloud (projeto "App Vozes") com acesso só a essa pasta.
//
// O envio nunca atrapalha a geração: roda depois da resposta e, se falhar, a locução
// fica pendente e sobe na próxima rodada (próxima geração ou sincronização manual).

import "server-only";
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config, driveConfigurado } from "./config";
import { supabaseAdmin } from "./supabase/server";
import { lerAudio } from "./historico";
import { paraWav } from "./audio";
import type { Locucao } from "./tipos";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id";
const PASTA_MIME = "application/vnd.google-apps.folder";

type Credenciais = { client_email: string; private_key: string };

// ---------- Autenticação da conta de serviço ----------

let credenciais: Credenciais | null = null;
let token: { valor: string; expira: number } | null = null;

async function lerCredenciais(): Promise<Credenciais> {
  if (credenciais) return credenciais;
  let bruto = config.driveCredenciais;
  if (!bruto && config.driveCredenciaisArquivo) bruto = await readFile(config.driveCredenciaisArquivo, "utf8");
  // Aceita o JSON como está ou em base64.
  const json = bruto.trim().startsWith("{") ? bruto : Buffer.from(bruto, "base64").toString("utf8");
  const c = JSON.parse(json) as Credenciais;
  if (!c.client_email || !c.private_key) throw new Error("As credenciais do Google Drive estão incompletas.");
  credenciais = c;
  return c;
}

function base64url(dados: string | Buffer): string {
  return Buffer.from(dados).toString("base64url");
}

async function acesso(): Promise<string> {
  if (token && token.expira > Date.now() + 60_000) return token.valor;
  const c = await lerCredenciais();
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const corpo = base64url(
    JSON.stringify({
      iss: c.client_email,
      scope: "https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      iat: agora,
      exp: agora + 3600,
    }),
  );
  const assinatura = createSign("RSA-SHA256").update(`${cabecalho}.${corpo}`).sign(c.private_key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${cabecalho}.${corpo}.${base64url(assinatura)}`,
    }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google recusou a conta de serviço: ${j.error_description ?? r.status}`);
  token = { valor: j.access_token, expira: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.valor;
}

async function drive<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(caminho.startsWith("http") ? caminho : API + caminho, {
    ...init,
    headers: { Authorization: `Bearer ${await acesso()}`, ...(init.headers ?? {}) },
  });
  if (!r.ok) {
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(`Google Drive: ${j.error?.message ?? r.status}`);
  }
  return (await r.json()) as T;
}

// ---------- Pastas dos locutores ----------

/** Nome que o Drive aceita sem confusão (sem barras). */
function nomeDePasta(nome: string): string {
  return nome.replace(/[\\/]+/g, "-").trim() || "Sem nome";
}

async function acharPastaPorNome(nome: string): Promise<string | null> {
  const q = `'${config.drivePasta}' in parents and mimeType='${PASTA_MIME}' and name='${nome.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and trashed=false`;
  const qs = new URLSearchParams({ q, fields: "files(id)", supportsAllDrives: "true", includeItemsFromAllDrives: "true", pageSize: "1" });
  const j = await drive<{ files: { id: string }[] }>(`/files?${qs}`);
  return j.files[0]?.id ?? null;
}

async function criarPasta(nome: string): Promise<string> {
  const j = await drive<{ id: string }>(`/files?supportsAllDrives=true&fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: nome, mimeType: PASTA_MIME, parents: [config.drivePasta] }),
  });
  return j.id;
}

/**
 * Pasta do locutor no Drive: a já registrada, uma com o mesmo nome que já exista, ou uma nova.
 * Se o locutor mudou de nome no app, a pasta é renomeada junto.
 */
export async function pastaDoLocutor(vozId: string, nome: string): Promise<string> {
  const sb = supabaseAdmin();
  const nomePasta = nomeDePasta(nome);
  const { data, error } = await sb.from("drive_pastas").select("pasta_id, nome").eq("voz_id", vozId).maybeSingle();
  if (error) throw new Error(`Não foi possível ler as pastas do Drive: ${error.message}`);

  if (data) {
    const reg = data as { pasta_id: string; nome: string };
    if (reg.nome !== nomePasta) {
      await drive(`/files/${reg.pasta_id}?supportsAllDrives=true&fields=id`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nomePasta }),
      });
      await sb.from("drive_pastas").update({ nome: nomePasta }).eq("voz_id", vozId);
    }
    return reg.pasta_id;
  }

  const pastaId = (await acharPastaPorNome(nomePasta)) ?? (await criarPasta(nomePasta));
  const ins = await sb.from("drive_pastas").upsert({ voz_id: vozId, pasta_id: pastaId, nome: nomePasta });
  if (ins.error) throw new Error(`Não foi possível registrar a pasta do Drive: ${ins.error.message}`);
  return pastaId;
}

// ---------- Envio das locuções ----------

function nomeDoArquivo(l: Locucao, ext: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(l.criadaEm));
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  const data = `${p("year")}-${p("month")}-${p("day")} ${p("hour")}h${p("minute")}`;
  const inicio = l.texto
    .replace(/\[[^\]]*\]|<[^>]*>/g, " ")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .trim().split(/\s+/).slice(0, 6).join(" ");
  return `${data} – ${nomeDePasta(l.vozNome)}${inicio ? " – " + inicio : ""}.${ext}`;
}

async function subirArquivo(pastaId: string, nome: string, tipo: string, corpo: Buffer): Promise<string> {
  const fronteira = `vozes${Date.now().toString(36)}`;
  const meta = JSON.stringify({ name: nome, parents: [pastaId] });
  const inicio = Buffer.from(
    `--${fronteira}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${fronteira}\r\nContent-Type: ${tipo}\r\n\r\n`,
  );
  const fim = Buffer.from(`\r\n--${fronteira}--`);
  const j = await drive<{ id: string }>(UPLOAD, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${fronteira}` },
    body: new Uint8Array(Buffer.concat([inicio, corpo, fim])),
  });
  return j.id;
}

/** Sobe uma locução (MP3 e WAV) para a pasta do locutor. */
async function enviarLocucao(id: string): Promise<void> {
  const achado = await lerAudio(id);
  if (!achado) return;
  const { locucao, mp3 } = achado;
  const pastaId = await pastaDoLocutor(locucao.vozId, locucao.vozNome);
  const arquivos = [
    await subirArquivo(pastaId, nomeDoArquivo(locucao, "mp3"), "audio/mpeg", mp3),
    await subirArquivo(pastaId, nomeDoArquivo(locucao, "wav"), "audio/wav", await paraWav(mp3)),
  ];
  await supabaseAdmin().from("locucoes").update({ drive_arquivos: arquivos }).eq("id", id);
}

/**
 * Sobe as locuções que ainda não estão no Drive, das mais antigas para as mais novas.
 * Cada uma é "reservada" antes (drive_enviada_em), para duas rodadas ao mesmo tempo não
 * subirem a mesma locução duas vezes; se o envio falhar, a reserva é desfeita.
 * drive_arquivos guarda os IDs dos arquivos no Drive: preenchido = já está lá.
 */
export async function enviarPendentes(limite = 10): Promise<{ enviadas: number; falhas: string[] }> {
  if (!driveConfigurado) return { enviadas: 0, falhas: [] };
  const sb = supabaseAdmin();
  // Pendente: ainda sem arquivos no Drive e sem reserva, ou com uma reserva velha
  // (o servidor parou no meio do envio).
  const pendente = () =>
    `drive_enviada_em.is.null,drive_enviada_em.lt.${new Date(Date.now() - 10 * 60_000).toISOString()}`;
  const { data, error } = await sb
    .from("locucoes")
    .select("id")
    .is("drive_arquivos", null)
    .or(pendente())
    .order("criada_em", { ascending: true })
    .limit(limite);
  if (error) throw new Error(`Não foi possível ler as locuções pendentes: ${error.message}`);

  let enviadas = 0;
  const falhas: string[] = [];
  for (const { id } of data as { id: string }[]) {
    const reserva = await sb
      .from("locucoes")
      .update({ drive_enviada_em: new Date().toISOString() })
      .eq("id", id)
      .is("drive_arquivos", null)
      .or(pendente())
      .select("id");
    if (reserva.error || !reserva.data?.length) continue;
    try {
      await enviarLocucao(id);
      enviadas++;
    } catch (e) {
      await sb.from("locucoes").update({ drive_enviada_em: null }).eq("id", id);
      falhas.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (falhas.length) console.error("[drive] falhas no envio:", falhas);
  return { enviadas, falhas };
}

/** Para usar com after(): garante a pasta do locutor sem nunca derrubar a requisição. */
export async function garantirPasta(vozId: string, nome: string): Promise<void> {
  if (!driveConfigurado) return;
  try {
    await pastaDoLocutor(vozId, nome);
  } catch (e) {
    console.error("[drive] pasta do locutor:", e);
  }
}

/** Para usar com after(): envia o que estiver pendente sem nunca derrubar a requisição. */
export async function sincronizarEmSegundoPlano(): Promise<void> {
  try {
    await enviarPendentes(3);
  } catch (e) {
    console.error("[drive] sincronização:", e);
  }
}
