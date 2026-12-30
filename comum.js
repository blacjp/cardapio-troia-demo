import { atender, escutar, Recusa } from './demo.js?v=202612301732';
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const reais = (c) => `R$\u00a0${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
export const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const fone = (f) => f.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
export const norm = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export class Falha extends Error { constructor(c, http) { super(c.mensagem || 'Não deu certo.'); this.dados = c; this.http = http; } }
// Demonstração: não existe servidor. Os pedidos ficam neste navegador, e o painel os enxerga na hora.
export async function api(caminho, corpo) {
  try { return await atender(caminho, corpo); } catch (e) { if (e instanceof Recusa) throw new Falha({ erro: e.codigo, mensagem: e.message, ...e.extra }, e.http); throw e; }
}
export function aoVivo(caminho, eventos, situacao = () => {}) { situacao(true); return escutar(caminho, eventos); }
let some;
export function toast(t, tipo = '') {
  const e = $('#toast'); e.textContent = t; e.className = `ver ${tipo}`; clearTimeout(some); some = setTimeout(() => { e.className = ''; }, 3800);
}
