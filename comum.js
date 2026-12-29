export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reais = (c) => `R$\u00a0${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
export const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const fone = (f) => f.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
export const norm = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export class Falha extends Error { constructor(c, http) { super(c.mensagem || 'Não deu certo.'); this.dados = c; this.http = http; } }
// Demonstração estática: só lê o catálogo. Nenhum pedido ou dado digitado sai do aparelho.
export async function api(caminho) {
  if (caminho !== '/api/cardapio') throw new Falha({ erro: 'demo', mensagem: 'Esta é uma demonstração: nenhum pedido foi enviado.' }, 400);
  const r = await fetch('./cardapio.json?v=202612291647', { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Falha({}, r.status);
  return r.json();
}
export function aoVivo() { return () => {}; }
let some;
export function toast(t, tipo = '') {
  const e = $('#toast'); e.textContent = t; e.className = `ver ${tipo}`; clearTimeout(some); some = setTimeout(() => { e.className = ''; }, 3800);
}
