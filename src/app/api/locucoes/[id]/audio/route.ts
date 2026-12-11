// Ouve ou baixa uma locução. MP3 é o arquivo guardado; WAV é convertido na hora.

import { exigirUsuario } from "@/lib/sessao";
import { lerAudio } from "@/lib/historico";
import { paraWav } from "@/lib/audio";
import { respostaDeErro } from "@/lib/erros";
import type { Locucao } from "@/lib/tipos";

export const maxDuration = 60;

function nomeDoArquivo(l: Locucao, ext: string): string {
  const d = new Date(l.criadaEm);
  const p = (n: number) => String(n).padStart(2, "0");
  const data = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  const voz = l.vozNome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-");
  const inicio = l.texto
    .replace(/\[[^\]]*\]|<[^>]*>/g, " ")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").slice(0, 5).join("-");
  return `${voz}_${data}${inicio ? "_" + inicio : ""}.${ext}`;
}

export async function GET(request: Request, ctx: RouteContext<"/api/locucoes/[id]/audio">) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  const { id } = await ctx.params;
  const qs = new URL(request.url).searchParams;
  const formato = qs.get("formato") === "wav" ? "wav" : "mp3";
  const baixar = qs.get("baixar") === "1";

  try {
    const achado = await lerAudio(id);
    if (!achado) return Response.json({ erro: "Locução não encontrada." }, { status: 404 });
    const corpo = formato === "wav" ? await paraWav(achado.mp3) : achado.mp3;
    const headers = new Headers({
      "Content-Type": formato === "wav" ? "audio/wav" : "audio/mpeg",
      "Content-Length": String(corpo.length),
      "Cache-Control": "private, max-age=3600",
    });
    if (baixar) {
      const nome = nomeDoArquivo(achado.locucao, formato);
      headers.set("Content-Disposition", `attachment; filename="${nome}"; filename*=UTF-8''${encodeURIComponent(nome)}`);
    }
    return new Response(new Uint8Array(corpo), { headers });
  } catch (e) {
    return respostaDeErro(e);
  }
}
