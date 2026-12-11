"use client";

import { useState } from "react";
import { supabaseNoNavegador } from "@/lib/supabase/browser";
import { IconeGoogle } from "./Icones";

export default function BotaoGoogle({ dominio }: { dominio: string }) {
  const [indo, setIndo] = useState(false);

  const entrar = async () => {
    setIndo(true);
    const { error } = await supabaseNoNavegador().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        // "hd" faz o Google mostrar só contas do domínio. A conferência de verdade é no servidor.
        queryParams: { hd: dominio, prompt: "select_account" },
      },
    });
    if (error) setIndo(false);
  };

  return (
    <button type="button" className="google" onClick={entrar} disabled={indo}>
      <IconeGoogle />
      {indo ? "Abrindo o Google…" : "Entrar com Google"}
    </button>
  );
}
