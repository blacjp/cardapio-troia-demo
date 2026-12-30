import { $, $$, esc, reais, hora, fone, api, aoVivo, toast, Falha } from './comum.js?v=202612301732';
import { arte } from './arte.js?v=202612301732';
import { criarBusca } from './busca.js?v=202612301732';
import { icone, luz, RECORTES } from './icones.js?v=202612301732';
$('#defs').innerHTML = RECORTES;

// ---------- Estado ----------
const guardar = (k, v) => { try { localStorage.setItem(`troia:${k}`, JSON.stringify(v)); } catch { /* navegação privada */ } };
const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(`troia:${k}`)) ?? p; } catch { return p; } };
let C, buscar, falta = new Set();
const porId = new Map(), porVar = new Map();
let sacola = ler('sacola', []);
let perfil = ler('perfil', { tipo: 'entrega' });
let cascosOk = ler('cascos', false);
let ultimo = ler('ultimo', null); // { token, itens, fim }
let envio = ler('envio', null);   // { chave, assinatura }: mesma tentativa = mesma chave
let pararPedido, pedido, enviando = false;

const chaveItem = (i) => `${i.v}|${JSON.stringify(i.gelo ?? '')}|${i.obs || ''}`;
const produtoDe = (v) => porVar.get(v)?.p;
const precoDe = (v) => porVar.get(v)?.v.preco || 0;
const disponiveis = () => sacola.filter((i) => !falta.has(produtoDe(i.v).id));
const subtotal = () => disponiveis().reduce((s, i) => s + precoDe(i.v) * i.q, 0);
const unidades = () => sacola.reduce((s, i) => s + i.q, 0);
// A loja calcula a taxa pela distância: aqui só avisamos, sem inventar valor
const taxa = () => 0;
const textoEntrega = () => (perfil.tipo === 'retirada' ? 'Sem taxa' : subtotal() >= C.loja.gratis ? 'Grátis' : 'Pelo endereço');
const qtdDe = (v) => sacola.filter((i) => i.v === v).reduce((s, i) => s + i.q, 0);

function salvarSacola() { guardar('sacola', sacola); pintarRodape(); atualizarCards(); }
function por(item) {
  const e = sacola.find((i) => chaveItem(i) === chaveItem(item));
  if (e) e.q = Math.min(99, e.q + item.q); else sacola.push(item);
  navigator.vibrate?.(12);
  salvarSacola();
}
function tirar(v) {
  const i = sacola.findLastIndex((x) => x.v === v);
  if (i < 0) return;
  if (--sacola[i].q <= 0) sacola.splice(i, 1);
  salvarSacola();
}

