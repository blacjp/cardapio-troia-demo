// Loja de demonstração: cardápio e painel usam as mesmas regras e se falam dentro deste navegador. Nada sai do aparelho.
import { criarLoja, Recusa } from './regras.js?v=202612301732';
const CHAVE = 'troia-demo', PRAZO = 35, VALE = 12 * 3_600_000;
const canal = 'BroadcastChannel' in window ? new BroadcastChannel(CHAVE) : null, ouvintes = new Set();
const soltar = (tipo) => { for (const o of ouvintes) o[tipo]?.(); };
if (canal) canal.onmessage = (e) => soltar(e.data);
const avisar = (tipo) => { canal?.postMessage(tipo); setTimeout(() => soltar(tipo)); };

let lendo, memoria = null; // memoria: navegação privada, sem localStorage
const catalogo = () => (lendo ||= fetch('./cardapio.json?v=202612301732', { signal: AbortSignal.timeout(20_000) }).then((r) => { if (!r.ok) throw new Error(`cardápio ${r.status}`); return r.json(); }).catch((e) => { lendo = null; throw e; }));
const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || memoria; } catch { return memoria; } };
function guardar(L, d) {
  for (const p of L.pedidos) p.taxaAberta = p.tipo === 'entrega' && p.taxaAberta !== false && p.subtotal < d.loja.gratis; // a loja cobra pela distância; quem ganhou a entrega grátis não perde por uma troca
  memoria = { pedidos: L.pedidos.slice(-60), ...L.estado, falta: L.publico().falta, em: Date.now() };
  try { localStorage.setItem(CHAVE, JSON.stringify(memoria)); } catch { /* fica na memória */ }
}
// Toda ação relê o que está guardado: o celular e o painel podem mexer no mesmo pedido
function abrir(d) {
  let s = ler(), relogio = 0; if (s && s.em < Date.now() - VALE) s = null;
  const L = criarLoja({ catalogo: d, kits: d.kits, loja: { ...d.loja, prazoPadrao: PRAZO, alertaDonoMs: 60_000, esperaClienteMs: 90_000 }, falta: s?.falta, aberta: s?.aberta, numero: s?.numero ?? 140, agora: () => relogio || Date.now() });
  if (s) { L.pedidos.push(...s.pedidos); return L; }
  for (const e of EXEMPLOS) {
    const inicio = Date.now() - e.ha * 60_000, p = (relogio = inicio, L.criar(montar(L, e))).pedido, agir = (acao, min, mais) => { relogio = inicio + min * 60_000; L.acaoLoja(p.n, { acao, rev: p.rev, quem: 'Tróia', ...mais }); };
    agir('confirmar', 1, { minutos: PRAZO });
    p.itens.forEach((l, item) => { if (e.ate !== 'confirmado' || !item) agir('separar', 4, { item, v: l.v, separado: true }); });
    if (e.ate !== 'confirmado') agir('despachar', 9);
    if (e.ate === 'concluido') agir('concluir', 24);
  }
  relogio = 0; guardar(L, d); return L;
}
const EXEMPLOS = [
  { ha: 170, ate: 'concluido', nome: 'Marina', bairro: 'São Jorge', itens: [[1445, 1], [1430, 2]], pagamento: 'credito' },
  { ha: 140, ate: 'concluido', nome: 'Rafael', itens: [[1084, 1]], pagamento: 'pix' },
  { ha: 120, ate: 'concluido', nome: 'Bia', bairro: 'Laranjeiras', itens: [[1151, 1], [1195, 4]], pagamento: 'pix' },
  { ha: 85, ate: 'concluido', nome: 'Diego', bairro: 'Granada', itens: [[1436, 1], [1430, 3]], pagamento: 'dinheiro', troco: 15000 },
  { ha: 60, ate: 'concluido', nome: 'Carla', bairro: 'Shopping Park', itens: [[1428, 1], [1438, 1]], pagamento: 'debito' },
  { ha: 22, ate: 'saiu', nome: 'Thiago', bairro: 'São Jorge', itens: [[1122, 12]], pagamento: 'credito' },
  { ha: 9, ate: 'confirmado', nome: 'Júlia', bairro: 'Laranjeiras', itens: [[1445, 1], [1195, 3], [1430, 2]], pagamento: 'pix' },
];
const montar = (L, e) => ({
  chave: `exemplo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, nome: `${e.nome} (exemplo)`, fone: '34900000000', tipo: e.bairro ? 'entrega' : 'retirada', endereco: { rua: 'Rua de Exemplo', numero: '123', bairro: e.bairro, referencia: 'Portão azul' },
  itens: e.itens.map(([v, q]) => ({ v, q })), totalVisto: e.itens.reduce((s, [v, q]) => s + L.porVar.get(v).v.preco * q, 0), pagamento: e.pagamento, troco: e.troco ?? null, maior18: true, cascos: true,
});
const copia = (x) => structuredClone(x);

export async function atender(caminho, corpo) {
  const d = await catalogo(), L = abrir(d), fim = (tipo, r) => { guardar(L, d); avisar(tipo); return copia(r); };
  if (caminho === '/api/cardapio') return { ...copia(d), falta: L.publico().falta, loja: { ...d.loja, aberta: L.estado.aberta } };
  if (caminho === '/api/pedidos') {
    const antes = L.pedidos.find((p) => p.chave === corpo.chave); if (antes) return copia(L.paraCliente(antes));
    const { pedido } = L.criar(corpo); pedido.chave = corpo.chave; guardar(L, d);
    return fim('pedido', L.paraCliente(pedido));
  }
  if (caminho.startsWith('/api/pedidos/')) {
    const token = caminho.split('/').at(-1);
    return corpo ? fim('pedido', L.paraCliente(L.acaoCliente(token, corpo))) : copia(L.paraCliente(L.porToken(token)));
  }
  if (caminho === '/api/loja/eu' || caminho === '/api/loja/entrar') return { nome: 'Tróia', papel: 'dono', exemplos: true, chaveAviso: null };
  if (caminho === '/api/loja') return copia({ pedidos: L.pedidos, aberta: L.estado.aberta, agora: Date.now() });
  if (caminho === '/api/loja/exemplo') { L.criar(montar(L, EXEMPLOS[Math.floor(Math.random() * EXEMPLOS.length)])); return fim('pedido', { ok: true }); }
  if (caminho === '/api/loja/aberta') { L.estado.aberta = corpo.aberta; return fim('vitrine', { ok: true }); }
  if (caminho === '/api/loja/falta') { L.marcarFalta(corpo.id, corpo.falta); return fim('vitrine', { ok: true }); }
  if (caminho.startsWith('/api/loja/pedidos/')) {
    const p = L.acaoLoja(caminho.split('/').at(-1), corpo);
    if (p.troca && corpo.acao === 'propor' && p.cliente.nome.includes('(exemplo)')) setTimeout(() => responder(p.token), 6000); // cliente de mentira aceita sozinho
    return fim('pedido', p);
  }
  return { ok: true };
}
async function responder(token) { try { const p = await atender(`/api/pedidos/${token}`); if (p.troca) await atender(`/api/pedidos/${token}`, { acao: 'troca', aceita: !!p.troca.nova, rev: p.rev }); } catch { /* o pedido já mudou */ } }
let vigia;
export function escutar(caminho, eventos) {
  ouvintes.add(eventos); setTimeout(() => eventos.ola?.());
  if (caminho.startsWith('/api/loja')) vigia ||= setInterval(async () => { const d = await catalogo(), L = abrir(d); if (L.vigiar().length) { guardar(L, d); avisar('pedido'); } }, 2000);
  return () => ouvintes.delete(eventos);
}
export { Recusa };
