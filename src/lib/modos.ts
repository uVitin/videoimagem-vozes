// Modos automáticos, modelos e ajustes. Usado pela tela e pelo servidor,
// então não pode importar nada que só exista no servidor.

export type ModeloId =
  | "eleven_v4"
  | "eleven_v4_turbo"
  | "eleven_multilingual_v2"
  | "eleven_flash_v2_5";

export type Modelo = {
  id: ModeloId;
  nome: string;
  descricao: string;
  /** Créditos estimados por caractere. O custo real vem na resposta do ElevenLabs. */
  creditosPorCaractere: number;
  /** Aceita tags de emoção ([calm], [excited]…) e não aceita velocidade/estilo. */
  expressivo: boolean;
  maxCaracteres: number;
};

export const MODELOS: Modelo[] = [
  { id: "eleven_v4", nome: "Eleven v4", descricao: "Mais expressivo", creditosPorCaractere: 1, expressivo: true, maxCaracteres: 100_000 },
  { id: "eleven_v4_turbo", nome: "Eleven v4 Turbo", descricao: "Mais rápido", creditosPorCaractere: 0.5, expressivo: true, maxCaracteres: 40_000 },
  { id: "eleven_multilingual_v2", nome: "Multilingual v2", descricao: "Estável em textos longos", creditosPorCaractere: 1, expressivo: false, maxCaracteres: 10_000 },
  { id: "eleven_flash_v2_5", nome: "Flash v2.5", descricao: "Mais barato", creditosPorCaractere: 0.5, expressivo: false, maxCaracteres: 40_000 },
];

export const MODELO_PADRAO: ModeloId = "eleven_v4";

export function modeloPorId(id: string): Modelo {
  return MODELOS.find((m) => m.id === id) ?? MODELOS[0];
}

export type Loudness = "off" | "web" | "tv";

export const LOUDNESS: { id: Loudness; nome: string; lufs: number | null }[] = [
  { id: "off", nome: "Desligado", lufs: null },
  { id: "web", nome: "Web e redes · −14 LUFS", lufs: -14 },
  { id: "tv", nome: "TV · −23 LUFS", lufs: -23 },
];

/** Ajustes na escala da tela: porcentagens de 0 a 100, velocidade de 0,7 a 1,2, ganho em dB. */
export type Ajustes = {
  estabilidade: number;
  similaridade: number;
  estilo: number;
  velocidade: number;
  ganhoDb: number;
  loudness: Loudness;
  cortarSilencio: boolean;
};

export const AJUSTES_PADRAO: Ajustes = {
  estabilidade: 50,
  similaridade: 75,
  estilo: 0,
  velocidade: 1,
  ganhoDb: 0,
  loudness: "web",
  cortarSilencio: true,
};

export type ModoId = "auto" | "calmo" | "inst" | "animado" | "narr" | "custom";

export type Modo = {
  id: ModoId;
  nome: string;
  descricao: string;
  /** Tag de tom colocada no início do texto nos modelos expressivos. */
  tag: string;
  voz: Pick<Ajustes, "estabilidade" | "estilo" | "velocidade"> | null;
};

export const MODOS: Modo[] = [
  { id: "auto", nome: "Automático", descricao: "Ajustes equilibrados, bom ponto de partida.", tag: "", voz: { estabilidade: 50, estilo: 0, velocidade: 1 } },
  { id: "calmo", nome: "Calmo", descricao: "Mais estável, ritmo mais lento, tom acolhedor.", tag: "[calm]", voz: { estabilidade: 75, estilo: 0, velocidade: 0.9 } },
  { id: "inst", nome: "Institucional", descricao: "Estável e claro, tom profissional.", tag: "[professional]", voz: { estabilidade: 65, estilo: 0, velocidade: 1 } },
  { id: "animado", nome: "Animado", descricao: "Mais expressivo e mais rápido, tom empolgado.", tag: "[excited]", voz: { estabilidade: 30, estilo: 40, velocidade: 1.1 } },
  { id: "narr", nome: "Narrativo", descricao: "Ritmo um pouco mais lento, tom reflexivo.", tag: "[thoughtful]", voz: { estabilidade: 55, estilo: 10, velocidade: 0.95 } },
  { id: "custom", nome: "Personalizado", descricao: "Você controla tudo nos ajustes acima.", tag: "", voz: null },
];

