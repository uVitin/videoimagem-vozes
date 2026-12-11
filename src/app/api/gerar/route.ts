// Gera uma locução: ElevenLabs → tratamento de volume do app → histórico.

import { exigirUsuario } from "@/lib/sessao";
import { gerarFala, listarLocutores } from "@/lib/elevenlabs";
import { duracaoMp3, tratarAudio } from "@/lib/audio";
import { salvarLocucao } from "@/lib/historico";
import { respostaDeErro } from "@/lib/erros";
import { modoPorId, resolverAjustes, resolverModelo, textoFinal, type Ajustes } from "@/lib/modos";

export const maxDuration = 60;

type Pedido = {
  vozId?: string;
  texto?: string;
  modo?: string;
  modelo?: string;
  ajustes?: Partial<Ajustes>;
};

export async function POST(request: Request) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;

  let pedido: Pedido;
  try {
    pedido = (await request.json()) as Pedido;
  } catch {
    return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  }

  const texto = (pedido.texto ?? "").trim();
  if (!pedido.vozId) return Response.json({ erro: "Escolha uma voz." }, { status: 400 });
  if (!texto) return Response.json({ erro: "Cole o roteiro antes de gerar." }, { status: 400 });

  const modo = modoPorId(pedido.modo ?? "auto");
  const modelo = resolverModelo(modo.id, pedido.modelo);
  const ajustes = resolverAjustes(modo.id, pedido.ajustes);
  const final = textoFinal(texto, modo, modelo);

  if (final.length > modelo.maxCaracteres) {
    return Response.json(
      { erro: `O roteiro passa do limite do ${modelo.nome} (${modelo.maxCaracteres.toLocaleString("pt-BR")} caracteres).` },
      { status: 400 },
    );
  }

  try {
    const voz = (await listarLocutores()).find((v) => v.id === pedido.vozId);
    if (!voz) return Response.json({ erro: "Essa voz não está mais na conta do ElevenLabs." }, { status: 404 });

    const { audio, creditos } = await gerarFala({ vozId: voz.id, texto: final, modelo, ajustes });
    const tratado = await tratarAudio(audio, ajustes);

    const locucao = await salvarLocucao(
      {
        usuarioEmail: u.email,
        usuarioNome: u.nome,
        vozId: voz.id,
        vozNome: voz.nome,
        texto,
        modo: modo.id,
        modelo: modelo.id,
        ajustes,
        caracteres: final.length,
        creditos,
        duracaoSeg: duracaoMp3(tratado),
      },
      tratado,
    );
    return Response.json({ locucao });
  } catch (e) {
    return respostaDeErro(e);
  }
}
