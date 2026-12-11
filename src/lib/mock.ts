// Modo de teste local (ELEVENLABS_MOCK=1): vozes, créditos e áudio de mentira,
// para ver e testar o app sem gastar créditos. Nunca é usado em produção.

import "server-only";
import type { Creditos } from "./tipos";
import type { VozElevenLabs } from "./vozes";
import { gerarTom } from "./audio";

const VOZES: VozElevenLabs[] = [
  { voice_id: "mock-helena", name: "Helena", category: "professional", labels: { gender: "female", language: "pt", descriptive: "warm", use_case: "narrative_story" } },
  { voice_id: "mock-ricardo", name: "Ricardo", category: "professional", labels: { gender: "male", language: "pt", descriptive: "deep", use_case: "advertisement" } },
  { voice_id: "mock-bia", name: "Bia", category: "professional", labels: { gender: "female", language: "pt", descriptive: "upbeat", age: "young" } },
  { voice_id: "mock-otavio", name: "Otávio", category: "professional", labels: { gender: "male", language: "pt", descriptive: "mature", use_case: "narrative_story" } },
  { voice_id: "mock-lucia", name: "Lúcia", category: "professional", labels: { gender: "female", language: "pt", descriptive: "calm", use_case: "meditation" } },
  { voice_id: "mock-caio", name: "Caio", category: "professional", labels: { gender: "male", language: "pt", descriptive: "energetic", use_case: "social_media" } },
  { voice_id: "mock-emma", name: "Emma", category: "premade", labels: { gender: "female", language: "en", descriptive: "clear", use_case: "informative_educational" } },
  { voice_id: "mock-diego", name: "Diego", category: "premade", labels: { gender: "male", language: "es", descriptive: "warm", use_case: "advertisement" } },
];

export function mockVozes(): VozElevenLabs[] {
  return VOZES.map((v, i) => ({ ...v, preview_url: `/api/mock/preview/${i}` }));
}

export function mockCreditos(): Creditos {
  const usados = 53_049;
  const limite = 121_000;
  return { plano: "creator", usados, limite, restantes: limite - usados, renovaEm: "2026-12-30T15:00:00.000Z" };
}

/** "Fala" de teste: um tom com duração proporcional ao texto (~15 caracteres por segundo). */
export async function mockTts(texto: string): Promise<{ audio: Buffer; creditos: number }> {
  const segundos = Math.min(60, Math.max(2, texto.length / 15));
  await new Promise((r) => setTimeout(r, 900));
  return { audio: await gerarTom(segundos), creditos: texto.length };
}
