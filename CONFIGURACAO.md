# Configuração do App Vozes Videoimagem

O app precisa de quatro contas ligadas. Tudo é gratuito, menos o ElevenLabs (plano Creator do Thiago, que já existe).
Ninguém precisa digitar senha ou chave no código: as chaves ficam só nas configurações da Vercel e no arquivo `.env.local` do seu computador.

Ordem recomendada: **1 → 2 → 3 → 4**. Leva uns 30 minutos.

---

## 1. ElevenLabs: chave de API (conta do Thiago)

1. Entre em **elevenlabs.io** com a conta do Thiago.
2. Vá em **Developers → API Keys → Create API Key**.
3. Nome: `App Vozes Videoimagem`.
4. **Restrinja as permissões** (assim, se a chave vazar, ela só serve para isto):
   - Text to Speech: **Access**
   - Voices: **Read**
   - User: **Read** (é o que mostra os créditos)
   - Todo o resto: **No access**
5. **Limite de créditos**: coloque um teto mensal para o app (sugestão: `60000`). Assim o app nunca consome o plano inteiro, que também é usado direto no site.
6. Copie a chave (começa com `sk_`). Ela só aparece uma vez.

> As vozes que aparecem no app são as de **My Voices** da conta. Para adicionar um locutor, adicione a voz na Voice Library do ElevenLabs e clique em **Atualizar lista** no app.

---

## 2. Supabase: banco de dados e arquivos de áudio

1. Crie uma conta em **supabase.com** (pode entrar com o Google da Videoimagem).
2. **New project**:
   - Nome: `app-vozes`
   - Região: **South America (São Paulo)**
   - Senha do banco: gere uma e guarde no gerenciador de senhas (o app não usa).
3. Quando o projeto abrir, vá em **SQL Editor → New query**, cole todo o conteúdo do arquivo `supabase/schema.sql` deste projeto e clique em **Run**. Isso cria a tabela do histórico e a pasta privada dos áudios.
4. Vá em **Project Settings → API Keys** e anote:
   - **Project URL** (ex.: `https://abcd1234.supabase.co`)
   - **Publishable key** (começa com `sb_publishable_`)
   - **Secret key** (começa com `sb_secret_`): esta é sigilosa, nunca compartilhe.

---

## 3. Google: login só para @videoimagem.com

Faça isto logado com uma conta **@videoimagem.com** que administre o Google Workspace.

1. Abra **console.cloud.google.com** e crie um projeto: `App Vozes`.
2. **APIs e serviços → Tela de permissão OAuth** (ou "Google Auth Platform → Branding"):
   - Tipo de usuário: **Interno**. Isso já faz o próprio Google aceitar só contas da Videoimagem.
   - Nome do app: `Videoimagem Vozes`, e-mail de suporte: o seu.
3. **Credenciais → Criar credenciais → ID do cliente OAuth**:
   - Tipo: **Aplicativo da Web**
   - **URIs de redirecionamento autorizados**: `https://SEU-PROJETO.supabase.co/auth/v1/callback`
     (troque pelo Project URL do passo 2.4 e acrescente `/auth/v1/callback`)
4. Copie o **ID do cliente** e a **Chave secreta do cliente**.
5. De volta ao Supabase: **Authentication → Sign In / Providers → Google**: ative, cole o ID e a chave secreta, salve.

> O app confere o domínio de novo no servidor: mesmo que alguém de fora consiga passar pelo Google, ele é desconectado e não vê nada.

---

## 4. Vercel: colocar o app no ar

1. O código está no repositório privado **`uVitin/videoimagem-vozes`** no GitHub.
2. Em **vercel.com**, entre com o GitHub, clique em **Add New → Project** e importe o repositório `videoimagem-vozes`.
   - **Root Directory**: deixe em branco (o app é a raiz do repositório).
3. Em **Environment Variables**, cadastre:

   | Nome | Valor |
   |---|---|
   | `ELEVENLABS_API_KEY` | chave do passo 1 |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL do passo 2 |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key do passo 2 |
   | `SUPABASE_SECRET_KEY` | Secret key do passo 2 |
   | `NEXT_PUBLIC_DOMINIO_PERMITIDO` | `videoimagem.com` |

4. Clique em **Deploy**. Anote o endereço gerado (ex.: `https://app-vozes.vercel.app`).
5. No Supabase, **Authentication → URL Configuration**:
   - **Site URL**: o endereço da Vercel
   - **Redirect URLs**: adicione `https://SEU-ENDERECO.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`

Pronto: abra o endereço, clique em **Entrar com Google** e use o e-mail @videoimagem.com.

---

## Testar no seu computador

Com o Node instalado, dentro da pasta `app-vozes`:

```bash
npm install
```

```bash
npm run dev
```

Depois abra `http://localhost:3000`.

O arquivo `.env.local` define o que o teste usa (veja `.env.example`):

- Com `DEV_SEM_LOGIN=1` e `ELEVENLABS_MOCK=1`, o app abre sem login e usa vozes e áudios de teste (um tom, não uma voz), sem gastar créditos. O histórico fica na pasta `.dados-dev/`.
- Para testar com o ElevenLabs de verdade, apague `ELEVENLABS_MOCK=1` e coloque `ELEVENLABS_API_KEY=...`. **Isso gasta créditos.**
- Esses dois atalhos são ignorados em produção: na Vercel o login é sempre obrigatório.

---

## Como o app trata o áudio

- **Gerado em** MP3 44,1 kHz 192 kbps, a melhor qualidade do plano Creator.
- **WAV para download**: 48 kHz, 24 bits, o padrão de vídeo (convertido do MP3 na hora do download).
- **Volume**: o ElevenLabs não tem controle de volume, então o app faz, nesta ordem: corte de silêncio no começo e no fim, normalização de loudness (−14 LUFS para web, −23 LUFS para TV) e ganho (com limitador, para não estourar).
- **Modos automáticos** usam o Eleven v4. No modo **Personalizado** dá para escolher o modelo e mexer em tudo.

## Limites do plano gratuito

- **Supabase**: 500 MB de banco e 1 GB de arquivos. Uma locução de 30 s ocupa cerca de 0,7 MB, então cabem perto de 1.400 locuções. Se encher, dá para apagar as antigas.
- **Vercel Hobby**: cada geração pode levar até 60 s. Roteiros muito longos (vários minutos de áudio) podem passar disso; nesse caso, divida o roteiro.
- O plano Hobby da Vercel é para uso não comercial. Se o app virar ferramenta de produção, o plano Pro custa US$ 20 por mês.
