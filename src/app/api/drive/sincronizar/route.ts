// Sobe para o Google Drive as locuções que ainda não estão lá (administradores).
// Cada chamada envia um lote; chame de novo enquanto "restantes" for maior que zero.

import { exigirAdmin } from "@/lib/sessao";
import { driveConfigurado } from "@/lib/config";
import { enviarPendentes } from "@/lib/drive";
import { supabaseAdmin } from "@/lib/supabase/server";
import { respostaDeErro } from "@/lib/erros";

export const maxDuration = 60;

export async function POST() {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  if (!driveConfigurado) return Response.json({ erro: "O Google Drive não está configurado." }, { status: 503 });
  try {
    const r = await enviarPendentes(4);
    const { count } = await supabaseAdmin()
      .from("locucoes")
      .select("id", { count: "exact", head: true })
      .is("drive_arquivos", null);
    return Response.json({ ...r, restantes: count ?? 0 });
  } catch (e) {
    return respostaDeErro(e);
  }
}
