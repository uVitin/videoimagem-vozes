import { redirect } from "next/navigation";
import { config, supabaseConfigurado } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";
import { IconeMicrofone } from "@/components/Icones";
import BotaoGoogle from "@/components/BotaoGoogle";

const ERROS: Record<string, string> = {
  dominio: `Use o seu e-mail @${config.dominioPermitido}. Outros e-mails não entram.`,
  login: "Não deu para entrar. Tente de novo.",
};

export default async function Login(props: PageProps<"/login">) {
  if (await usuarioAtual()) redirect("/");
  const { erro } = await props.searchParams;
  const mensagem = typeof erro === "string" ? ERROS[erro] : undefined;

  return (
    <main className="login">
      <div className="login-caixa">
        <div className="marca">
          <span className="marca-icone"><IconeMicrofone /></span>
          <span>Videoimagem <span>Vozes</span></span>
        </div>
        <p>Entre com a sua conta Google da Videoimagem.</p>
        {supabaseConfigurado ? (
          <BotaoGoogle dominio={config.dominioPermitido} />
        ) : (
          <div className="aviso">O login ainda não foi configurado. Veja o guia em <code>CONFIGURACAO.md</code>.</div>
        )}
        {mensagem && <div className="erro" role="alert">{mensagem}</div>}
      </div>
    </main>
  );
}
