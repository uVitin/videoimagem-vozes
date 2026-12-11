"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Locucao, Locutor } from "@/lib/tipos";
import {
  AJUSTES_PADRAO,
  LOUDNESS,
  MODELOS,
  MODOS,
  PAUSAS,
  TAGS_EMOCAO,
  descreverModo,
  estimarCreditos,
  formatarVelocidade,
  modeloPorId,
  modoPorId,
  resolverModelo,
  textoDaPausa,
  textoFinal,
  type Ajustes,
  type Loudness,
  type ModeloId,
  type ModoId,
} from "@/lib/modos";
import { contagemLocucoes, duracao, numero, quando } from "@/lib/formato";
import { enviarJson } from "@/lib/cliente";
import { IconeBaixar, IconeBrilho, IconeFechar, IconePausa, IconePlay } from "./Icones";
import type { Tocador } from "./Locutores";

const RASCUNHO = "app-vozes:roteiro";

type Props = {
  voz: Locutor;
  cor: string;
  total: number;
  tocador: Tocador;
  /** Administradores podem transformar uma locução do histórico no demo do locutor. */
  admin: boolean;
  onFechar: () => void;
  onGerada: (l: Locucao) => void;
  /** O locutor mudou (demo novo, ou ficou indisponível ao gerar). */
  onLocutor: (l: Locutor) => void;
};

function ganhoRotulo(db: number): string {
  return `${db > 0 ? "+" : db < 0 ? "−" : ""}${Math.abs(db)} dB`;
}

