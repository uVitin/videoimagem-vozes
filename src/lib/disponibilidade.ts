// Confere, de tempos em tempos, se as vozes do catálogo continuam no ElevenLabs.
// Se uma sumir, o locutor fica marcado como indisponível (o histórico e o demo continuam).

import "server-only";
import { atualizarRegistro, type Registro } from "./catalogo";
import { verificarVoz } from "./elevenlabs";

const DEZ_MIN = 10 * 60 * 1000;
const SIMULTANEAS = 6;

export async function verificarCatalogo(registros: Registro[], forcar = false): Promise<Registro[]> {
  const agora = Date.now();
  const vencidos = registros.filter((r) => forcar || !r.verificadoEm || agora - new Date(r.verificadoEm).getTime() > DEZ_MIN);
  if (vencidos.length === 0) return registros;

  const novos = new Map<string, Registro>();
  for (let i = 0; i < vencidos.length; i += SIMULTANEAS) {
    await Promise.all(
      vencidos.slice(i, i + SIMULTANEAS).map(async (r) => {
        const v = await verificarVoz(r.idGeracao, r.situacao);
        if (v.encontrada === null) return; // não deu para saber: não muda nada
        const campos = {
          indisponivel: !v.encontrada,
          situacao: v.situacao,
          saiEm: v.encontrada ? v.saiEm : r.saiEm,
          verificadoEm: new Date().toISOString(),
        };
        try {
          const atualizado = await atualizarRegistro(r.id, campos);
          if (atualizado) novos.set(r.id, atualizado);
        } catch {
          // Se não der para gravar agora, confere de novo na próxima visita.
        }
      }),
    );
  }
  return registros.map((r) => novos.get(r.id) ?? r);
}
