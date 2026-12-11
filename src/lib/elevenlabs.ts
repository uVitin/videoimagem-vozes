// Chamadas ao ElevenLabs. Só roda no servidor: a chave nunca vai para o navegador.
// O app usa o ElevenLabs só para gerar fala e para conferir vozes pelo voice ID;
// a lista de locutores é do próprio app (veja catalogo.ts).

import "server-only";
import { config } from "./config";
import type { Creditos, Situacao } from "./tipos";
import type { VozElevenLabs } from "./vozes";
import { mockApi } from "./mock";
import type { Ajustes, Modelo } from "./modos";

const API = "https://api.elevenlabs.io";

export class ErroElevenLabs extends Error {
  constructor(
    message: string,
    public status: number,
    /** Código que o ElevenLabs manda em detail.status (ex.: "voice_not_found"). */
    public codigo = "",
  ) {
    super(message);
  }
}

async function chamar(caminho: string, init?: RequestInit): Promise<Response> {
  let resp: Response;
  if (config.mockElevenLabs) {
    resp = await mockApi(caminho, init);
  } else {
    if (!config.elevenLabsKey) {
      throw new ErroElevenLabs("A chave de API do ElevenLabs (ELEVENLABS_API_KEY) não está configurada.", 500);
    }
    resp = await fetch(API + caminho, {
      ...init,
      headers: { "xi-api-key": config.elevenLabsKey, ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  }
  if (!resp.ok) throw await erroDaResposta(resp);
  return resp;
}

async function erroDaResposta(resp: Response): Promise<ErroElevenLabs> {
  let detalhe = "";
  let codigo = "";
  try {
    const corpo = await resp.json();
    const d = corpo?.detail;
    if (typeof d === "string") detalhe = d;
    else {
      detalhe = d?.message ?? JSON.stringify(corpo);
      codigo = typeof d?.status === "string" ? d.status : "";
    }
  } catch {
    detalhe = resp.statusText;
  }
  let mensagem = `Erro do ElevenLabs (${resp.status}): ${detalhe}`;
  if (resp.status === 401) mensagem = `O ElevenLabs recusou a chave de API (${detalhe}).`;
  if (resp.status === 429) mensagem = `Limite de uso do ElevenLabs atingido. Tente de novo em instantes (${detalhe}).`;
  return new ErroElevenLabs(mensagem, resp.status, codigo);
}

/** O ElevenLabs respondeu que essa voz não existe (ou não está acessível para a conta). */
export function vozNaoEncontrada(e: unknown): boolean {
  if (!(e instanceof ErroElevenLabs)) return false;
  if (/voice_not_found|voice_does_not_exist/i.test(e.codigo)) return true;
  return e.status === 404 || (e.status === 400 && /voice.*(not found|does not exist|invalid)/i.test(e.message));
}

// ---------- Vozes da conta ("My Voices") ----------

let cacheConta: { quando: number; vozes: Map<string, VozElevenLabs> } | null = null;
const CINCO_MIN = 5 * 60 * 1000;

/** Vozes salvas na conta, por ID. Guarda em cache por 5 minutos. */
export async function vozesDaConta(forcar = false): Promise<Map<string, VozElevenLabs>> {
  if (!forcar && cacheConta && Date.now() - cacheConta.quando < CINCO_MIN) return cacheConta.vozes;
  const vozes = new Map<string, VozElevenLabs>();
  let pagina: string | null = null;
  for (let i = 0; i < 20; i++) {
    const qs = new URLSearchParams({ page_size: "100" });
    if (pagina) qs.set("next_page_token", pagina);
    const resp = await chamar(`/v2/voices?${qs}`);
    const dados = (await resp.json()) as { voices: VozElevenLabs[]; has_more?: boolean; next_page_token?: string | null };
    for (const v of dados.voices) vozes.set(v.voice_id, v);
    if (!dados.has_more || !dados.next_page_token) break;
    pagina = dados.next_page_token;
  }
  cacheConta = { quando: Date.now(), vozes };
  return vozes;
}

// ---------- Busca por voice ID ----------

/** Metadados de uma voz pelo ID (GET /v1/voices/{id}). Devolve null se o ElevenLabs não encontrar. */
async function buscarVozPorId(id: string): Promise<VozElevenLabs | null> {
  try {
    const resp = await chamar(`/v1/voices/${encodeURIComponent(id)}`);
    return (await resp.json()) as VozElevenLabs;
  } catch (e) {
    if (vozNaoEncontrada(e)) return null;
    throw e;
  }
}

/** Procura a voz na biblioteca pública. A API não busca por ID, então tentamos pelo termo e conferimos o ID. */
async function buscarNaBiblioteca(id: string): Promise<VozElevenLabs | null> {
  try {
    const qs = new URLSearchParams({ search: id, page_size: "20" });
    const resp = await chamar(`/v1/shared-voices?${qs}`);
    const dados = (await resp.json()) as { voices?: VozElevenLabs[] };
    return dados.voices?.find((v) => v.voice_id === id) ?? null;
  } catch {
    return null;
  }
}

function donoPublico(v: VozElevenLabs | null): string | null {
  return v?.public_owner_id ?? v?.sharing?.public_owner_id ?? null;
}

function saiEmDe(v: VozElevenLabs | null): string | null {
  const t = v?.sharing?.disable_at_unix;
  return t ? new Date(t * 1000).toISOString() : null;
}

export type VozConsultada = {
  voz: VozElevenLabs;
  situacao: Situacao;
  /** Dono público, necessário para salvar uma voz da biblioteca na conta. */
  dono: string | null;
  saiEm: string | null;
};

/** Encontra uma voz pelo voice ID: primeiro na conta, depois pelo ID direto, depois na biblioteca. */
export async function consultarVoz(id: string): Promise<VozConsultada | null> {
  const conta = (await vozesDaConta(true)).get(id);
  if (conta) return { voz: conta, situacao: "conta", dono: null, saiEm: saiEmDe(conta) };

  const direta = await buscarVozPorId(id);
  const daBiblioteca = direta && donoPublico(direta) ? null : await buscarNaBiblioteca(id);
  const voz = direta ?? daBiblioteca;
  if (!voz) return null;
  return {
    voz,
    situacao: "biblioteca",
    dono: donoPublico(direta) ?? donoPublico(daBiblioteca),
    saiEm: saiEmDe(direta) ?? saiEmDe(daBiblioteca),
  };
}

export type Verificacao = {
  /** true: a voz responde; false: o ElevenLabs diz que ela não existe mais; null: não deu para saber. */
  encontrada: boolean | null;
  situacao: Situacao;
  saiEm: string | null;
};

/**
 * Confere se uma voz do catálogo continua no ElevenLabs.
 * Vozes da conta: basta estar em "My Voices". Vozes da biblioteca: tentamos pelo ID;
 * se o ElevenLabs não mostrar, não marcamos como indisponível (só uma geração com erro faz isso).
 */
export async function verificarVoz(id: string, situacao: Situacao): Promise<Verificacao> {
  try {
    const conta = (await vozesDaConta()).get(id);
    if (conta) return { encontrada: true, situacao: "conta", saiEm: saiEmDe(conta) };
    if (situacao === "conta") return { encontrada: false, situacao, saiEm: null };
    const direta = await buscarVozPorId(id);
    return direta ? { encontrada: true, situacao, saiEm: saiEmDe(direta) } : { encontrada: null, situacao, saiEm: null };
  } catch {
    return { encontrada: null, situacao, saiEm: null };
  }
}

/** Salva uma voz da biblioteca em "My Voices". Ocupa uma vaga de voz do plano. Devolve o ID na conta. */
export async function salvarNaConta(dono: string, id: string, nome: string): Promise<string> {
  try {
    const resp = await chamar(`/v1/voices/add/${encodeURIComponent(dono)}/${encodeURIComponent(id)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ new_name: nome }),
    });
    const dados = (await resp.json()) as { voice_id?: string };
    cacheConta = null;
    return dados.voice_id || id;
  } catch (e) {
    if (e instanceof ErroElevenLabs && /limit/i.test(e.codigo + e.message)) {
      throw new ErroElevenLabs("A conta do ElevenLabs não tem mais vagas de voz. Remova uma voz em My Voices ou mude de plano.", 400, e.codigo);
    }
    if (e instanceof ErroElevenLabs && e.status === 401) {
      throw new ErroElevenLabs(`${e.message} A chave precisa da permissão "Voices: Write" para salvar vozes na conta.`, 401, e.codigo);
    }
    throw e;
  }
}

// ---------- Créditos ----------

export async function buscarCreditos(): Promise<Creditos> {
  const resp = await chamar("/v1/user/subscription");
  const d = (await resp.json()) as {
    tier?: string;
    character_count?: number;
    character_limit?: number;
    next_character_count_reset_unix?: number | null;
    voice_slots_used?: number;
    voice_limit?: number;
  };
  const usados = d.character_count ?? 0;
  const limite = d.character_limit ?? 0;
  return {
    plano: d.tier ?? "",
    usados,
    limite,
    restantes: Math.max(0, limite - usados),
    renovaEm: d.next_character_count_reset_unix ? new Date(d.next_character_count_reset_unix * 1000).toISOString() : null,
    vagas: typeof d.voice_limit === "number" ? { usadas: d.voice_slots_used ?? 0, limite: d.voice_limit } : null,
  };
}

// ---------- Fala ----------

/** Gera a fala em MP3 44,1 kHz 192 kbps (a melhor qualidade do plano Creator). */
export async function gerarFala(params: {
  vozId: string;
  texto: string;
  modelo: Modelo;
  ajustes: Ajustes;
}): Promise<{ audio: Buffer; creditos: number | null }> {
  const { modelo, ajustes } = params;
  // O v4 só usa estabilidade e similaridade; velocidade, estilo e speaker boost são dos modelos v2/Flash.
  const voiceSettings: Record<string, number | boolean> = {
    stability: ajustes.estabilidade / 100,
    similarity_boost: ajustes.similaridade / 100,
  };
  if (!modelo.expressivo) {
    voiceSettings.style = ajustes.estilo / 100;
    voiceSettings.speed = ajustes.velocidade;
    voiceSettings.use_speaker_boost = true;
  }

  const resp = await chamar(
    `/v1/text-to-speech/${encodeURIComponent(params.vozId)}?output_format=mp3_44100_192`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: params.texto,
        model_id: modelo.id,
        voice_settings: voiceSettings,
      }),
    },
  );

  const custo = Number(resp.headers.get("character-cost") ?? resp.headers.get("x-character-count") ?? NaN);
  return {
    audio: Buffer.from(await resp.arrayBuffer()),
    creditos: Number.isFinite(custo) ? custo : null,
  };
}
