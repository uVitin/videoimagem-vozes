"use client";

// Janela de administrador: adicionar um locutor pelo voice ID do ElevenLabs
// e editar o que aparece no cartão (nome, sexo, idiomas, entonação, demo, visibilidade).

import { useEffect, useRef, useState } from "react";
import type { DadosLocutor, Locutor, VozEncontrada } from "@/lib/tipos";
import { NOMES_IDIOMAS, SEXOS } from "@/lib/vozes";
import { corDaVoz, diaMes, numero } from "@/lib/formato";
import { enviarJson } from "@/lib/cliente";
import { supabaseNoNavegador } from "@/lib/supabase/browser";
import { IconeEnviar, IconeFechar, IconePausa, IconePlay, IconeSeta } from "./Icones";
import type { Tocador } from "./Locutores";

type Props = {
  /** null: adicionar um locutor novo. */
  locutor: Locutor | null;
  tocador: Tocador;
  onFechar: () => void;
  onSalvo: (l: Locutor) => void;
  onRemovido: (id: string) => void;
};

const LIMITE_ARQUIVO = 50 * 1024 * 1024;

function rotuloSituacao(l: { situacao: Locutor["situacao"] }): string {
  return l.situacao === "conta" ? "Salva na conta do ElevenLabs (My Voices)" : "Voz da biblioteca pública, usada pelo ID";
}

