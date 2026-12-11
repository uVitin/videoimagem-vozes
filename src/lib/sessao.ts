// Quem está usando o app. Só entra quem tem e-mail do domínio da Videoimagem.

import "server-only";
import { connection } from "next/server";
import { config, emailPermitido, supabaseConfigurado } from "./config";
import { supabaseDaSessao } from "./supabase/server";
import type { Usuario } from "./tipos";

export async function usuarioAtual(): Promise<Usuario | null> {
  // Sempre na hora do pedido, nunca no build: o login muda de pessoa para pessoa.
  await connection();
  if (config.devSemLogin) return { email: `teste@${config.dominioPermitido}`, nome: "Teste local" };
  if (!supabaseConfigurado) return null;

  const supabase = await supabaseDaSessao();
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u || !emailPermitido(u.email)) return null;
  const meta = (u.user_metadata ?? {}) as Record<string, string | undefined>;
  return { email: u.email!, nome: meta.full_name ?? meta.name ?? u.email!.split("@")[0] };
}

/** Para as rotas de API: devolve o usuário ou uma resposta 401 pronta. */
export async function exigirUsuario(): Promise<Usuario | Response> {
  const u = await usuarioAtual();
  return u ?? Response.json({ erro: "Faça login com seu e-mail da Videoimagem." }, { status: 401 });
}
