"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Creditos, Locucao, Locutor, Usuario } from "@/lib/tipos";
import { contagemLocucoes, corDaVoz, diaMes, duracao, numero, plural } from "@/lib/formato";
import { IconeAtualizar, IconeBusca, IconeMais, IconeMicrofone, IconePausa, IconePlay, Onda } from "./Icones";
import JanelaGeracao from "./JanelaGeracao";

export type Tocador = {
  /** Chave do que está tocando ("demo:<voz>" ou "loc:<id>"). */
  tocando: string | null;
  progresso: number;
  duracoes: Record<string, number>;
  alternar: (chave: string, url: string) => void;
  parar: () => void;
};

function useTocador(): Tocador {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [tocando, setTocando] = useState<string | null>(null);
  const [progresso, setProgresso] = useState(0);
  const [duracoes, setDuracoes] = useState<Record<string, number>>({});
  const atual = useRef<string | null>(null);

  useEffect(() => {
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("timeupdate", () => setProgresso(a.duration ? a.currentTime / a.duration : 0));
    a.addEventListener("loadedmetadata", () => {
      const chave = atual.current;
      if (chave && Number.isFinite(a.duration)) setDuracoes((d) => ({ ...d, [chave]: a.duration }));
    });
    a.addEventListener("ended", () => {
      atual.current = null;
      setTocando(null);
      setProgresso(0);
    });
    a.addEventListener("error", () => {
      atual.current = null;
      setTocando(null);
    });
    audio.current = a;
    return () => {
      a.pause();
      a.src = "";
    };
  }, []);

  const parar = useCallback(() => {
    audio.current?.pause();
    atual.current = null;
    setTocando(null);
    setProgresso(0);
  }, []);

  const alternar = useCallback(
    (chave: string, url: string) => {
      const a = audio.current;
      if (!a) return;
      if (atual.current === chave) return parar();
      a.pause();
      a.src = url;
      atual.current = chave;
      setTocando(chave);
      setProgresso(0);
      a.play().catch(() => parar());
    },
    [parar],
  );

  return { tocando, progresso, duracoes, alternar, parar };
}

async function pegarJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((corpo as { erro?: string }).erro ?? `Erro ${r.status}`);
  return corpo as T;
}

const PRIMEIRO_IDIOMA = "Português (BR)";

