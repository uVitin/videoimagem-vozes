// Autoriza o navegador a enviar um demo grande direto para o Supabase.
// Devolve { envio: null } no teste local: aí o arquivo vai direto para o app.

import { exigirAdmin } from "@/lib/sessao";
import { autorizarEnvio, obterRegistro } from "@/lib/catalogo";
import { respostaDeErro } from "@/lib/erros";

export async function POST(request: Request, ctx: RouteContext<"/api/locutores/[id]/demo/envio">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  const pedido = (await request.json().catch(() => ({}))) as { nomeArquivo?: string };
  const ext = String(pedido.nomeArquivo ?? "").split(".").pop() ?? "";
  try {
    if (!(await obterRegistro(id))) return Response.json({ erro: "Locutor não encontrado no catálogo." }, { status: 404 });
    return Response.json({ envio: await autorizarEnvio(id, ext) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
