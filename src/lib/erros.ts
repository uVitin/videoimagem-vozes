import "server-only";
import { ErroElevenLabs } from "./elevenlabs";

export function respostaDeErro(e: unknown): Response {
  const mensagem = e instanceof Error ? e.message : "Erro inesperado.";
  const status = e instanceof ErroElevenLabs ? (e.status >= 400 && e.status < 600 ? e.status : 502) : 500;
  console.error("[app-vozes]", mensagem);
  return Response.json({ erro: mensagem }, { status });
}
