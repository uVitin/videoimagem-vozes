// Leitura central das variáveis de ambiente. Só o servidor importa este arquivo.

const isProd = process.env.NODE_ENV === "production";

function texto(nome: string): string {
  return (process.env[nome] ?? "").trim();
}

export const config = {
  isProd,

  dominioPermitido: (texto("NEXT_PUBLIC_DOMINIO_PERMITIDO") || "videoimagem.com").toLowerCase(),

  elevenLabsKey: texto("ELEVENLABS_API_KEY"),

  supabaseUrl: texto("NEXT_PUBLIC_SUPABASE_URL"),
  supabasePublishableKey: texto("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  supabaseSecretKey: texto("SUPABASE_SECRET_KEY"),

  // Atalhos só para desenvolvimento local. Em produção são sempre ignorados.
  devSemLogin: !isProd && texto("DEV_SEM_LOGIN") === "1",
  mockElevenLabs: !isProd && texto("ELEVENLABS_MOCK") === "1",

  ffmpegPath: texto("FFMPEG_PATH"),

  // Cópia de cada locução no Google Drive (pasta "!DEMOS AI" do drive JOBS).
  // Credenciais: o conteúdo do arquivo .json da conta de serviço (na Vercel)
  // ou o caminho desse arquivo (no computador, para testar).
  driveCredenciais: texto("GOOGLE_DRIVE_CREDENCIAIS"),
  driveCredenciaisArquivo: texto("GOOGLE_DRIVE_CREDENCIAIS_ARQUIVO"),
  drivePasta: texto("GOOGLE_DRIVE_PASTA") || "17KlqnKD_8JDGvpilW2U67ndIxDWywe3V",

  // E-mails que podem adicionar, editar e remover locutores (separados por vírgula).
  // Vazio = todo mundo que entra com o e-mail da empresa é administrador.
  admins: texto("ADMINS")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
};

export const supabaseConfigurado = Boolean(
  config.supabaseUrl && config.supabasePublishableKey && config.supabaseSecretKey,
);

export const driveConfigurado = Boolean(
  supabaseConfigurado && (config.driveCredenciais || config.driveCredenciaisArquivo),
);

export function emailPermitido(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.toLowerCase().endsWith("@" + config.dominioPermitido);
}

/**
 * Administradores cuidam do catálogo de locutores. Sem ADMINS, toda conta do domínio da empresa é
 * administradora; com ADMINS, só os e-mails da lista. No teste local sem login, o usuário de teste é administrador.
 */
export function ehAdmin(email: string | null | undefined): boolean {
  if (config.devSemLogin) return true;
  if (!emailPermitido(email)) return false;
  if (config.admins.length === 0) return true;
  return config.admins.includes(email!.toLowerCase());
}

/** O que falta configurar para o app funcionar de verdade (vazio = tudo certo). */
export function pendenciasDeConfiguracao(): string[] {
  const faltando: string[] = [];
  if (!config.elevenLabsKey && !config.mockElevenLabs) faltando.push("ELEVENLABS_API_KEY");
  if (!supabaseConfigurado && !(config.devSemLogin && !isProd)) {
    if (!config.supabaseUrl) faltando.push("NEXT_PUBLIC_SUPABASE_URL");
    if (!config.supabasePublishableKey) faltando.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    if (!config.supabaseSecretKey) faltando.push("SUPABASE_SECRET_KEY");
  }
  return faltando;
}