export default function Locutores({ usuario, pendencias, comLogin }: { usuario: Usuario; pendencias: string[]; comLogin: boolean }) {
  const [locutores, setLocutores] = useState<Locutor[] | null>(null);
  const [contagens, setContagens] = useState<Record<string, number>>({});
  const [creditos, setCreditos] = useState<Creditos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);

  const [busca, setBusca] = useState("");
  const [idioma, setIdioma] = useState("todos");
  const [sexo, setSexo] = useState("todos");
  const [aberta, setAberta] = useState<string | null>(null);

  const tocador = useTocador();

  const carregarLocutores = useCallback(async (forcar = false) => {
    setAtualizando(true);
    try {
      const d = await pegarJson<{ locutores: Locutor[]; contagens: Record<string, number> }>(`/api/locutores${forcar ? "?atualizar=1" : ""}`);
      setLocutores(d.locutores);
      setContagens(d.contagens);
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
      setLocutores((l) => l ?? []);
    } finally {
      setAtualizando(false);
    }
  }, []);

  const carregarCreditos = useCallback(async () => {
    try {
      setCreditos(await pegarJson<Creditos>("/api/creditos"));
    } catch {
      // O cartão de créditos só some; o erro principal aparece na lista.
    }
  }, []);

  useEffect(() => {
    // Primeira carga dos dados vindos do servidor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    carregarLocutores();
    carregarCreditos();
  }, [carregarLocutores, carregarCreditos]);

  const idiomas = useMemo(() => {
    const todos = new Set<string>();
    for (const l of locutores ?? []) for (const i of l.idiomas) todos.add(i);
    return [...todos].sort((a, b) => (a === PRIMEIRO_IDIOMA ? -1 : b === PRIMEIRO_IDIOMA ? 1 : a.localeCompare(b, "pt-BR")));
  }, [locutores]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (locutores ?? []).filter(
      (v) =>
        (idioma === "todos" || v.idiomas.includes(idioma)) &&
        (sexo === "todos" || v.sexo === sexo) &&
        (!q || `${v.nome} ${v.tons.join(" ")}`.toLowerCase().includes(q)),
    );
  }, [locutores, busca, idioma, sexo]);

  const vozAberta = locutores?.find((v) => v.id === aberta) ?? null;

  const aoGerar = useCallback(
    (l: Locucao) => {
      setContagens((c) => ({ ...c, [l.vozId]: (c[l.vozId] ?? 0) + 1 }));
      carregarCreditos();
    },
    [carregarCreditos],
  );

  const usadoPct = creditos && creditos.limite ? Math.min(100, (creditos.usados / creditos.limite) * 100) : 0;
  const minutos = creditos ? Math.floor(creditos.restantes / 900) : 0;

  return (
    <div>
      <header className="topo">
        <div className="marca">
          <span className="marca-icone"><IconeMicrofone /></span>
          <span>Videoimagem <span>Vozes</span></span>
        </div>
        <div className="usuario">
          <span>{usuario.nome}</span>
          <span className="usuario-avatar" aria-hidden="true">{usuario.nome.charAt(0).toUpperCase()}</span>
          {comLogin && (
            <form action="/auth/sair" method="post">
              <button className="sair" type="submit">Sair</button>
            </form>
          )}
        </div>
      </header>

      <main className="pagina">
        <div className="cabeca">
          <div className="cabeca-texto">
            <h1>Locutores</h1>
            <p>Ouça o demo, escolha a voz e gere a locução.</p>
          </div>
          {creditos && (
            <section className="creditos" aria-label="Créditos">
              <div className="creditos-linha">
                <strong>{numero(creditos.restantes)} créditos restantes</strong>
                {creditos.renovaEm && <span>renova em {diaMes(creditos.renovaEm)}</span>}
              </div>
              <div className="barra"><div style={{ width: `${usadoPct}%` }} /></div>
              <div className="creditos-rodape">
                {numero(creditos.usados)} de {numero(creditos.limite)} usados no mês · ≈ {numero(minutos)} min de locução no v4
              </div>
            </section>
          )}
        </div>

        {pendencias.length > 0 && (
          <div className="aviso" role="status">
            Falta configurar: {pendencias.map((p, i) => <span key={p}>{i > 0 && ", "}<code>{p}</code></span>)}. Veja o guia em <code>CONFIGURACAO.md</code>.
          </div>
        )}

        <div className="filtros">
          <div className="busca">
            <label htmlFor="busca" className="so-leitor">Buscar locutor</label>
            <IconeBusca />
            <input id="busca" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou entonação" />
          </div>
          <label htmlFor="idioma" className="so-leitor">Idioma</label>
          <select id="idioma" className="campo-select" value={idioma} onChange={(e) => setIdioma(e.target.value)}>
            <option value="todos">Todos os idiomas</option>
            {idiomas.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
          <div className="segmentos" role="group" aria-label="Sexo">
            {[["todos", "Todos"], ["Feminino", "Feminino"], ["Masculino", "Masculino"]].map(([valor, rotulo]) => (
              <button key={valor} type="button" aria-pressed={sexo === valor} onClick={() => setSexo(valor)}>{rotulo}</button>
            ))}
          </div>
          <span className="contagem">{locutores ? plural(filtrados.length, "locutor", "locutores") : ""}</span>
          <button type="button" className="botao-secundario empurra" onClick={() => carregarLocutores(true)} disabled={atualizando} title="Busca de novo as vozes da conta do ElevenLabs">
            {atualizando ? <span className="carregando" aria-hidden="true" /> : <IconeAtualizar />}Atualizar lista
          </button>
          <a className="botao-secundario" href="https://elevenlabs.io/app/voice-library" target="_blank" rel="noreferrer" title="Adicione a voz na conta do ElevenLabs. Depois clique em Atualizar lista.">
            <IconeMais />Adicionar locutor
          </a>
        </div>

        {erro && <div className="aviso" role="alert">{erro}</div>}

        {!locutores ? (
          <div className="vazio"><span className="carregando" aria-hidden="true" /> Carregando locutores…</div>
        ) : filtrados.length === 0 ? (
          <div className="vazio">{locutores.length === 0 ? "Nenhuma voz na conta do ElevenLabs ainda." : "Nenhum locutor com esses filtros."}</div>
        ) : (
          <div className="grade">
            {filtrados.map((v) => {
              const cor = corDaVoz(v.id);
              const chave = `demo:${v.id}`;
              const tocando = tocador.tocando === chave;
              return (
                <article key={v.id} className="cartao">
                  <div className="cartao-topo">
                    <span className="avatar" style={{ background: cor }} aria-hidden="true">{v.nome.charAt(0).toUpperCase()}</span>
                    <div style={{ minWidth: 0 }}>
                      <h2>{v.nome}</h2>
                      <div className="cartao-info">{v.sexo} · {v.idioma}</div>
                    </div>
                  </div>
                  <div className="tons">
                    {v.tons.map((t) => <span key={t} className="tom">{t}</span>)}
                  </div>
                  <button
                    type="button"
                    className="demo"
                    disabled={!v.previewUrl}
                    onClick={() => v.previewUrl && tocador.alternar(chave, v.previewUrl)}
                    aria-label={`${tocando ? "Pausar" : "Ouvir"} o demo de ${v.nome}`}
                  >
                    <span className="play" style={tocando ? { background: cor, color: "#111" } : undefined}>
                      {tocando ? <IconePausa /> : <IconePlay />}
                    </span>
                    <Onda cor={cor} progresso={tocando ? tocador.progresso : null} />
                    <span className="demo-tempo">{v.previewUrl ? duracao(tocador.duracoes[chave]) || "demo" : "sem demo"}</span>
                  </button>
                  <div className="cartao-pe">
                    <span>{contagemLocucoes(contagens[v.id] ?? 0)}</span>
                    <button type="button" className="botao-principal" onClick={() => { tocador.parar(); setAberta(v.id); }}>Gerar locução</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div className="nota">Demos: prévias do próprio ElevenLabs, por enquanto.</div>
      </main>

      {vozAberta && (
        <JanelaGeracao
          key={vozAberta.id}
          voz={vozAberta}
          cor={corDaVoz(vozAberta.id)}
          total={contagens[vozAberta.id] ?? 0}
          tocador={tocador}
          onFechar={() => { tocador.parar(); setAberta(null); }}
          onGerada={aoGerar}
        />
      )}
    </div>
  );
}
