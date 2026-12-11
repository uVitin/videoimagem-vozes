import { redirect } from "next/navigation";
import { config, pendenciasDeConfiguracao } from "@/lib/config";
import { usuarioAtual } from "@/lib/sessao";
import Locutores from "@/components/Locutores";

export default async function Inicio() {
  const usuario = await usuarioAtual();
  if (!usuario) redirect("/login");
  return <Locutores usuario={usuario} pendencias={pendenciasDeConfiguracao()} comLogin={!config.devSemLogin} />;
}
