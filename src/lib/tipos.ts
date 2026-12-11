// Tipos que trafegam entre o servidor e a tela.

import type { Ajustes, ModeloId, ModoId } from "./modos";

export type Locutor = {
  id: string;
  nome: string;
  sexo: string;
  /** Idioma principal, já em português (ex.: "Português (BR)"). */
  idioma: string;
  /** Todos os idiomas em que a voz funciona, para o filtro. */
  idiomas: string[];
  tons: string[];
  previewUrl: string | null;
  categoria: string;
};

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
};

export type Usuario = {
  email: string;
  nome: string;
};
