// Tratamento de áudio feito pelo app (o ElevenLabs não tem controle de volume):
// corte de silêncio, normalização de loudness, ganho e conversão para WAV.

import "server-only";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { config } from "./config";
import { LOUDNESS, type Ajustes } from "./modos";

function caminhoFfmpeg(): string {
  if (config.ffmpegPath) return config.ffmpegPath;
  // O binário vem do pacote ffmpeg-static. Procuramos o arquivo direto em node_modules
  // para não depender de como o empacotador trata o pacote.
  const candidatos = [
    path.join(/*turbopackIgnore: true*/ process.cwd(), "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"),
  ];
  for (const c of candidatos) if (existsSync(c)) return c;
  return "ffmpeg";
}

function rodarFfmpeg(args: string[], entrada?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(/*turbopackIgnore: true*/ caminhoFfmpeg(), ["-hide_banner", "-loglevel", "error", ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const saida: Buffer[] = [];
    let erros = "";
    proc.stdout.on("data", (d: Buffer) => saida.push(d));
    proc.stderr.on("data", (d: Buffer) => (erros += d.toString()));
    proc.on("error", (e) => reject(new Error(`Não foi possível rodar o ffmpeg: ${e.message}`)));
    proc.on("close", (codigo) => {
      if (codigo === 0) resolve(Buffer.concat(saida));
      else reject(new Error(`O ffmpeg falhou (${codigo}): ${erros.trim().slice(0, 500)}`));
    });
    proc.stdin.on("error", () => {});
    if (entrada) proc.stdin.end(entrada);
    else proc.stdin.end();
  });
}

const SILENCIO = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08";

/** Aplica os ajustes de volume do app e devolve MP3 44,1 kHz 192 kbps. */
export async function tratarAudio(mp3: Buffer, a: Ajustes): Promise<Buffer> {
  const filtros: string[] = [];
  if (a.cortarSilencio) filtros.push(SILENCIO, "areverse", SILENCIO, "areverse");
  const lufs = LOUDNESS.find((l) => l.id === a.loudness)?.lufs ?? null;
  if (lufs !== null) filtros.push(`loudnorm=I=${lufs}:TP=-1.5:LRA=11`);
  if (a.ganhoDb !== 0) filtros.push(`volume=${a.ganhoDb}dB`);
  // Limitador no fim: o ganho positivo nunca estoura (teto em −1 dBFS).
  if (a.ganhoDb > 0) filtros.push("alimiter=limit=0.89:level=false");

  if (filtros.length === 0) return mp3;
  return rodarFfmpeg([
    "-f", "mp3", "-i", "pipe:0",
    "-af", filtros.join(","),
    "-ar", "44100", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k",
    "-f", "mp3", "pipe:1",
  ], mp3);
}

/** WAV 48 kHz / 24 bits, o padrão de pós-produção de vídeo. */
export function paraWav(mp3: Buffer): Promise<Buffer> {
  return rodarFfmpeg([
    "-f", "mp3", "-i", "pipe:0",
    "-ar", "48000", "-c:a", "pcm_s24le",
    "-f", "wav", "pipe:1",
  ], mp3);
}

/**
 * Converte um demo enviado (MP3, WAV, M4A, AIFF…) para MP3 44,1 kHz 192 kbps, sem mexer no volume:
 * o demo é do jeito que o locutor entregou. Passa por um arquivo temporário porque
 * alguns formatos (como M4A) não podem ser lidos em fluxo.
 */
export async function paraDemoMp3(original: Buffer): Promise<Buffer> {
  const pasta = await mkdtemp(path.join(tmpdir(), "demo-"));
  const entrada = path.join(pasta, "original");
  try {
    await writeFile(entrada, original);
    return await rodarFfmpeg([
      "-i", entrada,
      "-vn", "-t", "300",
      "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "192k",
      "-f", "mp3", "pipe:1",
    ]);
  } catch {
    throw new Error("Não foi possível ler esse arquivo de áudio. Envie um MP3, WAV, M4A ou AIFF.");
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

/** Duração aproximada de um MP3 de 192 kbps (taxa constante). */
export function duracaoMp3(mp3: Buffer): number {
  return Math.round(((mp3.length * 8) / 192_000) * 10) / 10;
}

/** Tom de teste em MP3, usado só no modo de teste local. */
export function gerarTom(segundos: number, frequencia = 220): Promise<Buffer> {
  return rodarFfmpeg([
    "-f", "lavfi", "-i", `sine=frequency=${frequencia}:duration=${segundos.toFixed(2)}:sample_rate=44100`,
    "-af", "volume=-12dB",
    "-ac", "1", "-c:a", "libmp3lame", "-b:a", "192k",
    "-f", "mp3", "pipe:1",
  ]);
}
