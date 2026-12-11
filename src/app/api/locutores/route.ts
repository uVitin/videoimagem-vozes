import { exigirUsuario } from "@/lib/sessao";
import { listarLocutores } from "@/lib/elevenlabs";
import { contarPorVoz } from "@/lib/historico";
import { respostaDeErro } from "@/lib/erros";

export async function GET(request: Request) {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  try {
    const forcar = new URL(request.url).searchParams.get("atualizar") === "1";
    const [locutores, contagens] = await Promise.all([listarLocutores(forcar), contarPorVoz()]);
    return Response.json({ locutores, contagens });
  } catch (e) {
    return respostaDeErro(e);
  }
}
