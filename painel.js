import { $, $$, esc, reais, hora, fone, api, aoVivo, toast, Falha } from './comum.js?v=202612301732';
import { arte } from './arte.js?v=202612301732';
import { criarBusca } from './busca.js?v=202612301732';
const noApp = () => true, iphone = () => false, instalar = async () => true, PASSOS = () => []; // a demonstração não se instala
const COLUNAS = [['novo', 'Novos', ['novo'], 'Nenhum pedido esperando. O som avisa quando chegar.'], ['confirmado', 'Separando', ['confirmado'], 'Nada para separar agora.'], ['saiu', 'Na rua ou no balcão', ['saiu', 'pronto'], 'Ninguém na rua.'], ['fim', 'Concluídos', ['concluido', 'cancelado'], 'Os pedidos do turno terminam aqui.']];
const PAG = { dinheiro: 'Dinheiro', pix: 'Pix, com comprovante', credito: 'Cartão de crédito', debito: 'Cartão de débito' };
const MOTIVOS = ['Fora da área de entrega', 'Produtos em falta', 'Loja muito cheia agora', 'Não conseguimos falar com você', 'Endereço incompleto'];
let pedidos = [], C, porVar = new Map(), buscar, eu = '', aba = 'novo', desvio = 0, somLigado = true, ctx, ocupado = false;
let g = null; // gaveta: { n, modo, prazo, item, q } ou { modo: 'falta', q }
const traco = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const MOTO = traco('M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'), BALCAO = traco('M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6');
const VAZIO = { novo: traco('M6 10a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4'), confirmado: traco('M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'), saiu: MOTO, fim: traco('M5 12.500l4.500 4.500L19 7.500') };
const agora = () => Date.now() + desvio;

// ---------- Som: repete até alguém abrir o pedido novo ----------
function tocar() {
  if (!ctx || !somLigado) return;
  const t = ctx.currentTime;
  [[0, 784], [0.16, 988], [0.32, 1319]].forEach(([d, f]) => {
    const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
    v.gain.setValueAtTime(0.0001, t + d); v.gain.exponentialRampToValueAtTime(0.5, t + d + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.4);
    o.connect(v).connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.45);
  });
}
const semVer = () => pedidos.filter((p) => p.etapa === 'novo' && !p.visto);
setInterval(() => { const n = semVer().length; if (eu && n) tocar(); document.title = n ? `(${n}) Pedido novo!` : 'Pedidos'; }, 2600);

