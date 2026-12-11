// Formatação para a tela (português do Brasil).

const CORES = ["#F2A65A", "#7AA7FF", "#E58AC9", "#8FD3A6", "#C9B3FF", "#FFD166", "#5FD0E0", "#F28B82"];

export function corDaVoz(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return CORES[h % CORES.length];
}

export function numero(n: number): string {
  return n.toLocaleString("pt-BR");
}

export function duracao(seg: number | null | undefined): string {
  if (seg == null || !Number.isFinite(seg)) return "";
  const s = Math.max(0, Math.round(seg));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function diaMes(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}/${MESES[d.getMonth()]}`;
}

/** "agora", "hoje 14:32", "ontem 10:05" ou "04/dez". */
export function quando(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const seg = (agora.getTime() - d.getTime()) / 1000;
  if (seg < 60) return "agora";
  const hora = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  if (d.getTime() >= inicioHoje) return `hoje ${hora}`;
  if (d.getTime() >= inicioHoje - 86_400_000) return `ontem ${hora}`;
  return `${String(d.getDate()).padStart(2, "0")}/${MESES[d.getMonth()]}`;
}

export function plural(n: number, um: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? um : varios}`;
}

export function contagemLocucoes(n: number): string {
  return n === 0 ? "Nenhuma locução ainda" : plural(n, "locução", "locuções");
}