// ---------- Vitrine ----------
const escolhe = (p) => p.abre || p.opcoes; // tem sabor ou opção obrigatória
const precisaAbrir = (p) => escolhe(p) || (p.casco && !cascosOk);
// Quanto sai cada unidade no pack, só quando compensa de verdade
function economia(p) {
  const um = p.vars.find((v) => v.un === 1), pack = p.vars.find((v) => v.un > 1);
  if (!um || !pack || pack.preco / pack.un >= um.preco) return null;
  if (um.preco * pack.un - pack.preco < 200) return null; // economia pequena demais para virar destaque
  return { pack, cada: Math.ceil(pack.preco / pack.un), poupa: um.preco * pack.un - pack.preco };
}
function peCard(p) {
  if (falta.has(p.id)) return '<span class="preco">Em falta</span>';
  const v = p.vars[0], q = qtdDe(v.id);
  return q && !escolhe(p)
    ? `<span class="preco">${antes(v)}${reais(v.preco)}</span><div class="conta"><button data-menos="${v.id}" aria-label="Tirar um ${esc(p.nome)}">−</button><span>${q}</span><button data-mais="${esc(p.id)}" aria-label="Adicionar mais um ${esc(p.nome)}">+</button></div>`
    : `<button class="mais" data-mais="${esc(p.id)}" aria-label="Adicionar ${esc(p.nome)}, ${esc(v.rotulo)}, ${reais(v.preco)}"><span class="preco">${antes(v)}${reais(v.preco)}</span><i${escolhe(p) ? ' class="escolher"' : ''}>${escolhe(p) ? 'Escolher' : '+'}</i></button>`;
}
const desconto = (v) => (v.de ? Math.round((1 - v.preco / v.de) * 100) : 0);
const antes = (v) => (v.de ? `<s>${reais(v.de)}</s>` : '');
function card(p) {
  const e = economia(p);
  const linha = p.itens ? `Vem com ${p.itens.length} itens` : p.abre ? [p.obs, `${p.vars.length} opções`].filter(Boolean).join(' · ') : e ? `${p.vars[0].rotulo} · ${e.pack.rotulo.toLowerCase()} ${reais(e.pack.preco)}` : p.vars.length > 1 ? p.vars.map((v) => v.rotulo).join(' · ') : [p.vars[0].rotulo === 'Unidade' ? '' : p.vars[0].rotulo, p.obs].filter(Boolean).join(' · ') || 'Unidade';
  return `<article class="card${falta.has(p.id) ? ' esgotado' : ''}" data-id="${esc(p.id)}" style="${luz(p.sec)}"><button class="abre" data-abrir="${esc(p.id)}"><span class="tela">${arte(p)}${p.casco ? '<span class="selo casco">Troca de casco</span>' : desconto(p.vars[0]) ? `<span class="selo oferta">-${desconto(p.vars[0])}%</span>` : e ? `<span class="selo">Caixa poupa ${reais(e.poupa).replace(',00', '')}</span>` : ''}</span><span class="rot"><b>${esc(p.nome)}</b><small>${esc(linha)}</small>${p.itens ? `<span class="vem">${p.itens.map((x) => `<span>${esc(x)}</span>`).join('')}</span>` : ''}</span></button><div class="pe">${peCard(p)}</div></article>`;
}
// Mais vendidos: mesma lista e ordem do cardápio da loja. Pode apontar para a caixa, e não só para a unidade.
function vendido(k) {
  const { p, v } = porVar.get(k.vars[0]), fora = falta.has(p.id), off = desconto(v);
  return `<article class="vend${fora ? ' esgotado' : ''}"><button class="abre" data-ver="${esc(k.id)}"><span class="rot"><b>${esc(k.nome)}</b>${k.texto ? `<small>${esc(k.texto)}</small>` : ''}<span class="preco">${fora ? 'Em falta' : reais(v.preco)}</span>${off ? `<span class="off"><i>-${off}%</i> <s>${reais(v.de)}</s></span>` : ''}</span><span class="foto">${arte(p)}</span></button>${fora ? '' : `<button class="pega" data-kit="${esc(k.id)}" aria-label="${escolhe(p) ? 'Escolher opção de' : 'Adicionar'} ${esc(k.nome)}">+</button>`}</article>`;
}
function atualizarCards() {
  if (!C) return;
  for (const c of $$('.card')) {
    const p = porId.get(c.dataset.id), pe = $('.pe', c), novo = peCard(p);
    c.classList.toggle('esgotado', falta.has(p.id));
    if (pe._h !== novo) {
      const foco = pe.contains(document.activeElement);
      pe.innerHTML = pe._h = novo;
      if (foco) $('[data-mais]', pe)?.focus();
    }
  }
}
function pintarCasa() {
  const q = $('#q').value.trim();
  if (q) return pintarBusca(q);
  $('#chips').hidden = false;
  const repetir = ultimo?.itens?.filter((i) => porVar.has(i.v)) || [];
  $('#casa').innerHTML = `${repetir.length ? `<button class="de-novo" data-repetir><span><b>Pedir de novo</b><small>${esc(repetir.map((i) => `${i.q}x ${produtoDe(i.v).nome}`).join(', '))}</small></span><i class="pri sm" style="font-style:normal">Repetir</i></button>` : ''}
    <section class="copo" id="copo" aria-live="polite">${COPO}<div><h2></h2><p></p></div></section>
    <section class="ocasioes"><h2>Mais vendidos</h2><div class="vendidos">${C.kits.map(vendido).join('')}</div></section>
    ${C.secoes.map((s) => `<section class="movel" id="s-${s.id}" data-sec="${s.id}" style="${luz(s.id)}"><h2>${icone(s.id)}<span>${esc(s.nome)}</span></h2>${s.id === 'litrinho' ? '<p class="nota">Garrafas retornáveis: tenha os cascos vazios para trocar.</p>' : ''}<div class="grade">${C.produtos.filter((p) => p.sec === s.id).map(card).join('')}</div></section>`).join('')}
    <p class="fim-pagina">Demonstração. Produtos, preços e fotos do cardápio da loja em 30/12/2026.<br>Venda de bebida alcoólica proibida para menores de 18 anos.</p>`;
  pintarCopo(); observar();
}
function pintarBusca(q) {
  $('#chips').hidden = true;
  const { achados, parciais } = buscar(q);
  $('#casa').innerHTML = achados.length && !parciais
    ? `<section class="movel acesa"><h2><span>${achados.length} ${achados.length === 1 ? 'resultado' : 'resultados'}</span></h2><div class="grade">${achados.slice(0, 60).map(card).join('')}</div></section>`
    : `<div class="vazio"><h3>Não achamos “${esc(q)}”</h3><p>${achados.length ? 'Veja o que chega perto:' : 'Tente outra palavra ou veja estas opções:'}</p></div><section class="movel acesa"><div class="grade">${(achados.length ? achados : C.kits.flatMap((k) => k.vars).map(produtoDe).filter((p, i, a) => a.indexOf(p) === i)).map(card).join('')}</div></section>`;
}
const COPO = `<svg class="chope" viewBox="0 0 130 160" aria-hidden="true"><defs><clipPath id="dentro"><path d="M20 12h90l-11 134a8 8 0 0 1-8 7H39a8 8 0 0 1-8-7z"/></clipPath><clipPath id="selo"><circle cx="65" cy="92" r="25"/></clipPath><linearGradient id="chope" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ffc62e"/><stop offset="1" stop-color="#e08a00"/></linearGradient></defs>
<g clip-path="url(#dentro)"><path d="M0 0h130v160H0z" fill="#ffffff12"/><g class="liquido"><path d="M-60 24h250v160H-60z" fill="url(#chope)"/><g class="bolhas" fill="#fff"><circle cx="42" cy="140" r="2.500"/><circle cx="88" cy="146" r="2"/><circle cx="60" cy="150" r="3"/><circle cx="76" cy="138" r="1.800"/><circle cx="50" cy="152" r="1.800"/></g><path class="espuma" d="M-60 14q12-10 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0 25 0v18H-60z" fill="#fff8e6"/></g></g>
<image href="./logo.png?v=202612301732" x="39" y="66" width="52" height="52" clip-path="url(#selo)"/><path d="M20 12h90l-11 134a8 8 0 0 1-8 7H39a8 8 0 0 1-8-7z" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="4" stroke-linejoin="round"/><path d="m32 28 7 96" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/></svg>`;
if (window.top !== window) document.documentElement.classList.add('moldura'); // dentro do celular da apresentação
let obs, luzes, travaChip = 0;
const acesas = new Set(); // cada prateleira acende uma vez só
function observar() {
  obs?.disconnect(); luzes?.disconnect();
  luzes = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { acesas.add(e.target.dataset.sec); e.target.classList.add('acesa'); luzes.unobserve(e.target); } }, { rootMargin: '0px 0px -12% 0px' });
  $$('.movel[data-sec]').forEach((s) => (acesas.has(s.dataset.sec) ? s.classList.add('acesa') : luzes.observe(s)));
  obs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && Date.now() > travaChip) marcarChip(e.target.dataset.sec); }, { rootMargin: '-140px 0px -65% 0px' });
  $$('[data-sec], .ocasioes').forEach((s) => obs.observe(s));
}
function marcarChip(id) {
  if (!id) $('#chips').scrollTo({ left: 0, behavior: 'smooth' }); // nos destaques, volta ao começo
  for (const b of $$('#chips button')) {
    const sel = !!id && b.dataset.chip === id;
    b.classList.toggle('sel', sel); b.toggleAttribute('aria-current', sel);
    if (sel) { const n = $('#chips'); n.scrollTo({ left: b.offsetLeft - n.offsetLeft - n.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }); }
  }
}
const NOME_ETAPA = { novo: 'Aguardando a loja confirmar', confirmado: 'Separando seu pedido', saiu: 'Saiu para entrega', pronto: 'Pronto para retirar' };
// O copo enche conforme a sacola chega perto da entrega grátis
let nivelAntes = null;
function pintarCopo() {
  const e = $('#copo'), s = subtotal(), n = Math.min(1, s / C.loja.gratis), falta = C.loja.gratis - s, ret = perfil.tipo === 'retirada';
  if (nivelAntes !== null && nivelAntes < 1 && n === 1 && !ret) toast('Copo cheio! Sua entrega saiu grátis.');
  nivelAntes = n;
  if (!e) return;
  $('h2', e).textContent = n === 1 ? 'Copo cheio!' : n ? 'Tá enchendo.' : 'Seu copo tá vazio?';
  $('p', e).textContent = ret ? (n ? 'Você retira na loja, sem taxa.' : 'Isso é triste até pra gente.') : n === 1 ? 'Sua entrega saiu grátis.' : n ? `Faltam ${reais(falta)} para a entrega grátis.` : `Isso é triste até pra gente. Encha até ${reais(C.loja.gratis).replace(',00', '')} e a entrega é grátis.`;
  requestAnimationFrame(() => { e.style.setProperty('--n', n); e.classList.toggle('cheio', n === 1); });
}
function pintarRodape() {
  if (!C) return;
  pintarCopo();
  const n = unidades(), vivo = pedido && NOME_ETAPA[pedido.etapa], falta1 = perfil.tipo === 'retirada' ? 0 : C.loja.minimo - subtotal();
  $('#rodape').innerHTML = `${vivo ? `<button class="andamento" data-ir="#/pedido/${esc(pedido.token)}"><i class="pulsa"></i>${pedido.troca ? 'A loja precisa de uma resposta' : vivo}<u>Ver</u></button>` : ''}${n ? `<div class="termica"><div class="dentro" aria-hidden="true">${[...new Set(sacola.map((i) => produtoDe(i.v)))].slice(-6).map(arte).join('')}</div><button class="irsacola" data-ir="#/sacola"><span>${n} ${n === 1 ? 'item' : 'itens'}${falta1 > 0 ? ` · faltam ${reais(falta1)} para entregar` : perfil.tipo === 'retirada' ? '' : subtotal() < C.loja.gratis ? ` · ${reais(C.loja.gratis - subtotal())} para frete grátis` : ' · frete grátis'}<b>${reais(subtotal())}</b></span><i>Ver sacola</i><u style="width:${Math.min(100, (subtotal() / (falta1 > 0 ? C.loja.minimo : C.loja.gratis)) * 100)}%"></u></button></div>` : ''}`;
}
const ZAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.030-.967-.273-.099-.471-.148-.670.150-.197.297-.767.966-.940 1.164-.173.199-.347.223-.644.075-.297-.150-1.255-.463-2.390-1.475-.883-.788-1.480-1.761-1.653-2.059-.173-.297-.018-.458.130-.606.134-.133.298-.347.446-.520.149-.174.198-.298.298-.497.099-.198.050-.371-.025-.520-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.500-.669-.510-.173-.008-.371-.010-.570-.010-.198 0-.520.074-.792.372-.272.297-1.040 1.016-1.040 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.200 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.360.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.570-.347m-5.421 7.403h-.004a9.870 9.870 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.860 9.860 0 0 1-1.510-5.260c.001-5.450 4.436-9.884 9.888-9.884 2.640 0 5.122 1.030 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.450-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.050 0C5.495 0 .160 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.890-5.335 11.893-11.893a11.821 11.821 0 0 0-3.480-8.413z"/></svg>';
const linkZap = () => `https://wa.me/55${C.loja.whatsapp}?text=${encodeURIComponent('Olá! Vim pelo cardápio digital.')}`;
// Dia (0 = segunda) e situação da loja pelo horário publicado, no fuso de Uberlândia
function agoraNaLoja() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/Sao_Paulo' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const hoje = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday), h = C.loja.horarios, min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), t = min(`${p.hour}:${p.minute}`);
  const [, abre, fecha] = h[hoje], aberta = !!abre && t >= min(abre) && t < (min(fecha) || 1440);
  const n = [1, 2, 3, 4, 5, 6, 7].find((k) => h[(hoje + k) % 7][1]), prox = h[(hoje + n) % 7];
  return { hoje, aberta, texto: aberta ? `Aberto até ${fecha}` : abre && t < min(abre) ? `Fechado, abre às ${abre}` : `Fechado, abre ${n === 1 ? 'amanhã' : prox[0].toLowerCase()} às ${prox[1]}` };
}
function pintarTopo() {
  const s = agoraNaLoja(), e = $('#situacao'); e.textContent = s.texto; e.classList.toggle('fechado', !s.aberta);
  $('#atalhos').innerHTML = `<div class="regras"><span><small>Entrega</small>${C.loja.prazo} min</span><span><small>Pedido mínimo</small>${reais(C.loja.minimo)}</span></div><a class="falar" href="${linkZap()}" target="_blank" rel="noopener noreferrer">${ZAP}<span><span class="longo">Falar no </span>WhatsApp</span></a>`;
}