/** Campos editáveis do locutor. */
function Campos({ dados, onMudar }: { dados: DadosLocutor; onMudar: (d: DadosLocutor) => void }) {
  const [tonsTexto, setTonsTexto] = useState(dados.tons.join(", "));
  const [idiomasAbertos, setIdiomasAbertos] = useState(false);
  const principal = dados.idiomas[0] ?? "Português (BR)";
  const outros = dados.idiomas.slice(1);
  const opcoes = [...new Set([...NOMES_IDIOMAS, ...dados.idiomas])];

  const mudarPrincipal = (novo: string) => onMudar({ ...dados, idiomas: [novo, ...outros.filter((i) => i !== novo)] });
  const alternarOutro = (i: string) =>
    onMudar({ ...dados, idiomas: [principal, ...(outros.includes(i) ? outros.filter((x) => x !== i) : [...outros, i])] });

  return (
    <div className="formulario">
      <div className="campo">
        <label htmlFor="loc-nome">Nome no app</label>
        <input id="loc-nome" type="text" maxLength={60} value={dados.nome} onChange={(e) => onMudar({ ...dados, nome: e.target.value })} />
      </div>
      <div className="campo-linha">
        <div className="campo">
          <label htmlFor="loc-sexo">Sexo</label>
          <select id="loc-sexo" value={dados.sexo} onChange={(e) => onMudar({ ...dados, sexo: e.target.value })}>
            {SEXOS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="loc-idioma">Idioma principal</label>
          <select id="loc-idioma" value={principal} onChange={(e) => mudarPrincipal(e.target.value)}>
            {opcoes.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
      </div>
      <div className="campo">
        <button
          type="button"
          className="botao-idiomas"
          aria-expanded={idiomasAbertos}
          aria-controls="loc-outros-idiomas"
          onClick={() => setIdiomasAbertos((a) => !a)}
        >
          <span>
            Também fala · <strong>{outros.length === 0 ? "nenhum" : outros.length === 1 ? outros[0] : `${outros.length} idiomas`}</strong>
          </span>
          <small>aparece no filtro de idioma</small>
          <span className="seta"><IconeSeta /></span>
        </button>
        <div id="loc-outros-idiomas" className="recolhivel" data-aberto={idiomasAbertos} inert={!idiomasAbertos}>
          <div>
            <div className="chips">
              {opcoes.filter((i) => i !== principal).map((i) => (
                <button key={i} type="button" className="chip-idioma" aria-pressed={outros.includes(i)} onClick={() => alternarOutro(i)}>{i}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="campo">
        <label htmlFor="loc-tons">Entonação <small>· até 3, separadas por vírgula</small></label>
        <input
          id="loc-tons"
          type="text"
          value={tonsTexto}
          placeholder="Ex.: Calorosa, Grave, Narração"
          onChange={(e) => {
            setTonsTexto(e.target.value);
            onMudar({ ...dados, tons: e.target.value.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 3) });
          }}
        />
      </div>
    </div>
  );
}

export default function JanelaLocutor({ locutor: inicial, tocador, onFechar, onSalvo, onRemovido }: Props) {
  const [locutor, setLocutor] = useState<Locutor | null>(inicial);
  const [entrada, setEntrada] = useState("");
  const [encontrada, setEncontrada] = useState<VozEncontrada | null>(null);
  const [dados, setDados] = useState<DadosLocutor | null>(inicial ? { nome: inicial.nome, sexo: inicial.sexo, idiomas: inicial.idiomas, tons: inicial.tons } : null);
  const [salvarNaConta, setSalvarNaConta] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const campoId = useRef<HTMLInputElement>(null);

  const novo = !locutor;

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || ocupado || (e.target as HTMLElement | null)?.tagName === "SELECT") return;
      onFechar();
    };
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onFechar, ocupado]);

  useEffect(() => {
    if (!inicial) campoId.current?.focus();
  }, [inicial]);

  async function executar(rotulo: string, acao: () => Promise<void>) {
    setOcupado(rotulo);
    setErro(null);
    setAviso(null);
    try {
      await acao();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  const atualizar = (l: Locutor, mensagem: string) => {
    setLocutor(l);
    onSalvo(l);
    setAviso(mensagem);
  };

  const buscar = () =>
    executar("buscar", async () => {
      tocador.parar();
      setEncontrada(null);
      setDados(null);
      const v = await enviarJson<VozEncontrada>("/api/locutores/consultar", "POST", { vozId: entrada });
      setEncontrada(v);
      // Só o idioma principal vem do ElevenLabs; os outros a pessoa marca se quiser.
      setDados({ ...v.sugestao, idiomas: v.sugestao.idiomas.slice(0, 1) });
      setSalvarNaConta(false);
    });

  const adicionar = () =>
    executar("adicionar", async () => {
      if (!encontrada || !dados) return;
      const { locutor: l } = await enviarJson<{ locutor: Locutor }>("/api/locutores", "POST", { vozId: encontrada.id, dados, salvarNaConta });
      tocador.parar();
      atualizar(l, "Locutor adicionado ao catálogo. Se quiser, envie um demo próprio abaixo.");
    });

  const salvarDados = () =>
    executar("salvar", async () => {
      if (!locutor || !dados) return;
      const { locutor: l } = await enviarJson<{ locutor: Locutor }>(`/api/locutores/${encodeURIComponent(locutor.id)}`, "PATCH", { dados });
      atualizar(l, "Alterações salvas.");
    });

  const alternarOculto = () =>
    executar("oculto", async () => {
      if (!locutor) return;
      const { locutor: l } = await enviarJson<{ locutor: Locutor }>(`/api/locutores/${encodeURIComponent(locutor.id)}`, "PATCH", { oculto: !locutor.oculto });
      atualizar(l, l.oculto ? "Locutor oculto: só administradores veem o cartão." : "Locutor visível para toda a equipe.");
    });

  const salvarNaContaAgora = () =>
    executar("conta", async () => {
      if (!locutor) return;
      const { locutor: l } = await enviarJson<{ locutor: Locutor }>(`/api/locutores/${encodeURIComponent(locutor.id)}/conta`, "POST");
      atualizar(l, "Voz salva na conta do ElevenLabs.");
    });

  const enviarDemo = (f: File) =>
    executar("demo", async () => {
      if (!locutor) return;
      if (f.size > LIMITE_ARQUIVO) throw new Error("O arquivo passa de 50 MB.");
      const base = `/api/locutores/${encodeURIComponent(locutor.id)}/demo`;
      const { envio } = await enviarJson<{ envio: { caminho: string; token: string } | null }>(`${base}/envio`, "POST", { nomeArquivo: f.name });
      let resposta: { locutor: Locutor };
      if (envio) {
        // Produção: o arquivo vai direto para o Supabase e o app só converte.
        const { error } = await supabaseNoNavegador().storage.from("demos").uploadToSignedUrl(envio.caminho, envio.token, f, {
          contentType: f.type || "application/octet-stream",
        });
        if (error) throw new Error(`Não foi possível enviar o arquivo: ${error.message}`);
        resposta = await enviarJson<{ locutor: Locutor }>(base, "POST", { caminho: envio.caminho });
      } else {
        const corpo = new FormData();
        corpo.append("arquivo", f);
        const r = await fetch(base, { method: "POST", body: corpo });
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(json.erro ?? `Erro ${r.status}`);
        resposta = json as { locutor: Locutor };
      }
      tocador.parar();
      atualizar(resposta.locutor, "Demo próprio salvo.");
    });

  const voltarDemoElevenLabs = () =>
    executar("demo", async () => {
      if (!locutor) return;
      const { locutor: l } = await enviarJson<{ locutor: Locutor }>(`/api/locutores/${encodeURIComponent(locutor.id)}/demo`, "DELETE");
      tocador.parar();
      atualizar(l, "Voltou a usar a prévia do ElevenLabs.");
    });

  const remover = () =>
    executar("remover", async () => {
      if (!locutor) return;
      await enviarJson(`/api/locutores/${encodeURIComponent(locutor.id)}`, "DELETE");
      tocador.parar();
      onRemovido(locutor.id);
      onFechar();
    });

  const idVoz = locutor?.id ?? encontrada?.id ?? "";
  const cor = corDaVoz(idVoz || "novo");
  const previewUrl = locutor?.previewUrl ?? encontrada?.previewUrl ?? null;
  const chaveDemo = `demo:${idVoz}`;
  const tocandoDemo = tocador.tocando === chaveDemo;
  const nomeTopo = novo ? "Adicionar locutor" : `Editar · ${locutor.nome}`;
  const dadosMudaram =
    locutor && dados && JSON.stringify([dados.nome, dados.sexo, dados.idiomas, dados.tons]) !== JSON.stringify([locutor.nome, locutor.sexo, locutor.idiomas, locutor.tons]);

  const botaoDemo = previewUrl && (
    <button type="button" className="botao-secundario" onClick={() => tocador.alternar(chaveDemo, previewUrl)}>
      {tocandoDemo ? <IconePausa tamanho={12} /> : <IconePlay tamanho={12} />}
      {tocandoDemo ? "Pausar" : "Ouvir"} {locutor?.demoProprio ? "demo próprio" : "prévia do ElevenLabs"}
    </button>
  );

  return (
    <div className="fundo-janela" onMouseDown={(e) => e.target === e.currentTarget && !ocupado && onFechar()}>
      <section className="janela estreita" role="dialog" aria-modal="true" aria-label={nomeTopo}>
        <div className="janela-topo">
          {(locutor || dados) && (
            <span className="avatar" style={{ background: cor }} aria-hidden="true">{(dados?.nome || locutor?.nome || "?").charAt(0).toUpperCase()}</span>
          )}
          <div className="janela-titulo">
            <h2>{nomeTopo}</h2>
            <div>{novo ? "Cole o voice ID do ElevenLabs. O catálogo é do app: mexer na lista do site não muda nada aqui." : <>Voice ID <code>{locutor.id}</code></>}</div>
          </div>
          <button type="button" className="fechar" onClick={onFechar} aria-label="Fechar" disabled={Boolean(ocupado)}>
            <IconeFechar />
          </button>
        </div>

        <div className="janela-corpo">
          {novo && (
            <div className="secao">
              <label htmlFor="voz-id" className="rotulo">Voice ID</label>
              <form
                className="linha-id"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (entrada.trim()) buscar();
                }}
              >
                <input
                  id="voz-id"
                  ref={campoId}
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={entrada}
                  onChange={(e) => setEntrada(e.target.value)}
                  placeholder="Ex.: 21m00Tcm4TlvDq8ikWAM"
                />
                <button type="submit" className="botao-principal" disabled={!entrada.trim() || Boolean(ocupado)}>
                  {ocupado === "buscar" ? <span className="carregando" aria-hidden="true" /> : "Buscar"}
                </button>
              </form>
              <div className="dica">No ElevenLabs, abra a voz (em My Voices ou na Voice Library), clique nos três pontos e use <strong>Copy voice ID</strong>.</div>
            </div>
          )}

          {novo && encontrada && dados && (
            <>
              {encontrada.jaNoCatalogo ? (
                <div className="aviso">Esse locutor já está no catálogo.</div>
              ) : (
                <>
                  <div className="secao">
                    <div className="secao-topo">
                      <h3>Encontrada no ElevenLabs</h3>
                      {botaoDemo}
                    </div>
                    <div className="situacao">{rotuloSituacao(encontrada)}</div>
                    {encontrada.saiEm && <div className="selo amarelo">O dono vai tirar essa voz da biblioteca em {diaMes(encontrada.saiEm)}</div>}
                    {encontrada.situacao === "biblioteca" && (
                      <div className="dica coluna">
                        O app vai tentar gerar direto pelo ID, sem ocupar vaga na conta. Se o ElevenLabs exigir, dá para salvar na conta depois, em Editar locutor.
                        {encontrada.podeSalvarNaConta && (
                          <label className="marcar">
                            <input type="checkbox" checked={salvarNaConta} onChange={(e) => setSalvarNaConta(e.target.checked)} />
                            <span>
                              Salvar já na conta do ElevenLabs (ocupa 1 vaga
                              {encontrada.vagas ? ` · ${numero(encontrada.vagas.usadas)} de ${numero(encontrada.vagas.limite)} usadas` : ""})
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="secao">
                    <h3>Como aparece no app</h3>
                    <Campos key={encontrada.id} dados={dados} onMudar={setDados} />
                  </div>
                  <div className="linha-botoes">
                    <button type="button" className="botao-principal" onClick={adicionar} disabled={Boolean(ocupado)}>
                      {ocupado === "adicionar" ? <><span className="carregando" aria-hidden="true" /> Adicionando…</> : "Adicionar ao catálogo"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {locutor && dados && (
            <>
              {aviso && <div className="ok" role="status">{aviso}</div>}
              {locutor.indisponivel && (
                <div className="aviso">
                  {locutor.situacao === "biblioteca"
                    ? "O ElevenLabs não deixou gerar com essa voz direto pelo ID. Salve a voz na conta (botão abaixo, em No ElevenLabs) para voltar a gerar."
                    : "O ElevenLabs não encontra mais essa voz na conta, então não dá para gerar."}{" "}
                  O histórico e o demo continuam no app.
                </div>
              )}

              <div className="secao">
                <div className="secao-topo">
                  <h3>Demo</h3>
                  {botaoDemo || <span className="situacao">Sem demo</span>}
                </div>
                <div className="linha-botoes esquerda">
                  <input
                    ref={arquivo}
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.aif,.aiff"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) enviarDemo(f);
                    }}
                  />
                  <button type="button" className="botao-secundario" onClick={() => arquivo.current?.click()} disabled={Boolean(ocupado)}>
                    {ocupado === "demo" ? <span className="carregando" aria-hidden="true" /> : <IconeEnviar />}
                    {locutor.demoProprio ? "Trocar demo" : "Enviar demo próprio"}
                  </button>
                  {locutor.demoProprio && (
                    <button type="button" className="botao-secundario" onClick={voltarDemoElevenLabs} disabled={Boolean(ocupado)}>
                      Voltar à prévia do ElevenLabs
                    </button>
                  )}
                </div>
                <div className="dica">MP3, WAV, M4A ou AIFF, até 50 MB. Também dá para usar uma locução já gerada: abra Gerar locução e clique em <strong>Usar como demo</strong> no histórico.</div>
              </div>

              <div className="secao">
                <h3>Como aparece no app</h3>
                <Campos key={locutor.id} dados={dados} onMudar={setDados} />
                <div className="linha-botoes">
                  <button type="button" className="botao-principal" onClick={salvarDados} disabled={!dadosMudaram || Boolean(ocupado)}>
                    {ocupado === "salvar" ? <><span className="carregando" aria-hidden="true" /> Salvando…</> : "Salvar alterações"}
                  </button>
                </div>
              </div>

              <div className="secao">
                <h3>No ElevenLabs</h3>
                <div className="situacao">{rotuloSituacao(locutor)}</div>
                {locutor.saiEm && <div className="selo amarelo">O dono vai tirar essa voz da biblioteca em {diaMes(locutor.saiEm)}</div>}
                {locutor.podeSalvarNaConta && (
                  <div className="linha-botoes esquerda">
                    <button type="button" className="botao-secundario" onClick={salvarNaContaAgora} disabled={Boolean(ocupado)}>
                      {ocupado === "conta" && <span className="carregando" aria-hidden="true" />}Salvar na conta do ElevenLabs (ocupa 1 vaga)
                    </button>
                  </div>
                )}
              </div>

              <div className="secao">
                <h3>Visibilidade</h3>
                <label className="marcar">
                  <input type="checkbox" checked={locutor.oculto} onChange={alternarOculto} disabled={Boolean(ocupado)} />
                  <span>Ocultar da equipe (o cartão some para quem não é administrador)</span>
                </label>
                {!confirmarRemocao ? (
                  <div className="linha-botoes esquerda">
                    <button type="button" className="botao-perigo" onClick={() => setConfirmarRemocao(true)} disabled={Boolean(ocupado)}>
                      Remover do catálogo
                    </button>
                  </div>
                ) : (
                  <div className="confirmar">
                    <span>Remover {locutor.nome} do app? A voz continua no ElevenLabs e o histórico de locuções fica guardado.</span>
                    <div className="linha-botoes esquerda">
                      <button type="button" className="botao-secundario" onClick={() => setConfirmarRemocao(false)} disabled={Boolean(ocupado)}>Cancelar</button>
                      <button type="button" className="botao-perigo cheio" onClick={remover} disabled={Boolean(ocupado)}>
                        {ocupado === "remover" && <span className="carregando" aria-hidden="true" />}Remover
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {erro && <div className="erro" role="alert">{erro}</div>}
        </div>
      </section>
    </div>
  );
}
