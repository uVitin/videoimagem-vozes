import { exigirUsuario } from "@/lib/sessao";
import { listarLocucoes } from "@/lib/historico";
import { respostaDeErro } from "@/lib/erros";

export async function GET(request: Request) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  const vozId = new URL(request.url).searchParams.get("vozId");
  if (!vozId) return Response.json({ erro: "Informe a voz." }, { status: 400 });
  try {
    return Response.json({ locucoes: await listarLocucoes(vozId) });
  } catch (e) {
    return respostaDeErro(e);
  }
}
