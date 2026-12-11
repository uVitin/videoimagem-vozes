// Tipos que trafegam entre o servidor e a tela.

import type { Ajustes, ModeloId, ModoId } from "./modos";

/** Dados descritivos de um locutor (o que aparece no cartão e pode ser editado). */
export type DadosLocutor = {
  nome: string;
  sexo: string;
  /** O primeiro é o idioma principal, já em português (ex.: "Português (BR)"). */
  idiomas: string[];
  tons: string[];
};

/**
 * Onde a voz está no ElevenLabs:
 * - "conta": salva em "My Voices" da conta;
 * - "biblioteca": voz pública da biblioteca, usada pelo ID sem estar salva na conta.
 */
export type Situacao = "conta" | "biblioteca";

/** Locutor do catálogo do app. O catálogo é do app: mudar a lista no site do ElevenLabs não mexe nele. */
export type Locutor = DadosLocutor & {
  /** Voice ID do ElevenLabs (chave do catálogo e do histórico). */
  id: string;
  /** Idioma principal (igual a idiomas[0]). */
  idioma: string;
  /** Endereço do demo que toca no cartão: o próprio do app ou a prévia do ElevenLabs. */
  previewUrl: string | null;
  demoProprio: boolean;
  situacao: Situacao;
  /** O ElevenLabs não encontra mais a voz: não dá para gerar, mas o histórico continua. */
  indisponivel: boolean;
  /** Data em que uma voz da biblioteca deixa de funcionar, quando o ElevenLabs avisa. */
  saiEm: string | null;
  oculto: boolean;
  /** Dá para salvar a voz da biblioteca na conta pelo app (o ElevenLabs informou o dono). */
  podeSalvarNaConta: boolean;
};

/** Resultado da busca por voice ID, antes de entrar no catálogo. */
export type VozEncontrada = {
  id: string;
  sugestao: DadosLocutor;
  previewUrl: string | null;
  situacao: Situacao;
  podeSalvarNaConta: boolean;
  saiEm: string | null;
  jaNoCatalogo: boolean;
  vagas: Vagas | null;
};

export type Vagas = { usadas: number; limite: number };

export type Locucao = {
  id: string;
  criadaEm: string;
  usuarioEmail: string;
  usuarioNome: string;
  vozId: string;
  vozNome: string;
  texto: string;
  modo: ModoId;
  modelo: ModeloId;
  ajustes: Ajustes;
  caracteres: number;
  creditos: number | null;
  duracaoSeg: number | null;
};

export type Creditos = {
  plano: string;
  usados: number;
  limite: number;
  restantes: number;
  renovaEm: string | null;
  vagas: Vagas | null;
};

export type Usuario = {
  email: string;
  nome: string;
  /** Pode adicionar, editar e remover locutores. */
  admin: boolean;
};
