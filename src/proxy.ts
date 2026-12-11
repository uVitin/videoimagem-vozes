// Roda antes de cada página: renova a sessão do Supabase e manda para /login
// quem não entrou com um e-mail @videoimagem.com.

import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { config as cfg, emailPermitido, supabaseConfigurado } from "@/lib/config";

const LIVRES = ["/login", "/auth"];

export async function proxy(request: NextRequest) {
  if (cfg.devSemLogin || !supabaseConfigurado) return NextResponse.next();

  let resposta = NextResponse.next({ request });
  const supabase = createServerClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(lista, headers) {
        for (const { name, value } of lista) request.cookies.set(name, value);
        resposta = NextResponse.next({ request });
        for (const { name, value, options } of lista) resposta.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) resposta.headers.set(k, v);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const caminho = request.nextUrl.pathname;
  const livre = LIVRES.some((p) => caminho === p || caminho.startsWith(p + "/"));
  const api = caminho.startsWith("/api/");

  if (!livre && !api && !emailPermitido(data.user?.email)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = data.user ? "?erro=dominio" : "";
    const redir = NextResponse.redirect(url);
    for (const c of resposta.cookies.getAll()) redir.cookies.set(c);
    return redir;
  }
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
