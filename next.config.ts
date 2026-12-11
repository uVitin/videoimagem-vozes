import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O ffmpeg é um programa, não código JavaScript: não pode ser empacotado
  // e precisa ir junto para o servidor da Vercel.
  serverExternalPackages: ["ffmpeg-static"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
};

export default nextConfig;