// ---------- Quadro ----------
function tempo(p) {
  if (p.etapa === 'concluido') return '<span class="tempo">Feito</span>';
  if (p.etapa === 'cancelado') return '<span class="tempo a">Cancelado</span>';
  if (p.etapa === 'novo') { const m = Math.max(0, Math.floor((agora() - p.criado) / 60_000)); return `<span class="tempo ${m >= 3 ? 'a' : m >= 1 ? 'm' : ''}">${m ? `há ${m} min` : 'agora'}</span>`; }
  const r = Math.round((p.previsao - agora()) / 60_000);
  return `<span class="tempo ${r < 0 ? 'a' : r <= 10 ? 'm' : ''}">${r < 0 ? `atrasado ${-r} min` : `faltam ${r} min`}</span>`;
}
const alertas = (p) => `<span class="tags">${p.reverTroco ? '<span class="tag r">Combinar troco</span>' : ''}${p.troca ? '<span class="tag r">Cliente decidindo troca</span>' : ''}${p.alertaDono && p.etapa === 'novo' ? '<span class="tag r">Esperando há mais de 1 min</span>' : ''}${p.pago && receber(p) <= 0 ? '<span class="tag b">Já pago</span>' : p.tipo === 'entrega' && maquininha(p) ? '<span class="tag">Levar maquininha</span>' : ''}${p.maior18 ? '<span class="tag">Pedir documento</span>' : ''}${p.cascos ? `<span class="tag">${p.cascos} ${p.cascos === 1 ? 'casco' : 'cascos'}</span>` : ''}</span>`;
// Cartão vai na maquininha; no Pix, a loja pede o comprovante.
const receber = (p) => p.total - (p.pago || 0);
const maquininha = (p) => ['credito', 'debito'].includes(p.pagamento) && receber(p) > 0;
const taxaDe = (p) => (p.tipo !== 'entrega' ? 'Retirada' : p.taxaAberta ? 'Pela distância' : 'Grátis');
const maisTaxa = (p) => (p.taxaAberta && !p.pago ? ' + entrega' : '');
const pagamento = (p) => p.pago ? (receber(p) > 0 ? `Pix adiantado, falta ${reais(receber(p))}` : 'Pago por Pix adiantado') : `${PAG[p.pagamento]}${p.troco ? `, troco para ${reais(p.troco)}` : ''}`;
const onde = (p) => (p.tipo === 'entrega' ? `Entrega em ${p.endereco.bairro}` : 'Retira no balcão');
function comanda(p) {
  const fim = ['concluido', 'cancelado'].includes(p.etapa), seps = p.itens.filter((l) => l.separado).length;
  return `<button class="com${p.etapa === 'novo' && !p.visto ? ' toca' : ''}" data-n="${p.n}"><span class="l1"><span>Pedido ${p.n}</span>${tempo(p)}</span><span class="quem">${esc(p.cliente.nome)}</span><span class="onde">${p.tipo === 'entrega' ? MOTO : BALCAO}${esc(onde(p))}</span>${fim ? '' : `<span class="itens">${p.itens.slice(0, 4).map((l) => `<span><b>${l.q}x</b><span>${esc(l.nome)} <small>${esc(l.rotulo)}</small></span></span>`).join('')}${p.itens.length > 4 ? `<small>e mais ${p.itens.length - 4}</small>` : ''}</span>${alertas(p)}${p.etapa === 'confirmado' ? `<span class="barra"><i style="--p:${(seps / p.itens.length) * 100}%"></i>${seps} de ${p.itens.length} separados</span>` : ''}`}<span class="fecho"><span>${p.etapa === 'cancelado' ? (p.porCliente ? 'Cancelado pelo cliente' : esc(p.motivo)) : pagamento(p)}</span><b>${reais(p.total)}</b></span>${p.etapa === 'novo' ? '<span class="chama">Abrir pedido</span>' : ''}</button>`;
}
function pintar() {
  const rol = $$('.col>div').map((d) => d.scrollTop), foco = document.activeElement?.closest?.('.com')?.dataset.n;
  const lista = (etapas) => pedidos.filter((p) => etapas.includes(p.etapa)).sort((a, b) => (etapas[0] === 'concluido' ? b.n - a.n : (a.previsao || a.criado) - (b.previsao || b.criado)));
  $('#quadro').innerHTML = COLUNAS.map(([id, nome, et, vazio]) => { const l = lista(et); return `<section class="col ${id}${l.length ? ' tem' : ''}${aba === id ? ' s' : ''}"><h2>${nome}<span>${l.length}</span></h2><div>${l.map(comanda).join('') || `<p class="vz">${VAZIO[id]}${vazio}</p>`}</div></section>`; }).join('');
  $('#abas').innerHTML = COLUNAS.map(([id, nome, et]) => `<button data-aba="${id}" class="${aba === id ? 's' : ''}"${aba === id ? ' aria-current="true"' : ''}>${VAZIO[id]}<span>${id === 'saiu' ? 'Na rua' : nome}</span> <b>${lista(et).length || ''}</b></button>`).join('');
  $$('.col>div').forEach((d, i) => { d.scrollTop = rol[i] || 0; });
  if (foco && $('#camada').hidden) $(`.com[data-n="${foco}"]`)?.focus({ preventScroll: true });
  const feitos = pedidos.filter((p) => p.etapa === 'concluido');
  const vendido = feitos.reduce((s, p) => s + p.total, 0);
  $('#resumo').textContent = eu ? `${eu} no turno` : 'Tróia Bebidas';
  $('#numeros').innerHTML = [['Pedidos no turno', pedidos.length], ['Vendas concluídas', reais(vendido)], ['Valor médio', feitos.length ? reais(Math.round(vendido / feitos.length)) : '–']].map(([n, v]) => `<div><span>${n}</span><b>${v}</b></div>`).join('');
}

