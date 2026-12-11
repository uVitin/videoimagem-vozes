// Traduz as vozes do ElevenLabs para os dados de locutor do app.
// Também guarda as listas de idiomas e sexos usadas nos formulários (vale no navegador e no servidor).

import type { DadosLocutor } from "./tipos";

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
  sharing?: {
    status?: string | null;
    public_owner_id?: string | null;
    disable_at_unix?: number | null;
  } | null;
  /** Só nas vozes da biblioteca pública (/v1/shared-voices). */
  public_owner_id?: string | null;
  gender?: string | null;
  language?: string | null;
  locale?: string | null;
  accent?: string | null;
  descriptive?: string | null;
  use_case?: string | null;
  age?: string | null;
};

export const SEXOS = ["Feminino", "Masculino", "Neutro", "Não informado"];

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
  uk: "Ucraniano",
  ms: "Malaio",
  ro: "Romeno",
  hr: "Croata",
  vi: "Vietnamita",
  no: "Norueguês",
  nb: "Norueguês",
  da: "Dinamarquês",
  sv: "Sueco",
  fi: "Finlandês",
  cs: "Tcheco",
  sk: "Eslovaco",
  el: "Grego",
  hu: "Húngaro",
  bg: "Búlgaro",
  id: "Indonésio",
  ta: "Tâmil",
  fil: "Filipino",
  tl: "Filipino",
  he: "Hebraico",
  th: "Tailandês",
  ca: "Catalão",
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

/** Idiomas oferecidos no formulário de locutor, na ordem em que aparecem. */
export const NOMES_IDIOMAS = [
  "Português (BR)",
  "Português (PT)",
  ...Object.entries(IDIOMAS)
    .filter(([c]) => c !== "pt")
    .map(([, nome]) => nome),
];

function capitalizar(s: string): string {
  const t = s.replace(/_/g, " ").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function nomeDoIdioma(codigo: string, locale?: string | null, sotaque?: string | null): string {
  const minusculo = codigo.toLowerCase();
  const c = IDIOMAS[minusculo.slice(0, 3)] ? minusculo.slice(0, 3) : minusculo.slice(0, 2);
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

/** Nome, sexo, idiomas, tons e prévia de uma voz do ElevenLabs (da conta ou da biblioteca). */
export function dadosDaVoz(v: VozElevenLabs): { dados: DadosLocutor; previewUrl: string | null } {
  // A biblioteca pública manda os rótulos soltos; a conta manda dentro de "labels".
  const labels: Record<string, string | undefined> = { ...(v.labels ?? {}) };
  for (const chave of ["gender", "language", "locale", "accent", "descriptive", "use_case", "age"] as const) {
    const valor = v[chave];
    if (!labels[chave] && typeof valor === "string" && valor) labels[chave] = valor;
  }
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
    dados: {
      nome: v.name.split(/\s+[-–—]\s+/)[0].trim(),
      sexo: sexoDe(labels),
      idiomas,
      tons: tons.slice(0, 3),
    },
    previewUrl: previewPt ?? v.preview_url ?? null,
  };
}

/** Confere e limpa os dados que vêm do formulário. Devolve uma mensagem de erro ou os dados prontos. */
export function limparDados(d: Partial<DadosLocutor> | undefined): DadosLocutor | string {
  const nome = String(d?.nome ?? "").trim().slice(0, 60);
  if (!nome) return "Dê um nome ao locutor.";
  const sexo = SEXOS.includes(String(d?.sexo)) ? String(d?.sexo) : "Não informado";
  const idiomas = [...new Set((Array.isArray(d?.idiomas) ? d.idiomas : []).map((i) => String(i).trim().slice(0, 40)).filter(Boolean))].slice(0, 12);
  if (idiomas.length === 0) return "Escolha pelo menos um idioma.";
  const tons = [...new Set((Array.isArray(d?.tons) ? d.tons : []).map((t) => String(t).trim().slice(0, 30)).filter(Boolean))].slice(0, 3);
  return { nome, sexo, idiomas, tons };
}

/**
 * Aceita o ID puro ou um texto colado que contenha o ID (por exemplo, um link do ElevenLabs).
 * Os voice IDs do ElevenLabs têm 20 letras e números.
 */
export function extrairVozId(entrada: string): string | null {
  const t = entrada.trim();
  if (/^[A-Za-z0-9_-]{6,64}$/.test(t)) return t;
  const parametro = t.match(/voice_?id=([A-Za-z0-9_-]{6,64})/i);
  if (parametro) return parametro[1];
  const achado = t.match(/(?:^|[^A-Za-z0-9])([A-Za-z0-9]{20})(?![A-Za-z0-9])/);
  return achado ? achado[1] : null;
}
