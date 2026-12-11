// Catálogo de locutores: GET lista (todos veem), POST adiciona pelo voice ID (só administradores).

import { after } from "next/server";
import { garantirPasta } from "@/lib/drive";
import { exigirAdmin, exigirUsuario } from "@/lib/sessao";
import { inserirRegistro, listarRegistros, obterRegistro, paraLocutor, type Registro } from "@/lib/catalogo";
import { verificarCatalogo } from "@/lib/disponibilidade";
import { consultarVoz, salvarNaConta } from "@/lib/elevenlabs";
import { dadosDaVoz, extrairVozId, limparDados } from "@/lib/vozes";
import { contarPorVoz } from "@/lib/historico";
import { respostaDeErro } from "@/lib/erros";
import type { DadosLocutor } from "@/lib/tipos";

export async function GET(request: Request) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  try {
    const forcar = new URL(request.url).searchParams.get("atualizar") === "1";
    const [registros, contagens] = await Promise.all([listarRegistros(), contarPorVoz()]);
    const conferidos = await verificarCatalogo(registros, forcar);
    const locutores = conferidos.filter((r) => u.admin || !r.oculto).map(paraLocutor);
    return Response.json({ locutores, contagens });
  } catch (e) {
    return respostaDeErro(e);
  }
}

type Pedido = { vozId?: string; dados?: Partial<DadosLocutor>; salvarNaConta?: boolean };

export async function POST(request: Request) {
  const u = await exigirAdmin();
  if (u instanceof Response) return u;

  const pedido = (await request.json().catch(() => ({}))) as Pedido;
  const id = extrairVozId(String(pedido.vozId ?? ""));
  if (!id) return Response.json({ erro: "Cole o voice ID do ElevenLabs." }, { status: 400 });
  const dados = limparDados(pedido.dados);
  if (typeof dados === "string") return Response.json({ erro: dados }, { status: 400 });

  try {
    if (await obterRegistro(id)) return Response.json({ erro: "Esse locutor já está no catálogo." }, { status: 409 });
    const achada = await consultarVoz(id);
    if (!achada) return Response.json({ erro: "O ElevenLabs não encontrou nenhuma voz com esse ID. Confira se copiou o ID inteiro." }, { status: 404 });

    let situacao = achada.situacao;
    let idGeracao = id;
    if (pedido.salvarNaConta && situacao === "biblioteca") {
      if (!achada.dono) return Response.json({ erro: "O ElevenLabs não informou o dono dessa voz. Salve-a na conta pelo site do ElevenLabs." }, { status: 400 });
      idGeracao = await salvarNaConta(achada.dono, id, dados.nome);
      situacao = "conta";
    }

    const agora = new Date().toISOString();
    const novo: Registro = {
      ...dados,
      id,
      criadoEm: agora,
      criadoPor: u.email,
      previewElevenLabs: dadosDaVoz(achada.voz).previewUrl,
      demoArquivo: null,
      situacao,
      idGeracao,
      dono: achada.dono,
      indisponivel: false,
      saiEm: achada.saiEm,
      oculto: false,
      verificadoEm: agora,
    };
    const salvo = await inserirRegistro(novo);
    // Pasta do locutor no Google Drive, criada depois da resposta.
    after(() => garantirPasta(salvo.id, salvo.nome));
    return Response.json({ locutor: paraLocutor(salvo) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