// ---------- Gaveta ----------
const p0 = () => pedidos.find((p) => p.n === g?.n);
function moldura(titulo, miolo, rodape = '', sob = '') {
  const c = $('#camada'), nova = c.hidden, rol = $('.mi', c)?.scrollTop || 0;
  c.innerHTML = `<div class="gav" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" tabindex="-1"${nova ? '' : ' style="animation:none"'}><header><h2>${esc(titulo)}${sob ? `<small>${esc(sob)}</small>` : ''}</h2>${g.n && !g.modo ? '<button class="leve" data-imprimir>Imprimir</button>' : ''}<button class="x" data-x aria-label="${g.modo && g.n ? 'Voltar' : 'Fechar'}">${g.modo && g.n ? '←' : '✕'}</button></header><div class="mi">${miolo}</div>${rodape ? `<footer>${rodape}</footer>` : ''}</div>`;
  c.hidden = false; if (nova) $('.gav').focus(); else $('.mi', c).scrollTop = rol;
}
const acharProdutos = (q, padrao) => (q.trim() ? buscar(q).achados : padrao).slice(0, 30);
function pintarGaveta() {
  if (!g) { $('#camada').hidden = true; $('#camada').innerHTML = ''; return; }
  if (g.modo === 'falta') {
    const padrao = [...C.produtos.filter((p) => C.falta.includes(p.id)), ...C.produtos.filter((p) => !C.falta.includes(p.id))];
    moldura('Produtos em falta', `<p class="c">Some da venda na hora, para todos os clientes.</p><input class="bu" id="gq" type="search" placeholder="Buscar produto" aria-label="Buscar produto" value="${esc(g.q)}"><div class="lista" id="gl">${acharProdutos(g.q, padrao).map((p) => `<div class="lin${C.falta.includes(p.id) ? ' fora' : ''}">${arte(p)}<span><b>${esc(p.nome)}</b><small>${C.falta.includes(p.id) ? 'Fora da venda' : esc(p.vars.map((v) => v.rotulo).join(', '))}</small></span><button class="leve" data-falta="${esc(p.id)}">${C.falta.includes(p.id) ? 'Voltar a vender' : 'Marcar em falta'}</button></div>`).join('')}</div>`);
    return;
  }
  const p = p0(); if (!p) { g = null; return pintarGaveta(); }
  if (g.modo === 'trocar') {
    const l = p.itens[g.item]; if (!l || p.troca) { g.modo = null; return pintarGaveta(); }
    const { p: tirado, v: era } = porVar.get(l.v), padrao = C.produtos.filter((x) => x.sec === tirado.sec);
    // Primeiro o mesmo tamanho (caixa por caixa), depois o preço mais perto
    const longe = ([, v]) => (v.un === era.un ? 0 : 1e6) + Math.abs(v.preco - l.preco);
    const serve = (x) => !x.gelo && !C.falta.includes(x.id) && x.id !== l.produto && (!x.casco || p.cascos) && (!x.alcool || p.maior18);
    moldura('Sugerir troca', `<p>No lugar de <b>${l.q}x ${esc(l.nome)} ${esc(l.rotulo)}</b> (${reais(l.preco)} cada). O cliente responde na tela dele.</p><input class="bu" id="gq" type="search" placeholder="Buscar outro produto" aria-label="Buscar outro produto" value="${esc(g.q)}"><div class="lista" id="gl">${acharProdutos(g.q, padrao).filter(serve).flatMap((x) => x.vars.map((v) => [x, v])).sort((a, b) => longe(a) - longe(b)).map(([pr, v]) => `<button data-propor="${v.id}">${arte(pr)}<span><b>${esc(pr.nome)}</b><small>${esc(v.rotulo)}</small></span><b>${reais(v.preco)}</b></button>`).join('') || '<p class="c">Nada encontrado.</p>'}</div>`, '<button class="leve p" style="min-height:50px" data-propor="0">Não tem substituto, só avisar</button>');
    return;
  }
  if (g.modo === 'cancelar') return moldura(p.etapa === 'novo' ? 'Recusar pedido' : 'Cancelar pedido', `<p>O cliente vê o motivo na hora.</p><div class="lista">${MOTIVOS.map((m) => `<button data-motivo="${esc(m)}"><span>${m}</span></button>`).join('')}</div>`);
  const seps = p.itens.filter((l) => l.separado).length, sep = p.etapa === 'confirmado';
  const rod = p.etapa === 'novo' ? `<div class="pz" role="group" aria-label="Prazo">${[20, 35, 45, 60].map((m) => `<button data-prazo="${m}" class="${g.prazo === m ? 's' : ''}" aria-pressed="${g.prazo === m}">${m} min</button>`).join('')}</div><button class="b1" data-acao="confirmar">Confirmar, prazo de ${g.prazo} min</button><button class="leve p" data-modo="cancelar">Recusar</button>`
    : sep ? `<button class="b1" data-acao="despachar"${p.troca || seps < p.itens.length ? ' disabled' : ''}>${p.troca ? 'Esperando o cliente responder' : seps < p.itens.length ? `Separados ${seps} de ${p.itens.length}` : p.tipo === 'entrega' ? 'Saiu para entrega' : 'Pronto para retirar'}</button><button class="leve p" data-modo="cancelar">Cancelar pedido</button>`
    : ['saiu', 'pronto'].includes(p.etapa) ? `<button class="b1" data-acao="concluir">${p.tipo === 'entrega' ? 'Entregue' : 'Cliente retirou'}</button><button class="leve p" data-modo="cancelar">Cancelar pedido</button>` : '';
  moldura(p.cliente.nome, `${p.etapa === 'cancelado' ? `<p class="av r">${p.porCliente ? 'Cancelado pelo cliente' : esc(p.motivo)}</p>` : ''}${p.troca ? `<p class="av">Esperando o cliente: ${p.troca.nova ? `${esc(p.troca.nova.nome)} no lugar de ` : 'seguir sem '}${esc(p.itens[p.troca.item].nome)}.</p>` : ''}${p.reverTroco ? '<p class="av r">O total mudou: combine o troco com o cliente.</p>' : ''}
    <section class="bl"><h3>${sep ? 'Marque o que já separou' : 'Itens'}</h3>${p.itens.map((l, i) => `<div class="it${l.separado ? ' ok' : ''}"><label>${sep ? `<input type="checkbox" data-sep="${i}"${l.separado ? ' checked' : ''}>` : ''}<span class="q">${l.q}x</span><span><b>${esc(l.nome)}</b> ${esc(l.rotulo)}${l.escolha ? `<small>${esc(l.escolha)}</small>` : ''}${l.obs ? `<small><b>Obs.: ${esc(l.obs)}</b></small>` : ''}</span></label>${['novo', 'confirmado'].includes(p.etapa) && !p.troca && !l.separado ? `<button class="leve" data-trocar="${i}">Não tem</button>` : ''}</div>`).join('')}
    <div class="so"><span>Produtos</span><span>${reais(p.subtotal)}</span><span>Entrega</span><span>${taxaDe(p)}</span><b>Total</b><b>${reais(p.total)}</b></div></section>
    <section class="bl"><h3>Pagamento</h3>${p.etapa === 'cancelado' ? (p.pago ? `<p class="av r">O cliente já pagou ${reais(p.pago)}: devolva o Pix.</p>` : '<p>Nada a cobrar.</p>') : p.pago && receber(p) <= 0 ? `<p class="av b">Já pago por Pix. Não cobrar na ${p.tipo}.</p>${receber(p) < 0 ? `<p class="av r">O total diminuiu: devolver ${reais(-receber(p))}.</p>` : ''}` : `<p class="cobra">${p.etapa === 'concluido' ? 'Recebido' : `Cobrar na ${p.tipo}:`} ${reais(receber(p))}${maisTaxa(p)}</p><p>${pagamento(p)}${p.tipo === 'entrega' && maquininha(p) ? '. Levar maquininha.' : ''}</p>`}${['novo', 'confirmado', 'saiu', 'pronto'].includes(p.etapa) && !p.troca ? `<button class="leve" data-pago="${p.pago ? 0 : 1}">${p.pago ? 'Desfazer: ainda não pagou' : 'Cliente já pagou por Pix'}</button>` : ''}${p.troco ? `<div class="so"><span>Levar de troco</span><b>${reais(p.troco - p.total)}</b></div>` : ''}</section>
    <section class="bl"><h3>${p.tipo === 'entrega' ? 'Entregar em' : 'Retirada no balcão'}</h3>${p.tipo === 'entrega' ? `<p>${esc(`${p.endereco.rua}, ${p.endereco.numero}${p.endereco.complemento ? `, ${p.endereco.complemento}` : ''}`)}<br><b>${esc(p.endereco.bairro)}</b></p>${p.endereco.referencia ? `<p class="c">${esc(p.endereco.referencia)}</p>` : ''}` : ''}<p>${esc(fone(p.cliente.fone))}</p>${p.maior18 ? `<p class="av">Tem bebida alcoólica: pedir documento na ${p.tipo}.</p>` : ''}${p.cascos ? `<p class="av">Recolher ${p.cascos} ${p.cascos === 1 ? 'casco vazio' : 'cascos vazios'}.</p>` : ''}</section>
    <section class="bl"><h3>Histórico</h3><div class="hist">${p.historico.map((h) => `<p><span>${hora(h.em)}</span><span>${esc(h.o)}</span></p>`).join('')}</div></section>`, rod, `Pedido ${p.n} · ${hora(p.criado)}${p.quem ? ` · com ${p.quem}` : ''}`);
}
async function agir(corpo, n = g?.n) {
  const p = pedidos.find((x) => x.n === n); if (!p || (ocupado && corpo.acao !== 'separar')) return false;
  ocupado = true;
  try {
    const novo = await api(`/api/loja/pedidos/${n}`, { ...corpo, quem: eu, rev: p.rev });
    por(novo); return true;
  } catch (e) { toast(e instanceof Falha ? e.message : 'Sem conexão: a ação não foi feita. Tente de novo.', 'ruim'); await buscarTudo(); return false; } finally { ocupado = false; pintar(); pintarGaveta(); }
}
function por(novo) { const i = pedidos.findIndex((x) => x.n === novo.n); if (i < 0) pedidos.push(novo); else if (novo.rev >= pedidos[i].rev) pedidos[i] = novo; }

