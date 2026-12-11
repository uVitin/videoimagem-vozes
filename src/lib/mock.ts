// Modo de teste local (ELEVENLABS_MOCK=1): um ElevenLabs de mentira, para ver e testar o app
// sem gastar créditos. Responde às mesmas rotas da API de verdade, então o resto do app
// roda o mesmo código nos dois casos. Nunca é usado em produção.
//
// Vozes da "conta": as 8 primeiras. Vozes da "biblioteca": mock-lib-marina funciona direto
// pelo ID; mock-lib-joao só gera depois de salva na conta e avisa que sai do ar em 20 dias.
// Para simular uma voz apagada da conta: MOCK_VOZES_REMOVIDAS=mock-caio (reinicie o servidor).

import "server-only";
import type { VozElevenLabs } from "./vozes";
import { gerarTom } from "./audio";

type VozMock = VozElevenLabs & { biblioteca?: { dono: string; usaDireto: boolean } };

const VOZES: VozMock[] = [
  { voice_id: "mock-helena", name: "Helena", category: "professional", labels: { gender: "female", language: "pt", descriptive: "warm", use_case: "narrative_story" } },
  { voice_id: "mock-ricardo", name: "Ricardo", category: "professional", labels: { gender: "male", language: "pt", descriptive: "deep", use_case: "advertisement" } },
  { voice_id: "mock-bia", name: "Bia", category: "professional", labels: { gender: "female", language: "pt", descriptive: "upbeat", age: "young" } },
  { voice_id: "mock-otavio", name: "Otávio", category: "professional", labels: { gender: "male", language: "pt", descriptive: "mature", use_case: "narrative_story" } },
  { voice_id: "mock-lucia", name: "Lúcia", category: "professional", labels: { gender: "female", language: "pt", descriptive: "calm", use_case: "meditation" } },
  { voice_id: "mock-caio", name: "Caio", category: "professional", labels: { gender: "male", language: "pt", descriptive: "energetic", use_case: "social_media" } },
  { voice_id: "mock-emma", name: "Emma", category: "premade", labels: { gender: "female", language: "en", descriptive: "clear", use_case: "informative_educational" } },
  { voice_id: "mock-diego", name: "Diego", category: "premade", labels: { gender: "male", language: "es", descriptive: "warm", use_case: "advertisement" } },
  {
    voice_id: "mock-lib-marina", name: "Marina - Narradora brasileira", category: "professional",
    gender: "female", language: "pt", accent: "brazilian", descriptive: "smooth", use_case: "narrative_story",
    biblioteca: { dono: "mock-dono-1", usaDireto: true },
  },
  {
    voice_id: "mock-lib-joao", name: "João - Comercial", category: "professional",
    gender: "male", language: "pt", accent: "brazilian", descriptive: "confident", use_case: "advertisement",
    biblioteca: { dono: "mock-dono-2", usaDireto: false },
  },
];

const VINTE_DIAS = 20 * 24 * 3600;
const naConta = new Set(VOZES.filter((v) => !v.biblioteca).map((v) => v.voice_id));
for (const id of (process.env.MOCK_VOZES_REMOVIDAS ?? "").split(",").map((s) => s.trim())) naConta.delete(id);

function publica(v: VozMock): VozElevenLabs {
  const i = VOZES.indexOf(v);
  const { biblioteca, ...resto } = v;
  return {
    ...resto,
    preview_url: `/api/mock/preview/${i}`,
    public_owner_id: biblioteca?.dono ?? null,
    sharing: biblioteca
      ? {
          status: "enabled",
          public_owner_id: biblioteca.dono,
          disable_at_unix: biblioteca.usaDireto ? null : Math.floor(Date.now() / 1000) + VINTE_DIAS,
        }
      : null,
  };
}

function json(corpo: unknown, status = 200): Response {
  return Response.json(corpo, { status });
}

function naoEncontrada(): Response {
  return json({ detail: { status: "voice_not_found", message: "A voice with the voice_id was not found." } }, 404);
}

/** Responde como a API do ElevenLabs responderia. */
export async function mockApi(caminho: string, init?: RequestInit): Promise<Response> {
  const url = new URL(caminho, "https://mock.local");
  const rota = url.pathname;
  const metodo = (init?.method ?? "GET").toUpperCase();
  const porId = (id: string) => VOZES.find((v) => v.voice_id === decodeURIComponent(id));

  if (metodo === "GET" && rota === "/v2/voices") {
    return json({ voices: VOZES.filter((v) => naConta.has(v.voice_id)).map(publica), has_more: false });
  }

  if (metodo === "GET" && rota === "/v1/user/subscription") {
    return json({
      tier: "creator",
      character_count: 53_049,
      character_limit: 121_000,
      next_character_count_reset_unix: Date.UTC(2026, 11, 30, 15) / 1000,
      voice_slots_used: naConta.size,
      voice_limit: 30,
    });
  }

  if (metodo === "GET" && rota === "/v1/shared-voices") {
    const termo = (url.searchParams.get("search") ?? "").toLowerCase();
    const achadas = VOZES.filter((v) => v.biblioteca && (v.voice_id.toLowerCase().includes(termo) || v.name.toLowerCase().includes(termo)));
    return json({ voices: achadas.map(publica), has_more: false });
  }

  let m = rota.match(/^\/v1\/voices\/([^/]+)$/);
  if (metodo === "GET" && m) {
    // Na conta: responde. Da biblioteca: o teste finge que o ElevenLabs só mostra vozes da conta.
    const v = porId(m[1]);
    return v && naConta.has(v.voice_id) ? json(publica(v)) : naoEncontrada();
  }

  m = rota.match(/^\/v1\/voices\/add\/([^/]+)\/([^/]+)$/);
  if (metodo === "POST" && m) {
    const v = porId(m[2]);
    if (!v?.biblioteca || v.biblioteca.dono !== decodeURIComponent(m[1])) return naoEncontrada();
    if (naConta.size >= 30) return json({ detail: { status: "voice_limit_reached", message: "Voice limit reached." } }, 400);
    naConta.add(v.voice_id);
    return json({ voice_id: v.voice_id });
  }

  m = rota.match(/^\/v1\/text-to-speech\/([^/]+)$/);
  if (metodo === "POST" && m) {
    const v = porId(m[1]);
    const pode = v && (naConta.has(v.voice_id) || v.biblioteca?.usaDireto);
    if (!pode) return naoEncontrada();
    const corpo = JSON.parse(String(init?.body ?? "{}")) as { text?: string };
    const texto = corpo.text ?? "";
    // "Fala" de teste: um tom com duração proporcional ao texto (~15 caracteres por segundo).
    await new Promise((r) => setTimeout(r, 900));
    const audio = await gerarTom(Math.min(60, Math.max(2, texto.length / 15)));
    return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg", "character-cost": String(texto.length) } });
  }

  return json({ detail: { status: "not_found", message: `Rota de teste desconhecida: ${metodo} ${rota}` } }, 404);
}

/** Prévia de teste para /api/mock/preview/[n]: um tom diferente por voz. */
export function mockPreview(n: number): Promise<Buffer> {
  return gerarTom(4, 180 + n * 40);
}
