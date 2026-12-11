// Cliente Supabase ligado à sessão do usuário (cookies). Um por requisição.

import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config";

export async function supabaseDaSessao(): Promise<SupabaseClient> {
  const loja = await cookies();
  return createServerClient(config.supabaseUrl, config.supabasePublishableKey, {
    cookies: {
      getAll() {
        return loja.getAll();
      },
      setAll(lista) {
        try {
          for (const { name, value, options } of lista) loja.set(name, value, options);
        } catch {
          // Em páginas (Server Components) não dá para gravar cookies; o proxy.ts renova a sessão.
        }
      },
    },
  });
}

let admin: SupabaseClient | null = null;

/** Cliente com a chave secreta: só o servidor usa, para banco e arquivos. */
export function supabaseAdmin(): SupabaseClient {
  if (!admin) {
    admin = createClient(config.supabaseUrl, config.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}