const notificados = new Set(); let primeira = true;
async function buscarTudo() {
  let r; try { r = await api('/api/loja'); } catch (e) { if (e instanceof Falha && e.http === 401 && $('#inicio').hidden) { eu = ''; g = null; pintarGaveta(); telaEntrada(null); } return; }
  desvio = r.agora - Date.now(); pedidos = r.pedidos;
  const b = $('#aberta'); b.setAttribute('aria-pressed', r.aberta); b.textContent = r.aberta ? 'Loja aberta' : 'Pedidos pausados';
  for (const p of semVer()) if (!notificados.has(p.n)) {
    notificados.add(p.n);
    if (!primeira && eu) { tocar(); if (document.hidden && !comAviso && 'Notification' in window && Notification.permission === 'granted') navigator.serviceWorker?.ready.then((r) => r.showNotification(`Pedido novo: ${p.n}`, { body: `${p.itens.length} itens, ${reais(p.total)}`, tag: `pedido-${p.n}`, icon: './logo.png?v=202612301732', data: p.n })).catch(() => {}); }
  }
  primeira = false;
  pintar(); if (g?.n && !g.modo) pintarGaveta();
  imprimirNovos();
}
async function buscarVitrine() { C = await api('/api/cardapio'); porVar = new Map(C.produtos.flatMap((p) => p.vars.map((v) => [v.id, { p, v }]))); buscar ||= criarBusca(C.produtos, C.secoes); }

