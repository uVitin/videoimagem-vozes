// Busca uma voz no ElevenLabs pelo voice ID, para conferir antes de entrar no catálogo.

import { exigirAdmin } from "@/lib/sessao";
import { obterRegistro } from "@/lib/catalogo";
import { buscarCreditos, consultarVoz } from "@/lib/elevenlabs";
import { dadosDaVoz, extrairVozId } from "@/lib/vozes";
import { respostaDeErro } from "@/lib/erros";
import type { VozEncontrada } from "@/lib/tipos";

export async function POST(request: Request) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;

  const pedido = (await request.json().catch(() => ({}))) as { vozId?: string };
  const id = extrairVozId(String(pedido.vozId ?? ""));
  if (!id) return Response.json({ erro: "Isso não parece um voice ID. No ElevenLabs, abra a voz e use \"Copy voice ID\"." }, { status: 400 });

  try {
    const [achada, existente] = await Promise.all([consultarVoz(id), obterRegistro(id)]);
    if (!achada) return Response.json({ erro: "O ElevenLabs não encontrou nenhuma voz com esse ID. Confira se copiou o ID inteiro." }, { status: 404 });
    const { dados, previewUrl } = dadosDaVoz(achada.voz);
    const vagas = achada.situacao === "biblioteca" ? await buscarCreditos().then((c) => c.vagas).catch(() => null) : null;
    const resposta: VozEncontrada = {
      id,
      sugestao: dados,
      previewUrl,
      situacao: achada.situacao,
      podeSalvarNaConta: achada.situacao === "biblioteca" && Boolean(achada.dono),
      saiEm: achada.saiEm,
      jaNoCatalogo: Boolean(existente),
      vagas,
    };
    return Response.json(resposta);
  } catch (e) {
    return respostaDeErro(e);
  }
}
