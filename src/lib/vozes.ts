// Traduz as vozes do ElevenLabs para os cartões de locutor do app.

import type { Locutor } from "./tipos";

export type VozElevenLabs = {
  voice_id: string;
  name: string;
  category?: string;
  description?: string | null;
  preview_url?: string | null;
  labels?: Record<string, string | undefined> | null;
  verified_languages?: {
    language?: string;
    locale?: string | null;
    accent?: string | null;
    preview_url?: string | null;
  }[] | null;
};

const IDIOMAS: Record<string, string> = {
  pt: "Português (BR)",
  en: "Inglês",
  es: "Espanhol",
  fr: "Francês",
  it: "Italiano",
  de: "Alemão",
  ja: "Japonês",
  zh: "Chinês",
  ko: "Coreano",
  nl: "Holandês",
  pl: "Polonês",
  ru: "Russo",
  ar: "Árabe",
  hi: "Hindi",
  tr: "Turco",
};

const TONS: Record<string, string> = {
  calm: "Calma", warm: "Calorosa", deep: "Grave", confident: "Confiante", casual: "Casual",
  professional: "Profissional", crisp: "Nítida", soft: "Suave", upbeat: "Animada",
  energetic: "Energética", mature: "Madura", raspy: "Rouca", smooth: "Suave",
  authoritative: "Autoritária", friendly: "Amigável", husky: "Rouca", gentle: "Gentil",
  serious: "Séria", classy: "Elegante", sassy: "Atrevida", childish: "Infantil",
  formal: "Formal", relaxed: "Relaxada", bright: "Brilhante", intense: "Intensa",
  pleasant: "Agradável", expressive: "Expressiva", cheerful: "Alegre", neutral: "Neutra",
  clear: "Clara", articulate: "Articulada", young: "Jovem", middle_aged: "Meia-idade",
  old: "Madura", narrative_story: "Narração", conversational: "Conversa",
  characters_animation: "Personagens", social_media: "Redes sociais",
  entertainment_tv: "Entretenimento", advertisement: "Publicidade",
  informative_educational: "Educativo", news: "Notícias", meditation: "Meditação",
  audiobook: "Audiolivro", narration: "Narração",
};

function capitalizar(s: string): string {
  const t = s.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function nomeDoIdioma(codigo: string, locale?: string | null, sotaque?: string | null): string {
  const c = codigo.toLowerCase().slice(0, 2);
  if (c === "pt") {
    const portugal = (locale ?? "").toLowerCase() === "pt-pt" || /portug|european/i.test(sotaque ?? "");
    return portugal ? "Português (PT)" : "Português (BR)";
  }
  return IDIOMAS[c] ?? codigo.toUpperCase();
}

function sexoDe(labels: VozElevenLabs["labels"]): string {
  const g = (labels?.gender ?? "").toLowerCase();
  if (g === "male") return "Masculino";
  if (g === "female") return "Feminino";
  if (g) return "Neutro";
  return "Não informado";
}

export function paraLocutor(v: VozElevenLabs): Locutor {
  const labels = v.labels ?? {};
  const verificados = (v.verified_languages ?? []).filter((l) => l.language);

  const idiomas: string[] = [];
  const adicionar = (nome: string) => {
    if (!idiomas.includes(nome)) idiomas.push(nome);
  };
  if (labels.language) adicionar(nomeDoIdioma(labels.language, labels.locale, labels.accent));
  for (const l of verificados) adicionar(nomeDoIdioma(l.language!, l.locale, l.accent));
  if (idiomas.length === 0) adicionar(/brazil/i.test(labels.accent ?? "") ? "Português (BR)" : "Não informado");

  // Para a equipe, o demo em português vale mais que o demo padrão (geralmente em inglês).
  const previewPt = verificados.find((l) => l.language?.toLowerCase().startsWith("pt") && l.preview_url)?.preview_url;

  const tons: string[] = [];
  for (const chave of ["descriptive", "description", "use_case", "age"]) {
    const valor = labels[chave];
    if (!valor) continue;
    const nome = TONS[valor.toLowerCase()] ?? capitalizar(valor);
    if (!tons.includes(nome)) tons.push(nome);
  }

  return {
    id: v.voice_id,
    nome: v.name.split(/\s+[-–—]\s+/)[0].trim(),
    sexo: sexoDe(labels),
    idioma: idiomas[0],
    idiomas,
    tons: tons.slice(0, 3),
    previewUrl: previewPt ?? v.preview_url ?? null,
    categoria: v.category ?? "",
  };
}
