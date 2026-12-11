// Editar (PATCH) ou remover (DELETE) um locutor do catálogo. Só administradores.

import { after } from "next/server";
import { garantirPasta } from "@/lib/drive";
import { exigirAdmin } from "@/lib/sessao";
import { atualizarRegistro, paraLocutor, removerRegistro, type Registro } from "@/lib/catalogo";
import { limparDados } from "@/lib/vozes";
import { respostaDeErro } from "@/lib/erros";
import type { DadosLocutor } from "@/lib/tipos";

type Pedido = { dados?: Partial<DadosLocutor>; oculto?: boolean };

export async function PATCH(request: Request, ctx: RouteContext<"/api/locutores/[id]">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  const pedido = (await request.json().catch(() => ({}))) as Pedido;

  const campos: Partial<Registro> = {};
  if (pedido.dados) {
    const dados = limparDados(pedido.dados);
    if (typeof dados === "string") return Response.json({ erro: dados }, { status: 400 });
    Object.assign(campos, dados);
  }
  if (typeof pedido.oculto === "boolean") campos.oculto = pedido.oculto;

  try {
    const r = await atualizarRegistro(id, campos);
    if (!r) return Response.json({ erro: "Locutor não encontrado no catálogo." }, { status: 404 });
    // Se o nome mudou, a pasta no Google Drive é renomeada junto.
    if (campos.nome) after(() => garantirPasta(r.id, r.nome));
    return Response.json({ locutor: paraLocutor(r) });
  } catch (e) {
    return respostaDeErro(e);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/locutores/[id]">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  try {
    await removerRegistro(id);
    return Response.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e);
  }
}
