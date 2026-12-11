// Gera uma locução: ElevenLabs → tratamento de volume do app → histórico.

import { after } from "next/server";
import { sincronizarEmSegundoPlano } from "@/lib/drive";
import { exigirUsuario } from "@/lib/sessao";
import { gerarFala, vozNaoEncontrada } from "@/lib/elevenlabs";
import { atualizarRegistro, obterRegistro } from "@/lib/catalogo";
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
    const voz = await obterRegistro(pedido.vozId);
    if (!voz) return Response.json({ erro: "Esse locutor não está mais no catálogo do app." }, { status: 404 });
    if (voz.indisponivel) {
      return Response.json({ erro: "Essa voz está indisponível no ElevenLabs. O histórico continua aqui, mas não dá para gerar." }, { status: 409 });
    }

    let gerada: Awaited<ReturnType<typeof gerarFala>>;
    try {
      gerada = await gerarFala({ vozId: voz.idGeracao, texto: final, modelo, ajustes });
    } catch (e) {
      if (!vozNaoEncontrada(e)) throw e;
      await atualizarRegistro(voz.id, { indisponivel: true, verificadoEm: new Date().toISOString() }).catch(() => null);
      const erro =
        voz.situacao === "biblioteca"
          ? "O ElevenLabs não deixou usar essa voz da biblioteca direto pelo ID. Um administrador pode salvá-la na conta em \"Editar locutor\"."
          : "O ElevenLabs não encontrou mais essa voz: ela pode ter sido apagada da conta. O histórico continua guardado.";
      return Response.json({ erro, indisponivel: true }, { status: 409 });
    }
    const { audio, creditos } = gerada;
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
    // A cópia no Google Drive sobe depois da resposta, sem fazer a pessoa esperar.
    after(sincronizarEmSegundoPlano);
    return Response.json({ locucao });
  } catch (e) {
    return respostaDeErro(e);
  }
}
