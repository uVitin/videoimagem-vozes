// Salva uma voz da biblioteca pública em "My Voices" da conta (ocupa uma vaga do plano).

import { exigirAdmin } from "@/lib/sessao";
import { atualizarRegistro, obterRegistro, paraLocutor } from "@/lib/catalogo";
import { salvarNaConta } from "@/lib/elevenlabs";
import { respostaDeErro } from "@/lib/erros";

export async function POST(_request: Request, ctx: RouteContext<"/api/locutores/[id]/conta">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  try {
    const r = await obterRegistro(id);
    if (!r) return Response.json({ erro: "Locutor não encontrado no catálogo." }, { status: 404 });
    if (r.situacao === "conta") return Response.json({ locutor: paraLocutor(r) });
    if (!r.dono) return Response.json({ erro: "O ElevenLabs não informou o dono dessa voz. Salve-a na conta pelo site do ElevenLabs." }, { status: 400 });

    const idGeracao = await salvarNaConta(r.dono, r.idGeracao, r.nome);
    const atualizado = await atualizarRegistro(id, {
      situacao: "conta",
      idGeracao,
      indisponivel: false,
      verificadoEm: new Date().toISOString(),
    });
    return Response.json({ locutor: paraLocutor(atualizado ?? r) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