// O produto sai da prateleira e cai na caixa térmica
function voar(origem) {
  const a = origem && $('.arte', origem), alvo = $('.irsacola'); if (!a || !alvo || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const r = a.getBoundingClientRect(), t = alvo.getBoundingClientRect(), v = a.cloneNode(true); v.classList.add('voando');
  Object.assign(v.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); document.body.append(v);
  const x = t.left + 60 - r.left - r.width / 2, y = t.top - r.top - r.height / 2;
  v.animate([{ transform: 'none' }, { transform: `translate(${x * 0.45}px,${Math.min(y * 0.3, 0) - 60}px) scale(.85) rotate(-9deg)`, offset: 0.42 }, { transform: `translate(${x}px,${y}px) scale(.4) rotate(7deg)`, opacity: 0.9 }], { duration: 520, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => { v.remove(); $('.termica')?.animate([{ transform: 'none' }, { transform: 'translateY(5px) scale(1.015)' }, { transform: 'none' }], { duration: 200 }); };
}
// Contato, endereço e horários (horários copiados do cardápio atual da loja)
function folhaInformacoes() {
  const l = C.loja, { hoje } = agoraNaLoja(), traco = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  folha(l.nome, `<img class="logo" src="./logo.png?v=202612301732" alt="" width="300" height="300">
    <a class="falar" href="${linkZap()}" target="_blank" rel="noopener noreferrer">${ZAP}Falar no WhatsApp</a>
    <section><h3>${traco('M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z')}Endereço</h3><p>${esc(l.endereco)}</p><a class="mapa-link" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.nome}, ${l.endereco}`)}" target="_blank" rel="noopener noreferrer">Ver no mapa</a></section>
    <section><h3>${traco('M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z')}Entrega</h3><p>${C.loja.prazo} min · mínimo ${reais(l.minimo)}<br>Grátis a partir de ${reais(l.gratis)}</p></section>
    <section><h3>${traco('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2')}Horário de funcionamento</h3><dl>${l.horarios.map(([d, a, f], i) => `<div${i === hoje ? ' class="hoje"' : ''}><dt>${d}${i === hoje ? ' <i>hoje</i>' : ''}</dt><dd>${a ? `${a} – ${f}` : 'Fechado'}</dd></div>`).join('')}</dl></section>
    <section><a class="mapa-link" href="${esc(l.instagram)}" target="_blank" rel="noopener noreferrer">Instagram @troia_beer</a></section>`, '', 'lateral');
}
function folhaCategorias() {
  folha('Todas as categorias', `<div class="mapa">${C.secoes.map((s) => `<button data-sec-ir="${s.id}" style="${luz(s.id)}">${icone(s.id)}<span>${esc(s.nome)}</span></button>`).join('')}</div>`);
}

// ---------- Folhas ----------
let focoAntes, rotaAtual = '';
const ir = (h) => { location.hash = h; };
const voltar = () => { if (rotaAtual.startsWith('#/pedido/')) return ir('#/'); if (history.state?.dentro) history.back(); else { history.replaceState(null, '', '#/'); rota(); } };
function folha(titulo, miolo, rodape = '', classe = '') {
  const c = $('#camada'), nova = c.hidden || c.dataset.rota !== rotaAtual, rolagem = $('.miolo', c)?.scrollTop || 0;
  if (c.hidden) focoAntes = document.activeElement;
  c.innerHTML = `<div class="folha ${classe}" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" tabindex="-1"${nova ? '' : ' style="animation:none"'}><header><h2>${esc(titulo)}</h2><button class="fecha" data-fechar aria-label="Fechar">✕</button></header><div class="miolo">${miolo}</div>${rodape ? `<footer>${rodape}</footer>` : ''}</div>`;
  c.dataset.rota = rotaAtual; c.hidden = false; document.body.classList.add('preso');
  if (nova) $('.folha', c).focus({ preventScroll: true }); else $('.miolo', c).scrollTop = rolagem;
}
function fecharFolha() {
  const c = $('#camada'); if (c.hidden) return;
  c.hidden = true; c.innerHTML = ''; document.body.classList.remove('preso'); focoAntes?.isConnected && focoAntes.focus({ preventScroll: true });
}

let jaEscolhida = null; // opção que já vem marcada ao abrir pelos mais vendidos
function verVendido(id) { const [v] = C.kits.find((k) => k.id === id).vars; jaEscolhida = v; det = null; ir(`#/p/${produtoDe(v).id}`); }
let det; // produto aberto: { p, v, q, tipoGelo, sabores, obs }
function folhaProduto() {
  const { p } = det, v = p.vars.find((x) => x.id === det.v), e = economia(p), fora = falta.has(p.id);
  const incompleto = (p.opcoes && !det.opcao) || (p.casco && !cascosOk);
  const pede = p.opcoes && !det.opcao ? 'Escolha o sabor do gelo' : 'Confirme os cascos';
  folha(p.nome, `<div class="dest" style="${luz(p.sec)}">${arte(p)}</div>
    ${p.itens ? `<div class="bloco"><h3>O que vem no combo</h3><ul class="vem">${p.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}
    ${p.vars.length > 1 ? `<div class="bloco"><h3>Como você quer?</h3>${p.vars.map((x) => `<label class="opc"><input type="radio" name="v" value="${x.id}"${x.id === det.v ? ' checked' : ''}><span>${esc(x.rotulo)}${e?.pack === x ? `<small><em>Sai a ${reais(e.cada)} cada</em></small>` : ''}</span><b>${antes(x)}${reais(x.preco)}</b></label>`).join('')}</div>` : `<div class="bloco"><b class="preco">${antes(v)}${reais(v.preco)}</b> <span style="color:var(--cinza)">${esc([p.gelo ? '' : v.rotulo, p.obs].filter(Boolean).join(' · '))}</span></div>`}
    ${p.opcoes ? `<div class="bloco"><h3>${esc(p.opcoes.titulo)}</h3>${p.opcoes.itens.map((o) => `<label class="opc"><input type="radio" name="o" value="${esc(o)}"${det.opcao === o ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div>` : ''}
    ${p.casco ? `<div class="bloco"><h3>Troca de casco</h3><p>Garrafa retornável: o entregador recolhe os cascos vazios.</p><label class="opc"><input type="checkbox" id="casco"${cascosOk ? ' checked' : ''}><span>Tenho os cascos vazios para trocar</span></label></div>` : ''}
    ${fora ? '' : `<label class="campo">Alguma observação?<textarea id="obs" maxlength="140" placeholder="Ex.: se não tiver gelada, me avise">${esc(det.obs)}</textarea></label>`}`,
  fora ? '<button class="pri cheio" disabled>Em falta no momento</button>' : `<div style="display:flex;gap:10px"><div class="conta"><button data-q="-1" aria-label="Diminuir">−</button><span>${det.q}</span><button data-q="1" aria-label="Aumentar">+</button></div><button class="pri" style="flex:1" data-por${incompleto ? ' disabled' : ''}>${incompleto ? pede : `Adicionar <span>${reais(v.preco * det.q)}</span>`}</button></div>`);
}

function sugestoes() {
  const secs = new Set(sacola.map((i) => produtoDe(i.v).sec)), tem = (...s) => s.some((x) => secs.has(x));
  const alvo = [];
  const achar = (n, sec) => C.produtos.find((p) => p.nome === n && p.sec === sec);
  if (tem('lata', 'latao', 'litrinho', 'long', 'ultra', 'whisky', 'vodka', 'gin') && !tem('gelo')) alvo.push(achar('Gelo', 'gelo'));
  if (tem('lata', 'latao', 'litrinho') && !tem('carvao')) alvo.push(achar('Carvão Lobão', 'carvao'));
  if (tem('whisky', 'vodka', 'gin') && !tem('energ')) alvo.push(achar('Red Bull', 'energ'));
  if (!tem('salg')) alvo.push(achar('Doritos', 'salg'), achar('Ruffles', 'salg'));
  if (!tem('refri', 'agua')) alvo.push(achar('Coca-Cola', 'refri'), achar('Água sem Gás', 'agua'));
  return alvo.filter((p) => p && !falta.has(p.id)).slice(0, 5);
}
function linhaSacola(i, n) {
  const { p, v } = porVar.get(i.v), fora = falta.has(p.id);
  return `<div class="li"><div class="mini" style="flex:none">${arte(p)}</div><div><b>${esc(p.nome)}</b><small>${esc(v.rotulo)}${i.gelo ? ` · ${esc(Array.isArray(i.gelo) ? i.gelo.join(', ') : `gelo ${i.gelo}`)}` : ''}${i.obs ? ` · ${esc(i.obs)}` : ''}</small>${fora ? '<small style="color:var(--erro);font-weight:700">Ficou em falta</small>' : `<b class="preco" style="font-size:15px">${reais(v.preco * i.q)}</b>`}</div>${fora ? `<button class="sec" data-remover="${n}">Tirar</button>` : `<div class="conta claro"><button data-linha="${n}" data-d="-1" aria-label="${i.q === 1 ? 'Remover' : 'Diminuir'} ${esc(p.nome)}">${i.q === 1 ? '✕' : '−'}</button><span>${i.q}</span><button data-linha="${n}" data-d="1" aria-label="Aumentar ${esc(p.nome)}">+</button></div>`}</div>`;
}
function folhaSacola() {
  if (!sacola.length) return folha('Sua sacola', '<div class="vazio"><h3>Ainda está vazia</h3><p>Escolha uma gelada e ela aparece aqui.</p><button class="pri" data-fechar>Ver o cardápio</button></div>');
  const s = subtotal(), f = C.loja.minimo - s, sug = sugestoes(), emFalta = sacola.length !== disponiveis().length;
  folha('Sua sacola', `${f > 0 && perfil.tipo !== 'retirada' ? `<div class="falta"><b>Faltam ${reais(f)}</b> para o mínimo de entrega<div class="fio"><i style="width:${Math.min(100, (s / C.loja.minimo) * 100)}%"></i></div></div>` : ''}
    <div class="bloco">${sacola.map(linhaSacola).join('')}</div>
    ${sug.length ? `<div class="bloco"><h3>Combina com seu pedido</h3><div class="sug">${sug.map((p) => `<button data-sug="${esc(p.id)}">${arte(p)}<b>${esc(p.nome)}</b>${esc(p.vars[0].rotulo)}<br><b>+ ${reais(p.vars[0].preco)}</b></button>`).join('')}</div></div>` : ''}
    <button class="txt" data-esvaziar>Esvaziar sacola</button>`,
  `<div class="soma" style="margin-bottom:10px"><span>Subtotal</span><b>${reais(s)}</b><span style="color:var(--cinza)">Entrega</span><span>${textoEntrega()}</span></div><button class="pri cheio" data-ir="#/finalizar"${emFalta || !s ? ' disabled' : ''}>${emFalta ? 'Tire o que ficou em falta' : 'Continuar'}</button>`);
}

// ---------- Finalizar ----------
let erroCampo = {}, erroGeral = '';
const temAlcool = () => sacola.some((i) => produtoDe(i.v).alcool);
const cascos = () => sacola.reduce((s, i) => s + (produtoDe(i.v).casco ? porVar.get(i.v).v.un * i.q : 0), 0);
const totalAgora = () => (taxa() === undefined ? null : subtotal() + taxa());
const campo = (id, rot, extra = '', val = perfil[id]) => `<label class="campo${erroCampo[id] ? ' ruim' : ''}">${rot}<input id="${id}" data-perfil="${id}" value="${esc(val || '')}" ${extra}${erroCampo[id] ? ` aria-invalid="true" aria-describedby="e-${id}"` : ''}>${erroCampo[id] ? `<span class="msg" id="e-${id}">${esc(erroCampo[id])}</span>` : ''}</label>`;
function resumoFinal() {
  const t = totalAgora();
  return `<div class="soma"><span>Produtos</span><span>${reais(subtotal())}</span><span>${perfil.tipo === 'retirada' ? 'Retirada' : 'Entrega'}</span><span>${textoEntrega()}</span><b class="t">${textoEntrega() === 'Pelo endereço' ? 'Total sem a entrega' : 'Total'}</b><b class="t">${reais(t)}</b></div>`;
}
function folhaFinalizar() {
  if (!sacola.length) { history.replaceState(null, '', '#/'); return rota(); }
  const ent = perfil.tipo !== 'retirada', fora = ent && perfil.bairro === '__outro', f = C.loja.minimo - subtotal();
  const pg = { credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', pix: 'Pix' };
  folha('Finalizar pedido', `<div class="seg" role="radiogroup" aria-label="Como receber"><label><input type="radio" name="tipo" value="entrega"${ent ? ' checked' : ''}>Entrega</label><label><input type="radio" name="tipo" value="retirada"${ent ? '' : ' checked'}>Retirar na loja</label></div>
    <div class="bloco" style="margin-top:12px"><h3>${ent ? 'Onde entregamos?' : 'Onde retirar'}</h3>${ent ? `
      ${campo('bairro', 'Bairro', 'autocomplete="address-level3" maxlength="60"')}<p style="font-size:14px;color:var(--cinza);margin-top:8px">A taxa é calculada pela distância. Grátis a partir de ${reais(C.loja.gratis)}.</p>
      ${fora ? '<p class="aviso">Ainda não entregamos nesse bairro. Se preferir, retire no balcão sem taxa.</p><button class="sec cheio" style="margin-top:10px" data-retirar>Quero retirar na loja</button>' : `${campo('rua', 'Rua', 'autocomplete="address-line1" maxlength="100"')}<div class="duplo">${campo('numero', 'Número', 'inputmode="numeric" maxlength="12"')}${campo('complemento', 'Complemento', 'placeholder="Apto, bloco (opcional)" maxlength="60"')}</div>${campo('referencia', 'Ponto de referência', 'placeholder="Opcional" maxlength="100"')}`}
      ${f > 0 ? `<p class="aviso">Faltam ${reais(f)} para o mínimo de entrega. <button class="txt" data-ir="#/sacola">Completar sacola</button></p>` : ''}` : `<p>${esc(C.loja.endereco)}</p><p style="color:var(--cinza)">Avisamos nesta tela quando estiver pronto.</p>`}</div>
    <div class="bloco"><h3>Quem recebe?</h3>${campo('nome', 'Seu nome', 'autocomplete="name" maxlength="60"')}${campo('fone', 'WhatsApp', 'type="tel" inputmode="tel" autocomplete="tel-national" placeholder="(34) 99999-9999"', perfil.fone ? fone(perfil.fone) : '')}</div>
    <div class="bloco"><h3>${ent ? 'Pagamento na entrega' : 'Pagamento na retirada'}</h3><p style="margin-bottom:12px;color:var(--cinza)">${ent ? 'Você só paga quando receber.' : 'Você paga no balcão, quando buscar.'}</p><div class="pag" role="radiogroup" aria-label="Pagamento">${Object.entries(pg).map(([k, n]) => `<label class="opc"><input type="radio" name="pag" value="${k}"${perfil.pagamento === k ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div>${erroCampo.pagamento ? `<p class="aviso ruim">${esc(erroCampo.pagamento)}</p>` : ''}
      ${perfil.pagamento === 'dinheiro' ? `<label class="campo${erroCampo.troco ? ' ruim' : ''}">Precisa de troco para quanto?<input id="troco" inputmode="decimal" placeholder="Deixe vazio se não precisa" value="${esc(perfil.troco || '')}">${erroCampo.troco ? `<span class="msg">${esc(erroCampo.troco)}</span>` : ''}</label>` : ''}${perfil.pagamento === 'pix' ? `<p style="margin-top:12px;font-size:14px;color:var(--cinza)">A loja pede o comprovante do Pix. <a href="${linkZap()}" target="_blank" rel="noopener noreferrer">Envie pelo WhatsApp</a>.</p>` : ''}</div>
    ${temAlcool() || cascos() ? `<div class="bloco"><h3>Antes de enviar</h3>${temAlcool() ? `<label class="opc"><input type="checkbox" id="maior"${perfil.maior ? ' checked' : ''}><span>Tenho 18 anos ou mais<small>${ent ? 'O entregador pede' : 'O balcão pede'} um documento</small></span></label>` : ''}${cascos() ? `<label class="opc"><input type="checkbox" id="cascos"${cascosOk ? ' checked' : ''}><span>Tenho ${cascos()} ${cascos() === 1 ? 'casco vazio' : 'cascos vazios'} para trocar</span></label>` : ''}${erroCampo.confirma ? `<p class="aviso ruim">${esc(erroCampo.confirma)}</p>` : ''}</div>` : ''}
    <div class="bloco"><h3>Seu pedido</h3>${sacola.map((i) => `<div class="li"><div><b>${i.q}x ${esc(produtoDe(i.v).nome)}</b><small>${esc([porVar.get(i.v).v.rotulo, i.gelo && (Array.isArray(i.gelo) ? i.gelo.join(', ') : `gelo ${i.gelo}`), i.obs].filter(Boolean).join(' · '))}</small></div><span>${reais(precoDe(i.v) * i.q)}</span></div>`).join('')}<hr style="border:0;border-top:1px solid var(--linha);margin:8px 0 12px"><div id="resumo">${resumoFinal()}</div></div>`,
  `<div id="erro" role="alert">${erroGeral ? `<p class="aviso ruim" style="margin:0 0 10px">${esc(erroGeral)}</p>` : ''}</div><button class="pri cheio" data-enviar${enviando || !C.loja.aberta || fora || (ent && f > 0) ? ' disabled' : ''}>${textoEnviar(f, ent)}</button><p class="so-demo">Demonstração: o pedido não vai para a loja de verdade.</p>`, 'toda');
}
const textoEnviar = (f, ent) => (enviando ? 'Enviando…' : !C.loja.aberta ? 'A loja pausou os pedidos' : ent && f > 0 ? `Faltam ${reais(f)}` : totalAgora() === null ? 'Enviar pedido' : `Enviar pedido <span>${reais(totalAgora())}</span>`);

const lerTroco = () => { const t = String(perfil.troco || '').replace(/[^\d,.]/g, ''); if (!t) return null; return Math.round(Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) * 100); };
function validar() {
  const e = {}, ent = perfil.tipo !== 'retirada';
  if (ent) {
    if (!perfil.bairro?.trim()) e.bairro = 'Informe o bairro.';
    if (!perfil.rua?.trim()) e.rua = 'Informe a rua.';
    if (!perfil.numero?.trim()) e.numero = 'Informe.';
  }
  if ((perfil.nome || '').trim().length < 2) e.nome = 'Informe seu nome.';
  if (!/^[1-9]{2}9?\d{8}$/.test(perfil.fone || '')) e.fone = 'Informe o número com DDD.';
  if (!perfil.pagamento) e.pagamento = 'Escolha a forma de pagamento.';
  if (perfil.pagamento === 'dinheiro') { const t = lerTroco(); if (t !== null && !(t >= (totalAgora() || 0))) e.troco = 'Precisa ser maior que o total.'; }
  if (temAlcool() && !perfil.maior) e.confirma = 'Confirme que você tem 18 anos ou mais.';
  else if (cascos() && !cascosOk) e.confirma = 'Confirme que tem os cascos para trocar.';
  return e;
}
async function enviarPedido() {
  if (enviando) return;
  erroCampo = validar(); erroGeral = '';
  if (Object.keys(erroCampo).length) {
    folhaFinalizar();
    const alvo = $('.campo.ruim input,.campo.ruim select,.bloco .aviso.ruim', $('#camada'));
    alvo?.scrollIntoView({ block: 'center' }); alvo?.focus?.({ preventScroll: true });
    return;
  }
  const corpo = { nome: perfil.nome, fone: perfil.fone, tipo: perfil.tipo, itens: sacola, totalVisto: totalAgora(), pagamento: perfil.pagamento, troco: perfil.pagamento === 'dinheiro' ? lerTroco() : null, maior18: !!perfil.maior, cascos: cascosOk,
    endereco: perfil.tipo === 'entrega' ? { rua: perfil.rua, numero: perfil.numero, bairro: perfil.bairro, complemento: perfil.complemento, referencia: perfil.referencia } : null };
  const assinatura = JSON.stringify(corpo);
  // A chave fica salva antes do envio. Se a internet cair no meio, tentar de novo não cria outro pedido.
  if (envio?.assinatura !== assinatura) { envio = { chave: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''), assinatura }; guardar('envio', envio); }
  enviando = true; folhaFinalizar();
  try {
    let p;
    for (let n = 0; ; n++) {
      try { p = await api('/api/pedidos', { ...corpo, chave: envio.chave }); break; } catch (e) {
        if (e instanceof Falha && e.http < 500) throw e;
        if (n >= 2) throw e;
        await new Promise((ok) => setTimeout(ok, 900 * (n + 1)));
      }
    }
    ultimo = { token: p.token, itens: sacola.map((i) => ({ ...i })) }; guardar('ultimo', ultimo);
    sacola = []; envio = null; guardar('envio', null); enviando = false;
    pedido = p; salvarSacola(); acompanhar(p.token);
    history.replaceState(history.state, '', `#/pedido/${p.token}`); rota(); pintarCasa();
  } catch (e) {
    enviando = false;
    if (e instanceof Falha) {
      erroGeral = e.message;
      if (['em_falta', 'total_mudou', 'item_invalido', 'fechada'].includes(e.dados.erro)) await carregar();
      if (e.dados.erro === 'em_falta') { toast(e.message, 'ruim'); erroGeral = ''; return ir('#/sacola'); }
    } else erroGeral = 'A internet falhou e ainda não sabemos se o pedido chegou. Toque de novo: ele não será duplicado.';
    if (rotaAtual === '#/finalizar') folhaFinalizar();
  }
}

// ---------- Acompanhar ----------
function acompanhar(token) {
  pararPedido?.();
  const buscarPedido = async () => {
    try {
      const novo = await api(`/api/pedidos/${token}`);
      const mudou = pedido?.token === token && pedido.etapa !== novo.etapa;
      pedido = novo;
      if (mudou) navigator.vibrate?.([60, 60, 60]);
    } catch (e) {
      if (e instanceof Falha && e.http === 404) { pedido = null; pararPedido?.(); if (ultimo) { ultimo.token = null; guardar('ultimo', ultimo); } if (rotaAtual.startsWith('#/pedido/')) folha('Pedido', '<div class="vazio"><h3>Pedido não encontrado</h3><p>O protótipo apaga os pedidos quando é reiniciado.</p><button class="pri" data-fechar>Voltar ao cardápio</button></div>'); }
    }
    pintarRodape();
    if (pedido && rotaAtual === `#/pedido/${token}`) folhaPedido();
  };
  pararPedido = aoVivo(`/api/pedidos/${token}/eventos`, { ola: buscarPedido, pedido: buscarPedido }, rede);
}
function folhaPedido() {
  const p = pedido, ent = p.tipo === 'entrega';
  const titulo = p.troca ? 'A loja precisa de você' : { novo: p.visto ? 'A loja está vendo seu pedido' : 'Pedido enviado', confirmado: 'Pedido confirmado', saiu: 'Saiu para entrega', pronto: 'Pode vir buscar', concluido: ent ? 'Entregue. Saúde!' : 'Retirado. Saúde!', cancelado: 'Pedido cancelado' }[p.etapa];
  const texto = p.troca ? 'Um produto acabou. Escolha abaixo como seguir.' : { novo: p.demora ? 'Está demorando mais que o normal. O dono já foi avisado; você também pode chamar a loja.' : 'Ainda falta a loja confirmar. Costuma ser rápido e esta tela muda sozinha.', confirmado: 'A equipe está separando os produtos.', saiu: p.maior18 ? 'Deixe um documento com foto à mão.' : 'Fique de olho na porta.', pronto: C.loja.endereco, concluido: 'Obrigado por pedir com a Tróia.', cancelado: p.motivo }[p.etapa];
  const passos = ['Enviado', 'Confirmado', ent ? 'A caminho' : 'Pronto', ent ? 'Entregue' : 'Retirado'], pos = { novo: 0, confirmado: 1, saiu: 2, pronto: 2, concluido: 3 }[p.etapa];
  const t = p.troca, sai = t && p.itens[t.item];
  const pg = { dinheiro: 'em dinheiro', pix: 'no Pix', credito: 'no cartão de crédito', debito: 'no cartão de débito' }[p.pagamento], receber = p.total - (p.pago || 0);
  folha(`Pedido ${p.n}`, `<p class="aviso" style="margin:0 0 12px">Demonstração: este pedido não foi para a loja de verdade.</p><div class="agora${p.etapa === 'concluido' ? ' fim' : p.etapa === 'cancelado' ? ' nao' : ''}" role="status"><h3>${titulo}</h3><p>${esc(texto)}</p>${p.previsao && ['confirmado', 'saiu'].includes(p.etapa) ? `<div class="hora">${hora(p.previsao - 5 * 60_000)} – ${hora(p.previsao + 10 * 60_000)}</div>` : ''}${pos === undefined ? '' : `<ol class="trilha">${passos.map((x, i) => `<li class="${i < pos || (i === pos && i === 0) || p.etapa === 'concluido' ? 'ok' : ''}${(i === pos && i > 0) || (i === 1 && pos === 0) ? ' ja' : ''}">${x}</li>`).join('')}</ol>`}</div>
    ${t ? `<div class="bloco troca"><h3>${esc(sai.nome)} acabou</h3>${t.nova ? `<p>A loja sugere esta troca:</p><div class="par"><div>${arte(produtoDe(sai.v))}${sai.q}x ${esc(sai.nome)}<br>${reais(sai.total)}</div><b>→</b><div>${arte(produtoDe(t.nova.v))}<b>${t.nova.q}x ${esc(t.nova.nome)}</b><br>${esc(t.nova.rotulo)}<br>${reais(t.nova.total)}</div></div><p class="aviso ${t.diferenca > 0 ? '' : 'bom'}">${t.diferenca === 0 ? 'O total não muda.' : `Novo total: <b>${reais(p.total + t.diferenca)}</b> (${t.diferenca > 0 ? '+' : '−'} ${reais(Math.abs(t.diferenca))})`}</p>` : ''}<div class="acoes">${t.nova ? '<button class="pri" data-troca="1">Aceitar a troca</button>' : ''}<button class="${t.nova ? 'sec' : 'pri'}" data-troca="0">${p.itens.length === 1 ? 'Cancelar o pedido' : `Seguir sem esse item (${reais(p.total - sai.total)})`}</button></div></div>` : ''}
    <div class="bloco">${p.itens.map((l) => `<div class="li"><div><b>${l.q}x ${esc(l.nome)}</b><small>${esc([l.rotulo, l.escolha, l.obs].filter(Boolean).join(' · '))}</small></div><span>${reais(l.total)}</span></div>`).join('')}<hr style="border:0;border-top:1px solid var(--linha);margin:8px 0 12px"><div class="soma"><span>Produtos</span><span>${reais(p.subtotal)}</span><span>${ent ? 'Entrega' : 'Retirada'}</span><span>${!ent ? 'Sem taxa' : p.taxaAberta ? 'Pelo endereço' : 'Grátis'}</span><b class="t">${p.taxaAberta ? 'Total sem a entrega' : 'Total'}</b><b class="t">${reais(p.total)}</b></div></div>
    <div class="bloco"><p><b>${p.etapa === 'cancelado' ? 'Nada a pagar' : p.pago && receber <= 0 ? 'Já pago por Pix' : p.etapa === 'concluido' ? `Pago ${pg}` : `Pague ${reais(receber)} ${pg} ${ent ? 'na entrega' : 'na retirada'}`}</b>${p.troco ? `, troco para ${reais(p.troco)}` : ''}</p>${ent ? `<p style="color:var(--cinza)">${esc(`${p.endereco.rua}, ${p.endereco.numero}${p.endereco.complemento ? `, ${p.endereco.complemento}` : ''} · ${p.endereco.bairro}`)}</p>` : ''}${p.cascos && !['concluido', 'cancelado'].includes(p.etapa) ? `<p class="aviso">Separe ${p.cascos} ${p.cascos === 1 ? 'casco vazio' : 'cascos vazios'} para a troca.</p>` : ''}</div>
    <div class="acoes"><button class="sec" data-zap>Chamar a loja no WhatsApp</button>${p.etapa === 'novo' ? '<button class="txt" data-cancelar>Cancelar pedido</button>' : ''}${['concluido', 'cancelado'].includes(p.etapa) ? '<button class="pri" data-repetir>Pedir de novo</button>' : ''}</div>`, '', 'toda');
}
const acaoPedido = async (corpo, b) => { b.disabled = true; try { pedido = await api(`/api/pedidos/${pedido.token}`, { ...corpo, rev: pedido.rev }); } catch (e) { toast(e instanceof Falha ? e.message : 'Sem conexão. Tente de novo.', 'ruim'); } if (rotaAtual.startsWith('#/pedido/')) folhaPedido(); pintarRodape(); };

// ---------- Rotas e eventos ----------
function rota() {
  const h = location.hash || '#/'; rotaAtual = h;
  if (!C) return;
  let m;
  if ((m = h.match(/^#\/p\/([\w-]+)$/)) && porId.has(m[1])) { if (det?.p.id !== m[1] || $('#camada').hidden) { const p = porId.get(m[1]); det = { p, v: p.vars.some((x) => x.id === jaEscolhida) ? jaEscolhida : p.vars[0].id, q: 1, tipoGelo: null, sabores: [], obs: '' }; } return folhaProduto(); }
  if (h === '#/categorias') return folhaCategorias();
  if (h === '#/informacoes') return folhaInformacoes();
  if (h === '#/sacola') return folhaSacola();
  if (h === '#/finalizar') return folhaFinalizar();
  if ((m = h.match(/^#\/pedido\/([\w-]{24})$/))) { if (pedido?.token === m[1]) return folhaPedido(); folha('Pedido', '<div class="vazio"><p>Buscando seu pedido…</p></div>', '', 'toda'); return acompanhar(m[1]); }
  fecharFolha();
}
window.addEventListener('hashchange', () => { if (!history.state?.dentro) history.replaceState({ dentro: true }, ''); erroCampo = {}; if (rotaAtual !== '#/finalizar') erroGeral = ''; rota(); });
function repetir() {
  const itens = (ultimo?.itens || []).filter((i) => porVar.has(i.v)), ok = itens.filter((i) => !falta.has(produtoDe(i.v).id));
  if (!ok.length) return toast('Os itens do último pedido estão em falta.', 'ruim');
  sacola = ok.map((i) => ({ ...i })); salvarSacola(); if (ok.length < itens.length) toast('Alguns itens estão em falta e ficaram de fora.'); ir('#/sacola');
}
document.addEventListener('click', (ev) => {
  if (ev.target.id === 'camada') return voltar();
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.abrir) ir(`#/p/${d.abrir}`);
  else if (d.mais) { const p = porId.get(d.mais); if (precisaAbrir(p)) ir(`#/p/${p.id}`); else { const de = b.closest('.card'); por({ v: p.vars[0].id, q: 1 }); voar(de); } }
  else if (d.menos) tirar(Number(d.menos));
  else if (d.chip) { travaChip = Date.now() + 900; marcarChip(d.chip); $(`#s-${d.chip}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  else if (d.secIr) { const s = d.secIr; voltar(); setTimeout(() => { travaChip = Date.now() + 900; marcarChip(s); $(`#s-${s}`)?.scrollIntoView(); }, 60); }
  else if (d.ver) verVendido(d.ver);
  else if (d.kit) { const k = C.kits.find((x) => x.id === d.kit); if (precisaAbrir(produtoDe(k.vars[0]))) verVendido(k.id); else { por({ v: k.vars[0], q: 1 }); toast(`${k.nome} na sacola`); } }
  else if ('repetir' in d) repetir();
  else if (d.ir) ir(d.ir);
  else if ('fechar' in d) voltar();
  else if (d.q) { det.q = Math.min(99, Math.max(1, det.q + Number(d.q))); folhaProduto(); }
  else if (d.sabor) { if (det.sabores.length < 3) det.sabores.push(C.sabores[d.sabor]); folhaProduto(); }
  else if ('limpar' in d) { det.sabores = []; folhaProduto(); }
  else if ('por' in d) { const i = { v: det.v, q: det.q }; const o = [det.opcao && `Gelo: ${det.opcao}`, det.obs.trim()].filter(Boolean).join(' · '); if (o) i.obs = o; por(i); toast(`${det.p.nome} na sacola`); det = null; voltar(); }
  else if (d.linha) { const i = sacola[d.linha]; i.q = Math.min(99, i.q + Number(d.d)); if (i.q <= 0) sacola.splice(d.linha, 1); salvarSacola(); folhaSacola(); }
  else if (d.remover) { sacola.splice(d.remover, 1); salvarSacola(); folhaSacola(); }
  else if (d.sug) { const p = porId.get(d.sug); por({ v: p.vars[0].id, q: 1 }); folhaSacola(); }
  else if ('esvaziar' in d) { const antes = sacola; sacola = []; salvarSacola(); folhaSacola(); toast('Sacola esvaziada'); const t = $('#camada .vazio'); if (t) { t.insertAdjacentHTML('beforeend', '<br><button class="txt" id="desfaz">Desfazer</button>'); $('#desfaz').onclick = () => { sacola = antes; salvarSacola(); folhaSacola(); }; } }
  else if ('retirar' in d) { perfil.tipo = 'retirada'; guardar('perfil', perfil); folhaFinalizar(); }
  else if ('enviar' in d) enviarPedido();
  else if (d.troca) acaoPedido({ acao: 'troca', aceita: d.troca === '1' }, b);
  else if ('cancelar' in d) { if (d.certeza) acaoPedido({ acao: 'cancelar' }, b); else { d.certeza = 1; b.textContent = 'Toque de novo para cancelar'; } }
  else if ('zap' in d) window.open(linkZap(), '_blank', 'noopener');
  else if ('recarregar' in d) iniciar();
});
document.addEventListener('input', (ev) => {
  const e = ev.target;
  if (e.id === 'q') { pintarCasa(); if (scrollY > $('#barra').offsetTop) scrollTo(0, $('.topo').offsetHeight); }
  else if (e.id === 'obs') det.obs = e.value;
  else if (e.id === 'troco') { perfil.troco = e.value; guardar('perfil', perfil); }
  else if (e.dataset.perfil && e.tagName === 'INPUT') {
    if (e.id === 'fone') { let n = e.value.replace(/\D/g, ''); if (n.length > 11 && n.startsWith('55')) n = n.slice(2); perfil.fone = n.slice(0, 11); if (perfil.fone.length === 11) e.value = fone(perfil.fone); } else perfil[e.id] = e.value;
    if (erroCampo[e.id]) { delete erroCampo[e.id]; e.parentElement.classList.remove('ruim'); $('.msg', e.parentElement)?.remove(); }
    guardar('perfil', perfil);
  }
});
const limparConfirma = (e) => { delete erroCampo.confirma; $('.aviso.ruim', e.closest('.bloco'))?.remove(); };
document.addEventListener('change', (ev) => {
  const e = ev.target;
  if (e.name === 'v') { det.v = Number(e.value); folhaProduto(); }
  else if (e.name === 'o') { det.opcao = e.value; folhaProduto(); }
  else if (e.name === 'g') { det.tipoGelo = e.value; folhaProduto(); $('.sabores')?.scrollIntoView({ block: 'center' }); }
  else if (e.id === 'casco' || e.id === 'cascos') { cascosOk = e.checked; guardar('cascos', cascosOk); limparConfirma(e); if (e.id === 'casco') folhaProduto(); }
  else if (e.id === 'maior') { perfil.maior = e.checked; limparConfirma(e); guardar('perfil', perfil); }
  else if (e.name === 'tipo') { perfil.tipo = e.value; erroCampo = {}; guardar('perfil', perfil); folhaFinalizar(); }
  else if (e.name === 'pag') { perfil.pagamento = e.value; delete erroCampo.pagamento; guardar('perfil', perfil); folhaFinalizar(); }
  else if (e.id === 'bairro') { perfil.bairro = e.value; delete erroCampo.bairro; guardar('perfil', perfil); folhaFinalizar(); }
  // Repintar a folha troca os elementos: devolve o foco para quem usa teclado
  const alvo = e.name ? $(`[name="${e.name}"][value="${CSS.escape(e.value)}"]`) : e.id && document.getElementById(e.id);
  if (alvo && alvo !== document.activeElement && !e.isConnected) alvo.focus({ preventScroll: true });
});
document.addEventListener('keydown', (ev) => {
  if ($('#camada').hidden) return;
  if (ev.key === 'Escape') return voltar();
  if (ev.key !== 'Tab') return;
  const f = $$('button:not([disabled]),a[href],input,select,textarea', $('#camada')); if (!f.length) return;
  if (ev.shiftKey && (document.activeElement === f[0] || document.activeElement === $('.folha'))) { ev.preventDefault(); f.at(-1).focus(); }
  else if (!ev.shiftKey && document.activeElement === f.at(-1)) { ev.preventDefault(); f[0].focus(); }
});

let redeOk = true;
function rede(ok) { redeOk = ok; $('#rede').hidden = ok && navigator.onLine; }
window.addEventListener('offline', () => rede(false)); window.addEventListener('online', () => rede(redeOk));

async function carregar() {
  C = await api('/api/cardapio');
  falta = new Set(C.falta); porId.clear(); porVar.clear();
  for (const p of C.produtos) { porId.set(p.id, p); for (const v of p.vars) porVar.set(v.id, { p, v }); }
  sacola = sacola.filter((i) => porVar.has(i.v) && i.q > 0);
  pintarTopo(); pintarRodape();
}
let vivoVitrine;
async function iniciar() {
  try {
    await carregar();
    buscar = criarBusca(C.produtos, C.secoes);
    $('#chips').innerHTML = `<button class="todas" data-ir="#/categorias"><svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 5h9v9H5zM18 5h9v9h-9zM5 18h9v9H5zM18 18h9v9h-9z"/></svg><span>Ver tudo</span></button>${C.secoes.map((s) => `<button data-chip="${s.id}" style="${luz(s.id)}">${icone(s.id)}<span>${esc(s.nome)}</span></button>`).join('')}`;
    pintarCasa();
    if (ultimo?.token && !location.hash.startsWith('#/pedido/')) acompanhar(ultimo.token);
    rota();
    vivoVitrine ||= aoVivo('/api/eventos', { vitrine: async () => { await carregar().catch(() => {}); atualizarCards(); if (rotaAtual === '#/sacola' || (rotaAtual === '#/finalizar' && !enviando) || (rotaAtual.startsWith('#/p/') && det)) rota(); } }, rede);
  } catch (e) {
    console.error(e);
    $('#casa').innerHTML = '<div class="vazio"><h3>Não conseguimos abrir o cardápio</h3><p>Confira sua internet e tente de novo.</p><button class="pri" data-recarregar>Tentar de novo</button></div>';
  }
}
iniciar();