export default function JanelaGeracao({ voz, cor, total, tocador, admin, onFechar, onGerada, onLocutor }: Props) {
  const [texto, setTexto] = useState(() => (typeof window === "undefined" ? "" : localStorage.getItem(RASCUNHO) ?? ""));
  const [modo, setModo] = useState<ModoId>("auto");
  const [modeloEscolhido, setModeloEscolhido] = useState<ModeloId>("eleven_v4");
  const [ajustes, setAjustes] = useState<Ajustes>(AJUSTES_PADRAO);
  const [historico, setHistorico] = useState<Locucao[] | null>(null);
  const [novas, setNovas] = useState<string[]>([]);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [demoDe, setDemoDe] = useState<{ id: string; estado: "salvando" | "ok" } | null>(null);

  const areaTexto = useRef<HTMLTextAreaElement>(null);
  const cursor = useRef<number | null>(null);

  const modoAtual = modoPorId(modo);
  const modelo = resolverModelo(modo, modeloEscolhido);
  const personalizado = modo === "custom";
  const final = textoFinal(texto, modoAtual, modelo);
  const custo = texto.trim() ? estimarCreditos(final, modelo) : 0;
  const demoChave = `demo:${voz.id}`;

  useEffect(() => {
    localStorage.setItem(RASCUNHO, texto);
  }, [texto]);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/locucoes?vozId=${encodeURIComponent(voz.id)}`, { cache: "no-store" })
      .then(async (r) => {
        const corpo = await r.json();
        if (!r.ok) throw new Error(corpo.erro ?? `Erro ${r.status}`);
        if (vivo) setHistorico(corpo.locucoes as Locucao[]);
      })
      .catch((e: Error) => {
        if (vivo) {
          setHistorico([]);
          setErro(e.message);
        }
      });
    return () => {
      vivo = false;
    };
  }, [voz.id]);

  // Esc fecha; a página por trás não rola enquanto a janela está aberta.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      // Esc numa lista suspensa só fecha a lista, não a janela.
      if (e.key !== "Escape" || gerando || (e.target as HTMLElement | null)?.tagName === "SELECT") return;
      onFechar();
    };
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    areaTexto.current?.focus();
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onFechar, gerando]);

  const ajustar = <K extends keyof Ajustes>(k: K, v: Ajustes[K]) => setAjustes((a) => ({ ...a, [k]: v }));

  const escolherModo = (id: ModoId) => {
    setModo(id);
    const m = modoPorId(id);
    if (m.voz) setAjustes((a) => ({ ...a, ...m.voz }));
  };

  const inserir = (trecho: string) => {
    const t = texto;
    const a = cursor.current ?? t.length;
    const antes = t.slice(0, a);
    const depois = t.slice(a);
    const ins = (antes && !/\s$/.test(antes) ? " " : "") + trecho + (depois && !/^\s/.test(depois) ? " " : "");
    const novo = antes + ins + depois;
    const pos = a + ins.length;
    cursor.current = pos;
    setTexto(novo);
    requestAnimationFrame(() => {
      const el = areaTexto.current;
      if (el) {
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const gerar = useCallback(async () => {
    if (!texto.trim() || gerando) return;
    setGerando(true);
    setErro(null);
    try {
      const r = await fetch("/api/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vozId: voz.id, texto, modo, modelo: modeloEscolhido, ajustes }),
      });
      const corpo = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (corpo.indisponivel) onLocutor({ ...voz, indisponivel: true });
        throw new Error(corpo.erro ?? `Erro ${r.status}`);
      }
      const nova = corpo.locucao as Locucao;
      setHistorico((h) => [nova, ...(h ?? [])]);
      setNovas((n) => [nova.id, ...n]);
      onGerada(nova);
      tocador.alternar(`loc:${nova.id}`, `/api/locucoes/${nova.id}/audio`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setGerando(false);
    }
  }, [texto, gerando, voz, modo, modeloEscolhido, ajustes, onGerada, onLocutor, tocador]);

  const usarComoDemo = async (locucaoId: string) => {
    setDemoDe({ id: locucaoId, estado: "salvando" });
    setErro(null);
    try {
      const { locutor } = await enviarJson<{ locutor: Locutor }>(`/api/locutores/${encodeURIComponent(voz.id)}/demo`, "POST", { locucaoId });
      if (tocador.tocando === demoChave) tocador.parar();
      onLocutor(locutor);
      setDemoDe({ id: locucaoId, estado: "ok" });
    } catch (e) {
      setDemoDe(null);
      setErro((e as Error).message);
    }
  };

  const expressivo = modeloPorId(modeloEscolhido).expressivo;
  const totalAtual = Math.max(total, historico?.length ?? 0);

  return (
    <div className="fundo-janela" onMouseDown={(e) => e.target === e.currentTarget && !gerando && onFechar()}>
      <section className="janela" role="dialog" aria-modal="true" aria-label={`Gerar locução com ${voz.nome}`}>
        <div className="janela-topo">
          <span className="avatar" style={{ background: cor }} aria-hidden="true">{voz.nome.charAt(0).toUpperCase()}</span>
          <div className="janela-titulo">
            <h2>Gerar locução · {voz.nome}</h2>
            <div>{[voz.sexo, voz.idioma, ...voz.tons].join(" · ")}</div>
          </div>
          {voz.previewUrl && (
            <button type="button" className="botao-secundario" onClick={() => tocador.alternar(demoChave, voz.previewUrl!)} title={voz.demoProprio ? "Demo próprio do app" : "Prévia do ElevenLabs"}>
              {tocador.tocando === demoChave ? <IconePausa tamanho={12} /> : <IconePlay tamanho={12} />}
              {tocador.tocando === demoChave ? "Pausar" : "Ouvir"} demo
            </button>
          )}
          <button type="button" className="fechar" onClick={onFechar} aria-label="Fechar" disabled={gerando}>
            <IconeFechar />
          </button>
        </div>

        <div className="janela-corpo">
          <div className="editor">
            <label htmlFor="roteiro" className="rotulo">Roteiro</label>
            <textarea
              id="roteiro"
              ref={areaTexto}
              className="roteiro"
              rows={5}
              placeholder="Cole o roteiro aqui…"
              value={texto}
              onChange={(e) => {
                cursor.current = e.target.selectionStart;
                setTexto(e.target.value);
              }}
              onSelect={(e) => (cursor.current = e.currentTarget.selectionStart)}
            />

            <div className={`painel${personalizado ? " aberto" : ""}`} aria-hidden={!personalizado} inert={!personalizado}>
              <div className="painel-grade">
                <div className="grupo">
                  <h3>Voz</h3>
                  <div className="ajuste">
                    <label htmlFor="modelo"><span>Modelo</span></label>
                    <select id="modelo" value={modeloEscolhido} onChange={(e) => setModeloEscolhido(e.target.value as ModeloId)}>
                      {MODELOS.map((m) => <option key={m.id} value={m.id}>{m.nome} · {m.descricao.toLowerCase()}</option>)}
                    </select>
                  </div>
                  <div className="ajuste">
                    <label htmlFor="est"><span>Estabilidade</span><span>{ajustes.estabilidade}%</span></label>
                    <input id="est" type="range" min={0} max={100} value={ajustes.estabilidade} onChange={(e) => ajustar("estabilidade", Number(e.target.value))} />
                  </div>
                  <div className="ajuste">
                    <label htmlFor="sim"><span>Similaridade</span><span>{ajustes.similaridade}%</span></label>
                    <input id="sim" type="range" min={0} max={100} value={ajustes.similaridade} onChange={(e) => ajustar("similaridade", Number(e.target.value))} />
                  </div>
                  <div className={`ajuste${expressivo ? " desligado" : ""}`}>
                    <label htmlFor="sty"><span>Estilo</span><span>{expressivo ? "não disponível no v4" : `${ajustes.estilo}%`}</span></label>
                    <input id="sty" type="range" min={0} max={100} value={ajustes.estilo} disabled={expressivo} onChange={(e) => ajustar("estilo", Number(e.target.value))} />
                  </div>
                </div>

                <div className="grupo">
                  <h3>Ritmo e entonação</h3>
                  <div className={`ajuste${expressivo ? " desligado" : ""}`}>
                    <label htmlFor="vel"><span>Velocidade</span><span>{expressivo ? "no v4: use pausas" : formatarVelocidade(ajustes.velocidade)}</span></label>
                    <input id="vel" type="range" min={0.7} max={1.2} step={0.05} value={ajustes.velocidade} disabled={expressivo} onChange={(e) => ajustar("velocidade", Number(e.target.value))} />
                  </div>
                  <div className="ajuste">
                    <div className="ajuste-nome">Inserir pausa no cursor</div>
                    <div className="chips">
                      {PAUSAS.map((s) => (
                        <button key={s} type="button" className="chip-pausa" onClick={() => inserir(textoDaPausa(s, modeloPorId(modeloEscolhido)))}>
                          {String(s).replace(".", ",")} s
                        </button>
                      ))}
                    </div>
                  </div>
                  {expressivo ? (
                    <div className="ajuste">
                      <div className="ajuste-nome">Inserir emoção no cursor</div>
                      <div className="chips">
                        {TAGS_EMOCAO.map((t) => (
                          <button key={t.tag} type="button" className="chip-tag" title={`Insere ${t.tag}`} onClick={() => inserir(t.tag)}>{t.nome}</button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="dica">Tags de emoção só funcionam no Eleven v4.</div>
                  )}
                </div>

                <div className="grupo">
                  <h3>Volume <small>· feito pelo app</small></h3>
                  <div className="ajuste">
                    <label htmlFor="gain"><span>Ganho</span><span>{ganhoRotulo(ajustes.ganhoDb)}</span></label>
                    <input id="gain" type="range" min={-12} max={12} step={1} value={ajustes.ganhoDb} onChange={(e) => ajustar("ganhoDb", Number(e.target.value))} />
                  </div>
                  <div className="ajuste">
                    <label htmlFor="loud"><span>Normalizar loudness</span></label>
                    <select id="loud" value={ajustes.loudness} onChange={(e) => ajustar("loudness", e.target.value as Loudness)}>
                      {LOUDNESS.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
                    </select>
                  </div>
                  <label className="marcar">
                    <input type="checkbox" checked={ajustes.cortarSilencio} onChange={(e) => ajustar("cortarSilencio", e.target.checked)} />
                    <span>Cortar silêncio no começo e no fim</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="acoes">
              <div className="modos">
                <div className="rotulo">Modo</div>
                <div className="chips">
                  {MODOS.map((m) => (
                    <button key={m.id} type="button" className="modo" aria-pressed={modo === m.id} onClick={() => escolherModo(m.id)}>{m.nome}</button>
                  ))}
                </div>
                <div className="modo-texto">
                  <span>{modoAtual.descricao}</span> <span>{descreverModo(modoAtual, modelo, ajustes)}</span>
                </div>
              </div>
              <div className="gerar-lado">
                <span>{numero(texto.length)} caracteres</span>
                <button type="button" className="gerar" onClick={gerar} disabled={!texto.trim() || gerando || voz.indisponivel}>
                  {gerando ? <><span className="carregando" aria-hidden="true" /> GERANDO…</> : "GERAR"}
                  <small><IconeBrilho />{numero(custo)} créditos</small>
                </button>
              </div>
            </div>
            {voz.indisponivel && !erro && (
              <div className="erro" role="status">Essa voz está indisponível no ElevenLabs, então não dá para gerar. O histórico abaixo continua disponível.</div>
            )}
            {erro && <div className="erro" role="alert">{erro}</div>}
          </div>

          <div className="historico">
            <h3>Locuções com {voz.nome} <small>· {contagemLocucoes(totalAtual)}</small></h3>
            {historico === null ? (
              <div className="vazio"><span className="carregando" aria-hidden="true" /> Carregando…</div>
            ) : historico.length === 0 ? (
              <div className="vazio">Nenhuma locução com esta voz ainda.</div>
            ) : (
              historico.map((h) => {
                const chave = `loc:${h.id}`;
                const tocando = tocador.tocando === chave;
                const url = `/api/locucoes/${h.id}/audio`;
                const meta = [quando(h.criadaEm), h.usuarioNome, modoPorId(h.modo).nome, modeloPorId(h.modelo).nome, duracao(h.duracaoSeg)]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <article key={h.id} className="item">
                    <button type="button" className={`play${tocando ? " tocando" : ""}`} aria-label={tocando ? "Pausar" : "Ouvir"} onClick={() => tocador.alternar(chave, url)}>
                      {tocando ? <IconePausa /> : <IconePlay />}
                    </button>
                    <div className="item-texto">
                      <div className="item-linha">
                        {novas.includes(h.id) && <span className="nova">NOVA</span>}
                        <span title={h.texto}>{h.texto.replace(/\s+/g, " ")}</span>
                      </div>
                      <div className="item-meta">{meta}</div>
                    </div>
                    <div className="baixar">
                      {admin && (
                        <button
                          type="button"
                          className="usar-demo"
                          onClick={() => usarComoDemo(h.id)}
                          disabled={demoDe?.estado === "salvando"}
                          title="Esta locução passa a ser o demo do cartão"
                        >
                          {demoDe?.id === h.id ? (demoDe.estado === "salvando" ? <span className="carregando" aria-hidden="true" /> : "É o demo ✓") : "Usar como demo"}
                        </button>
                      )}
                      <a href={`${url}?formato=mp3&baixar=1`} download><IconeBaixar />MP3</a>
                      <a href={`${url}?formato=wav&baixar=1`} download><IconeBaixar />WAV</a>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
