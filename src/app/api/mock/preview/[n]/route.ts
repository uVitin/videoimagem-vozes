// Demo de mentira para o modo de teste local. Em produção não existe.

import { config } from "@/lib/config";
import { gerarTom } from "@/lib/audio";

export async function GET(_req: Request, ctx: RouteContext<"/api/mock/preview/[n]">) {
  if (!config.mockElevenLabs) return new Response("Não encontrado", { status: 404 });
  const { n } = await ctx.params;
  const i = Number(n) || 0;
  const audio = await gerarTom(4, 180 + i * 40);
  return new Response(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg" } });
}