// ---------- Eventos ----------
function imprimir(p, atualizada = false) {
  const rec = receber(p), cobra = rec <= 0 ? `<p class="g">JÁ PAGO POR PIX</p><p class="g">NÃO COBRAR</p>${rec < 0 ? `<p>DEVOLVER ${reais(-rec)}</p>` : ''}` : `<p>COBRAR NA ${p.tipo === 'entrega' ? 'ENTREGA' : 'RETIRADA'}</p><h1>${reais(rec)}${maisTaxa(p)}</h1><p class="g">${PAG[p.pagamento].toUpperCase()}</p>${p.troco ? `<p class="g">TROCO P/ ${reais(p.troco)}: LEVAR ${reais(p.troco - p.total)}</p>` : ''}${p.reverTroco ? '<p class="g">COMBINAR TROCO</p>' : ''}${p.tipo === 'entrega' && maquininha(p) ? '<p class="g">LEVAR MAQUININHA</p>' : ''}`;
  $('#papel').innerHTML = `<h1>PEDIDO ${p.n}</h1>${atualizada ? '<p class="g">ATUALIZADO: JOGUE FORA O ANTERIOR</p>' : ''}<p class="g">${p.tipo === 'entrega' ? 'ENTREGA' : 'RETIRADA'} · ${esc(p.cliente.nome)}</p><p>${hora(p.criado)} · ${esc(fone(p.cliente.fone))}</p><hr>${p.itens.map((l) => `<p class="g">[ ] ${l.q}x ${esc(l.nome)}</p><p>${esc([l.rotulo, l.escolha, l.obs && `OBS: ${l.obs}`].filter(Boolean).join(' · '))}</p>`).join('')}<hr>${p.tipo === 'entrega' ? `<p class="g">${esc([`${p.endereco.rua}, ${p.endereco.numero}`, p.endereco.complemento].filter(Boolean).join(', '))}</p><p class="g">${esc(p.endereco.bairro)}</p>${p.endereco.referencia ? `<p>${esc(p.endereco.referencia)}</p>` : ''}<hr>` : ''}<p>Produtos ${reais(p.subtotal)}</p>${p.tipo === 'entrega' ? `<p>Entrega: ${taxaDe(p)}</p>` : ''}<p class="g">TOTAL ${reais(p.total)}</p><div class="cx">${cobra}</div>${p.maior18 ? '<p class="g">PEDIR DOCUMENTO 18+</p>' : ''}${p.cascos ? `<p class="g">RECOLHER ${p.cascos} CASCO(S)</p>` : ''}`;
  print();
}
// Impressão automática: escolha de cada computador. O que já saiu fica anotado aqui para recarregar a tela não repetir papel.
// Se itens, total ou pagamento mudarem antes de sair, imprime de novo com o aviso de atualizado.
let autoImprime = localStorage.getItem('troia:impressao') === '1';
const lerImpressos = () => { try { return JSON.parse(localStorage.getItem('troia:impressos')) || {}; } catch { return {}; } };
const anotar = (m) => localStorage.setItem('troia:impressos', JSON.stringify(Object.fromEntries(Object.entries(m).slice(-300))));
const idPapel = (p) => `${p.criado}-${p.n}`, versaoPapel = (p) => `${p.itens.map((l) => `${l.v}x${l.q}`).join()}|${p.total}|${p.pago || 0}`;
function ligarImpressao(sim) {
  autoImprime = sim; localStorage.setItem('troia:impressao', sim ? '1' : '0');
  if (sim) { const m = lerImpressos(); for (const p of pedidos) m[idPapel(p)] = versaoPapel(p); anotar(m); } // só os próximos
  pintarImpressao();
}
function pintarImpressao() { const b = $('#imprime'); b.setAttribute('aria-pressed', autoImprime); b.title = $('span', b).textContent = autoImprime ? 'Impressão automática' : 'Impressão desligada'; }
let imprimindo = Promise.resolve();
function imprimirNovos() {
  if (!autoImprime) return;
  const rodar = () => {
    for (const p of [...pedidos].sort((a, b) => a.n - b.n)) {
      const m = lerImpressos(), k = idPapel(p), antes = m[k], v = versaoPapel(p);
      if (antes === v || !(p.etapa === 'novo' || (p.etapa === 'confirmado' && antes))) continue;
      delete m[k]; m[k] = v; anotar(m); imprimir(p, !!antes);
    }
  };
  // A trava evita papel dobrado quando o painel está aberto em duas abas
  imprimindo = imprimindo.then(() => (navigator.locks ? navigator.locks.request('troia-papel', rodar) : rodar())).catch(console.error);
}
if (new URLSearchParams(location.search).get('imprimir') === '1') { autoImprime = true; localStorage.setItem('troia:impressao', '1'); }
pintarImpressao();
const CERTO = { confirmar: 'Confirmado. O cliente já viu.', despachar: 'Pronto! O cliente foi avisado na tela.', concluir: 'Pedido concluído.' };
document.addEventListener('click', async (ev) => {
  { const m = $('#acoes'), abrir = !!ev.target.closest('#instalar2') || (!!ev.target.closest('#mais') && !m.classList.contains('ver')); m.classList.toggle('ver', abrir); $('#mais').setAttribute('aria-expanded', abrir); }
  if (ev.target.id === 'camada') { g = null; return pintarGaveta(); }
  const b = ev.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.n) { g = { n: Number(d.n), prazo: 35, q: '' }; pintarGaveta(); if (!p0().visto) agir({ acao: 'ver' }); }
  else if (d.aba) { aba = d.aba; pintar(); }
  else if ('x' in d) { if (g.modo && g.n) { g.modo = null; g.q = ''; } else g = null; pintarGaveta(); }
  else if (d.prazo) { g.prazo = Number(d.prazo); pintarGaveta(); }
  else if (d.modo) { g.modo = d.modo; pintarGaveta(); }
  else if (d.trocar) { g.modo = 'trocar'; g.item = Number(d.trocar); g.q = ''; pintarGaveta(); }
  else if (d.propor) { if (await agir({ acao: 'propor', item: g.item, v: Number(d.propor) || null })) { g.modo = null; pintarGaveta(); toast('Enviado. A resposta do cliente aparece aqui.'); } }
  else if (d.motivo) { if (await agir({ acao: 'cancelar', motivo: d.motivo })) { g = null; pintarGaveta(); toast('Pedido cancelado e cliente avisado na tela.'); } }
  else if (d.acao) { b.disabled = true; if (await agir({ acao: d.acao, minutos: g.prazo })) { toast(CERTO[d.acao]); if (d.acao !== 'confirmar') { g = null; pintarGaveta(); } } }
  else if (d.falta) { const f = !C.falta.includes(d.falta); try { await api('/api/loja/falta', { id: d.falta, falta: f }); await buscarVitrine(); pintarGaveta(); toast(f ? 'Saiu da venda agora.' : 'Voltou à venda.'); } catch (e) { toast(e.message, 'ruim'); } }
  else if (d.pago) { const s = d.pago === '1'; if (await agir({ acao: 'pago', pago: s })) toast(s ? 'Marcado como pago. O entregador não cobra.' : 'Voltou a ser cobrado na entrega.'); }
  else if ('imprimir' in d) imprimir(p0());
  else if (b.id === 'imprime') { ligarImpressao(!autoImprime); toast(autoImprime ? 'Cada pedido novo sai sozinho na impressora deste computador.' : 'Os pedidos não saem mais sozinhos na impressora.'); }
  else if (b.id === 'produtos') { g = { modo: 'falta', q: '' }; pintarGaveta(); }
  else if (b.id === 'sair') sairDaqui();
  else if (b.id === 'avisos') trocarAviso();
  else if (b.id === 'exemplo') { try { await api('/api/loja/exemplo', {}); } catch (e) { toast(e.message, 'ruim'); } }
  else if (b.id === 'som') { somLigado = !somLigado; b.setAttribute('aria-pressed', somLigado); b.title = $('span', b).textContent = somLigado ? 'Som ligado' : 'Som desligado'; if (somLigado) tocar(); }
  else if (b.id === 'aberta') { const abrir = b.getAttribute('aria-pressed') !== 'true'; try { await api('/api/loja/aberta', { aberta: abrir }); toast(abrir ? 'A loja voltou a receber pedidos.' : 'Pausado. O cliente continua vendo o cardápio.'); } catch { toast('Sem conexão: nada mudou.', 'ruim'); } buscarTudo(); }
});
document.addEventListener('change', (ev) => { const i = ev.target.dataset?.sep; if (i !== undefined) { const p = p0(); agir({ acao: 'separar', item: Number(i), v: p.itens[i].v, separado: ev.target.checked }).then(() => $(`[data-sep="${i}"]`)?.focus({ preventScroll: true })); } });
document.addEventListener('input', (ev) => { if (ev.target.id === 'gq') { g.q = ev.target.value; pintarGaveta(); const n = $('#gq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } });
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') { $('#acoes').classList.remove('ver'); $('#mais').setAttribute('aria-expanded', false); }
  if (!g) return;
  if (ev.key === 'Escape') { if (g.modo && g.n) g.modo = null; else g = null; return pintarGaveta(); }
  if (ev.key !== 'Tab') return;
  const f = $$('button:not([disabled]),input', $('#camada')); if (!f.length) return;
  if (ev.shiftKey && [f[0], $('.gav')].includes(document.activeElement)) { ev.preventDefault(); f.at(-1).focus(); } else if (!ev.shiftKey && document.activeElement === f.at(-1)) { ev.preventDefault(); f[0].focus(); }
});
// ---------- Entrada ----------
// A sessão fica guardada no navegador. Ao reabrir, o painel já recebe e imprime; o toque em "Começar" só libera o som.
let dentro = null, ligado = false;
// ---------- Avisos com o app fechado ----------
let comAviso = false;
const podeAviso = () => !!dentro?.chaveAviso && 'serviceWorker' in navigator && 'PushManager' in window;
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
function pintarAviso() { const b = $('#avisos'); b.hidden = !podeAviso() && !(iphone() && !noApp() && dentro?.chaveAviso); b.setAttribute('aria-pressed', comAviso); b.title = $('span', b).textContent = comAviso ? 'Avisos ligados' : 'Ativar avisos'; }
async function conferirAviso() { // reabrir o app religa o aviso à sessão de agora
  comAviso = false;
  if (podeAviso() && Notification.permission === 'granted') try { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await api('/api/loja/avisos', s.toJSON()); comAviso = true; } } catch { /* fica como desligado */ }
  pintarAviso();
}
async function trocarAviso() {
  if (!podeAviso()) return toast('No iPhone, instale o app primeiro: Compartilhar e “Adicionar à Tela de Início”.');
  try {
    if (!comAviso && (await Notification.requestPermission()) !== 'granted') return toast('Os avisos estão bloqueados. Libere nas configurações do navegador.', 'ruim');
    const r = await navigator.serviceWorker.ready, s = await r.pushManager.getSubscription();
    if (comAviso) { await api('/api/loja/avisos', { remover: s.endpoint }); await s.unsubscribe(); comAviso = false; toast('Avisos desligados neste aparelho.'); } else {
      await api('/api/loja/avisos', (s || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(dentro.chaveAviso) })).toJSON());
      comAviso = true; toast('Pronto. Pedido novo avisa aqui mesmo com o app fechado.');
    }
  } catch (e) { toast(e instanceof Falha ? e.message : 'Não deu para ligar os avisos agora.', 'ruim'); }
  pintarAviso();
}
const abrirPedido = (n) => { if (!eu || !pedidos.some((p) => p.n === n)) return; g = { n, prazo: 35, q: '' }; pintarGaveta(); if (!p0().visto) agir({ acao: 'ver' }); };
navigator.serviceWorker?.addEventListener('message', async (e) => { if (e.data?.abrir) { await buscarTudo(); abrirPedido(Number(e.data.abrir)); } });
function telaEntrada(sessao) {
  dentro = sessao; $('#inicio').hidden = false; $('#campos').hidden = !!sessao; $('#outro').hidden = !sessao; $('#errologin').hidden = true;
  $$('#campos input').forEach((e) => { e.disabled = !!sessao; });
  $('#inicio h2').textContent = sessao ? `Olá, ${sessao.nome}` : 'Entrar no painel'; $('#inicio .b1').textContent = sessao ? 'Começar' : 'Entrar';
  $(sessao ? '#inicio .b1' : '#usuario').focus();
}
async function ligar(sessao) {
  dentro = sessao; $('#exemplo').hidden = !sessao.exemplos; conferirAviso();
  if (ligado) return buscarTudo();
  ligado = true;
  await buscarVitrine().catch(() => {});
  await buscarTudo();
  aoVivo('/api/loja/eventos', { ola: buscarTudo, pedido: buscarTudo, vitrine: async () => { await buscarVitrine().catch(() => {}); buscarTudo(); if (g?.modo === 'falta') pintarGaveta(); } }, (ok) => { $('#caiu').hidden = ok; });
}
$('#inicio form').addEventListener('submit', async (ev) => {
  ev.preventDefault(); const b = $('#inicio .b1'), erro = $('#errologin'); if (b.disabled) return;
  ctx ||= new AudioContext(); ctx.resume(); // precisa ser no toque, antes de esperar a resposta
  b.disabled = true; erro.hidden = true;
  try {
    await ligar(dentro || await api('/api/loja/entrar', { usuario: $('#usuario').value, senha: $('#senha').value }));
    $('#senha').value = ''; eu = dentro.nome; tocar();
    $('#inicio').hidden = true; pintar();
    if (/^#\d+$/.test(location.hash)) { abrirPedido(Number(location.hash.slice(1))); history.replaceState(null, '', location.pathname); }
    navigator.wakeLock?.request('screen').catch(() => {}); // mantém a tela do balcão acesa
  } catch (e) { erro.textContent = e instanceof Falha ? e.message : 'Sem conexão. Tente de novo.'; erro.hidden = false; } finally { b.disabled = false; }
});
const sairDaqui = async () => { try { await api('/api/loja/sair', {}); } catch { toast('Sem conexão: você continua dentro.', 'ruim'); return; } location.reload(); };
$('#outro').addEventListener('click', sairDaqui);
for (const [botao, lista] of [['#instalar', '#passos'], ['#instalar2', '#passos2']]) {
  $(botao).hidden = noApp();
  $(botao).addEventListener('click', async () => { if (await instalar()) return; $(lista).innerHTML = PASSOS().map((x) => `<li>${x}</li>`).join(''); $(lista).hidden = false; });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && eu) { navigator.wakeLock?.request('screen').catch(() => {}); buscarTudo(); } });
setInterval(() => { if (!document.hidden) pintar(); }, 20_000);
try { const s = await api('/api/loja/eu'); telaEntrada(s); await ligar(s); } catch { telaEntrada(null); }