export function modoPorId(id: string): Modo {
  return MODOS.find((m) => m.id === id) ?? MODOS[0];
}

/**
 * Ajustes finais de uma geração. Nos modos automáticos a voz vem do modo e o
 * volume continua sendo o que a pessoa escolheu; no Personalizado vale tudo o que veio.
 */
export function resolverAjustes(modoId: string, recebidos: Partial<Ajustes> | undefined): Ajustes {
  const base: Ajustes = { ...AJUSTES_PADRAO, ...limparAjustes(recebidos) };
  const modo = modoPorId(modoId);
  return modo.voz ? { ...base, ...modo.voz } : base;
}

/** Modelo usado: os modos automáticos sempre usam o padrão; o Personalizado usa o escolhido. */
export function resolverModelo(modoId: string, modeloEscolhido: string | undefined): Modelo {
  return modoPorId(modoId).voz ? modeloPorId(MODELO_PADRAO) : modeloPorId(modeloEscolhido ?? MODELO_PADRAO);
}

function limitar(n: unknown, min: number, max: number, padrao: number): number {
  const v = typeof n === "number" && Number.isFinite(n) ? n : padrao;
  return Math.min(max, Math.max(min, v));
}

export function limparAjustes(a: Partial<Ajustes> | undefined): Ajustes {
  const p = AJUSTES_PADRAO;
  return {
    estabilidade: limitar(a?.estabilidade, 0, 100, p.estabilidade),
    similaridade: limitar(a?.similaridade, 0, 100, p.similaridade),
    estilo: limitar(a?.estilo, 0, 100, p.estilo),
    velocidade: limitar(a?.velocidade, 0.7, 1.2, p.velocidade),
    ganhoDb: Math.round(limitar(a?.ganhoDb, -12, 12, p.ganhoDb)),
    loudness: a?.loudness === "off" || a?.loudness === "tv" || a?.loudness === "web" ? a.loudness : p.loudness,
    cortarSilencio: typeof a?.cortarSilencio === "boolean" ? a.cortarSilencio : p.cortarSilencio,
  };
}

const COMECA_COM_TAG = /^\s*\[[^\]]+\]/;

/** Texto que vai para o ElevenLabs: nos modelos expressivos, a tag do modo entra no início. */
export function textoFinal(texto: string, modo: Modo, modelo: Modelo): string {
  const limpo = texto.trim();
  if (modelo.expressivo && modo.tag && !COMECA_COM_TAG.test(limpo)) return `${modo.tag} ${limpo}`;
  return limpo;
}

export function formatarVelocidade(v: number): string {
  return v.toFixed(2).replace(".", ",") + "x";
}

/** Frase curta que explica o que o app faz por trás de cada modo. */
export function descreverModo(modo: Modo, modelo: Modelo, a: Ajustes): string {
  if (!modo.voz) return "";
  const partes = [`estabilidade ${a.estabilidade}%`];
  if (modelo.expressivo) {
    if (modo.tag) partes.push(`tom ${modo.tag} no início`);
  } else {
    partes.push(`velocidade ${formatarVelocidade(a.velocidade)}`, `estilo ${a.estilo}%`);
  }
  partes.push(modelo.nome);
  return "O app aplica: " + partes.join(" · ");
}

export function estimarCreditos(texto: string, modelo: Modelo): number {
  return Math.ceil(texto.length * modelo.creditosPorCaractere);
}

export const PAUSAS = [0.5, 1, 2, 3];

export function textoDaPausa(segundos: number, modelo: Modelo): string {
  if (modelo.expressivo) return segundos < 1 ? "…" : segundos < 2 ? "[short pause]" : "[long pause]";
  return `<break time="${segundos}s" />`;
}

export const TAGS_EMOCAO: { nome: string; tag: string }[] = [
  { nome: "Animado", tag: "[excited]" },
  { nome: "Sussurrando", tag: "[whispers]" },
  { nome: "Acolhedor", tag: "[reassuring]" },
  { nome: "Profissional", tag: "[professional]" },
  { nome: "Curioso", tag: "[curious]" },
  { nome: "Triste", tag: "[sad]" },
  { nome: "Risada", tag: "[laughs]" },
  { nome: "Suspiro", tag: "[sighs]" },
];
