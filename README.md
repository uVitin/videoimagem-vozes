# Videoimagem Vozes

App interno da Videoimagem para gerar locuções com as vozes do ElevenLabs.

- Uma tela, **Locutores**: busca, filtro por idioma e sexo, demo de cada voz.
- **Gerar locução** abre a janela de geração: roteiro, modos automáticos (Automático, Calmo, Institucional, Animado, Narrativo) ou Personalizado, e o histórico daquela voz com download em MP3 e WAV.
- Login com Google, só para e-mails @videoimagem.com.
- Créditos usados e restantes da conta do ElevenLabs.

Para colocar no ar ou testar no computador, siga o [guia de configuração](CONFIGURACAO.md).

## Onde fica cada coisa

| Pasta / arquivo | O que faz |
|---|---|
| `src/components/Locutores.tsx` | Tela principal |
| `src/components/JanelaGeracao.tsx` | Janela de geração e histórico |
| `src/lib/modos.ts` | Modos automáticos, modelos e o que cada um aplica |
| `src/lib/elevenlabs.ts` | Chamadas ao ElevenLabs (só no servidor) |
| `src/lib/audio.ts` | Volume, loudness, corte de silêncio e WAV (ffmpeg) |
| `src/lib/historico.ts` | Histórico no Supabase |
| `src/proxy.ts`, `src/lib/sessao.ts` | Login e restrição de domínio |
| `supabase/schema.sql` | Estrutura do banco |
