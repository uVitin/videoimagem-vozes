// Volta do Google: troca o código pela sessão e confere o domínio do e-mail.

import { NextResponse, type NextRequest } from "next/server";
import { emailPermitido } from "@/lib/config";
import { supabaseDaSessao } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const codigo = url.searchParams.get("code");
  const destino = (erro?: string) => NextResponse.redirect(new URL(erro ? `/login?erro=${erro}` : "/", url.origin));

  if (!codigo) return destino("login");

  const supabase = await supabaseDaSessao();
  const { data, error } = await supabase.auth.exchangeCodeForSession(codigo);
  if (error) return destino("login");

  if (!emailPermitido(data.user?.email)) {
    await supabase.auth.signOut();
    return destino("dominio");
  }
  return destino();
}
