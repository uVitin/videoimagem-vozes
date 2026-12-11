// Chamadas ao ElevenLabs. Só roda no servidor: a chave nunca vai para o navegador.

import "server-only";
import { config } from "./config";
import type { Creditos, Locutor } from "./tipos";
import { paraLocutor, type VozElevenLabs } from "./vozes";
import { mockCreditos, mockVozes, mockTts } from "./mock";
import type { Ajustes, Modelo } from "./modos";

const API = "https://api.elevenlabs.io";

export class ErroElevenLabs extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function chamar(caminho: string, init?: RequestInit): Promise<Response> {
  if (!config.elevenLabsKey) {
    throw new ErroElevenLabs("A chave de API do ElevenLabs (ELEVENLABS_API_KEY) não está configurada.", 500);
  }
  const resp = await fetch(API + caminho, {
    ...init,
    headers: { "xi-api-key": config.elevenLabsKey, ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!resp.ok) throw new ErroElevenLabs(await mensagemDeErro(resp), resp.status);
  return resp;
}

async function mensagemDeErro(resp: Response): Promise<string> {
  let detalhe = "";
  try {
    const corpo = await resp.json();
    const d = corpo?.detail;
    detalhe = typeof d === "string" ? d : d?.message ?? JSON.stringify(corpo);
  } catch {
    detalhe = resp.statusText;
  }
  if (resp.status === 401) return `O ElevenLabs recusou a chave de API (${detalhe}).`;
  if (resp.status === 429) return `Limite de uso do ElevenLabs atingido. Tente de novo em instantes (${detalhe}).`;
  return `Erro do ElevenLabs (${resp.status}): ${detalhe}`;
}

let cacheVozes: { quando: number; vozes: Locutor[] } | null = null;
const CINCO_MIN = 5 * 60 * 1000;

/** Vozes da conta (Minhas vozes), já no formato do app. Guarda em cache por 5 minutos. */
export async function listarLocutores(forcar = false): Promise<Locutor[]> {
  if (config.mockElevenLabs) return mockVozes().map(paraLocutor);
  if (!forcar && cacheVozes && Date.now() - cacheVozes.quando < CINCO_MIN) return cacheVozes.vozes;

  const todas: VozElevenLabs[] = [];
  let pagina: string | null = null;
  for (let i = 0; i < 20; i++) {
    const qs = new URLSearchParams({ page_size: "100" });
    if (pagina) qs.set("next_page_token", pagina);
    const resp = await chamar(`/v2/voices?${qs}`);
    const dados = (await resp.json()) as { voices: VozElevenLabs[]; has_more?: boolean; next_page_token?: string | null };
    todas.push(...dados.voices);
    if (!dados.has_more || !dados.next_page_token) break;
    pagina = dados.next_page_token;
  }

  const vozes = todas.map(paraLocutor).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  cacheVozes = { quando: Date.now(), vozes };
  return vozes;
}

export async function buscarCreditos(): Promise<Creditos> {
  if (config.mockElevenLabs) return mockCreditos();
  const resp = await chamar("/v1/user/subscription");
  const d = (await resp.json()) as {
    tier?: string;
    character_count?: number;
    character_limit?: number;
    next_character_count_reset_unix?: number | null;
  };
  const usados = d.character_count ?? 0;
  const limite = d.character_limit ?? 0;
  return {
    plano: d.tier ?? "",
    usados,
    limite,
    restantes: Math.max(0, limite - usados),
    renovaEm: d.next_character_count_reset_unix ? new Date(d.next_character_count_reset_unix * 1000).toISOString() : null,
  };
}

/** Gera a fala em MP3 44,1 kHz 192 kbps (a melhor qualidade do plano Creator). */
export async function gerarFala(params: {
  vozId: string;
  texto: string;
  modelo: Modelo;
  ajustes: Ajustes;
}): Promise<{ audio: Buffer; creditos: number | null }> {
  if (config.mockElevenLabs) return mockTts(params.texto);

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
