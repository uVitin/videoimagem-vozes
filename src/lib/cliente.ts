// Pedidos do navegador para as rotas do app, com a mensagem de erro em português.

export async function pegarJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((corpo as { erro?: string }).erro ?? `Erro ${r.status}`);
  return corpo as T;
}

export async function enviarJson<T>(url: string, metodo: "POST" | "PATCH" | "DELETE", corpo?: unknown): Promise<T> {
  const r = await fetch(url, {
    method: metodo,
    headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const resposta = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((resposta as { erro?: string }).erro ?? `Erro ${r.status}`);
  return resposta as T;
}
