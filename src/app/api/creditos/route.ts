import { exigirUsuario } from "@/lib/sessao";
import { buscarCreditos } from "@/lib/elevenlabs";
import { respostaDeErro } from "@/lib/erros";

export async function GET() {
  const u = await exigirUsuario();
  if (u instanceof Response) return u;
  try {
    return Response.json(await buscarCreditos());
  } catch (e) {
    return respostaDeErro(e);
  }
}
