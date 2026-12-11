// Demo próprio do locutor.
// GET: toca o demo (todos). POST: troca o demo (administradores), vindo de um arquivo
// ou de uma locução do histórico. DELETE: volta para a prévia do ElevenLabs.

import { exigirAdmin, exigirUsuario } from "@/lib/sessao";
import { guardarDemo, lerDemo, obterRegistro, paraLocutor, pegarEnvio, removerDemo } from "@/lib/catalogo";
import { lerAudio } from "@/lib/historico";
import { paraDemoMp3 } from "@/lib/audio";
import { respostaDeErro } from "@/lib/erros";

export const maxDuration = 60;

const LIMITE_BYTES = 50 * 1024 * 1024;

export async function GET(_request: Request, ctx: RouteContext<"/api/locutores/[id]/demo">) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  try {
    const mp3 = await lerDemo(id);
    if (!mp3) return Response.json({ erro: "Esse locutor não tem demo próprio." }, { status: 404 });
    return new Response(new Uint8Array(mp3), {
      headers: { "Content-Type": "audio/mpeg", "Content-Length": String(mp3.length), "Cache-Control": "private, max-age=86400" },
    });
  } catch (e) {
    return respostaDeErro(e);
  }
}

export async function POST(request: Request, ctx: RouteContext<"/api/locutores/[id]/demo">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;

  try {
    if (!(await obterRegistro(id))) return Response.json({ erro: "Locutor não encontrado no catálogo." }, { status: 404 });

    let mp3: Buffer;
    if ((request.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
      // Envio direto (teste local, sem Supabase).
      const arquivo = (await request.formData()).get("arquivo");
      if (!(arquivo instanceof File)) return Response.json({ erro: "Escolha um arquivo de áudio." }, { status: 400 });
      if (arquivo.size > LIMITE_BYTES) return Response.json({ erro: "O arquivo passa de 50 MB." }, { status: 400 });
      mp3 = await paraDemoMp3(Buffer.from(await arquivo.arrayBuffer()));
    } else {
      const pedido = (await request.json().catch(() => ({}))) as { locucaoId?: string; caminho?: string };
      if (pedido.locucaoId) {
        const achado = await lerAudio(pedido.locucaoId);
        if (!achado || achado.locucao.vozId !== id) return Response.json({ erro: "Locução não encontrada para esse locutor." }, { status: 404 });
        mp3 = achado.mp3;
      } else if (pedido.caminho) {
        const original = await pegarEnvio(id, pedido.caminho);
        if (original.length > LIMITE_BYTES) return Response.json({ erro: "O arquivo passa de 50 MB." }, { status: 400 });
        mp3 = await paraDemoMp3(original);
      } else {
        return Response.json({ erro: "Pedido inválido." }, { status: 400 });
      }
    }

    return Response.json({ locutor: paraLocutor(await guardarDemo(id, mp3)) });
  } catch (e) {
    return respostaDeErro(e);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/locutores/[id]/demo">) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  try {
    const r = await removerDemo(id);
    if (!r) return Response.json({ erro: "Locutor não encontrado no catálogo." }, { status: 404 });
    return Response.json({ locutor: paraLocutor(r) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
