// Regras do pedido. Dinheiro sempre em centavos; preço sempre do catálogo, nunca do navegador.
const crypto = { randomBytes: (n) => ({ toString: () => btoa(String.fromCharCode(...globalThis.crypto.getRandomValues(new Uint8Array(n)))).replace(/\+/g, '-').replace(/\//g, '_') }) };

export class Recusa extends Error {
  constructor(codigo, mensagem, extra = {}, http = 422) { super(mensagem); Object.assign(this, { codigo, extra, http }); }
}
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
export const PAGAMENTOS = { dinheiro: 'Dinheiro', pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito' };
const ETAPAS = { novo: ['confirmado', 'cancelado'], confirmado: ['saiu', 'pronto', 'cancelado'], saiu: ['concluido', 'cancelado'], pronto: ['concluido', 'cancelado'], concluido: [], cancelado: [] };

export function criarLoja({ catalogo, loja, kits = [], falta: emFalta = [], aberta = true, numero = 100, agora = () => Date.now() }) {
  const porVar = new Map();
  for (const p of catalogo.produtos) for (const v of p.vars) porVar.set(v.id, { p, v });
  const falta = new Set(emFalta); // ids de produtos em falta
  const pedidos = [];
  const chaves = new Map();
  const estado = { aberta, numero };

  function linha(it) {
    const achado = porVar.get(Number(it?.v));
    if (!achado) throw new Recusa('item_invalido', 'Um item da sacola não existe mais. Remova e tente de novo.', { v: it?.v });
    const { p, v } = achado;
    const q = Number(it.q);
    if (!Number.isInteger(q) || q < 1 || q > 99) throw new Recusa('quantidade', `Quantidade inválida para ${p.nome}.`, { v: v.id });
    if (falta.has(p.id)) throw new Recusa('em_falta', `${p.nome} acabou de ficar em falta.`, { v: v.id, produto: p.id }, 409);
    const l = { v: v.id, produto: p.id, nome: p.nome, rotulo: v.rotulo, q, preco: v.preco, total: v.preco * q, separado: false };
    if (p.alcool) l.alcool = true;
    if (p.casco) l.casco = v.un * q;
    if (p.gelo) {
      const g = it.gelo;
      if (g === '2kg') l.escolha = 'Gelo 2kg';
      else if (Array.isArray(g) && g.length === 3 && g.every((s) => catalogo.sabores.includes(s))) l.escolha = `Gelos: ${g.join(', ')}`;
      else throw new Recusa('opcao', `Escolha o gelo do ${p.nome}.`, { v: v.id });
      l.gelo = g;
    }
    const obs = texto(it.obs, 140);
    if (obs) l.obs = obs;
    return l;
  }

  function somar(linhas, taxa) {
    const subtotal = linhas.reduce((s, l) => s + l.total, 0);
    return { subtotal, taxa, total: subtotal + taxa };
  }

  function criar(d) {
    const chave = String(d?.chave ?? '');
    if (!/^[\w-]{16,64}$/.test(chave)) throw new Recusa('chave', 'Não foi possível identificar o envio. Atualize a página.');
    if (chaves.has(chave)) return { pedido: chaves.get(chave), repetido: true };
    if (!estado.aberta) throw new Recusa('fechada', 'A loja pausou os pedidos agora há pouco. Sua sacola está salva.', {}, 409);
    if (!Array.isArray(d.itens) || !d.itens.length || d.itens.length > 80) throw new Recusa('vazia', 'Sua sacola está vazia.');
    const itens = d.itens.map(linha);

    const nome = texto(d.nome, 60);
    if (nome.length < 2) throw new Recusa('nome', 'Informe seu nome.');
    const fone = String(d.fone ?? '').replace(/\D/g, '');
    if (!/^[1-9]{2}9?\d{8}$/.test(fone)) throw new Recusa('fone', 'Informe um WhatsApp com DDD.');

    const tipo = d.tipo;
    let endereco = null, taxa = 0;
    if (tipo === 'entrega') {
      const e = d.endereco || {};
      endereco = { rua: texto(e.rua, 100), numero: texto(e.numero, 12), bairro: texto(e.bairro, 60), complemento: texto(e.complemento, 60), referencia: texto(e.referencia, 100) };
      if (!endereco.bairro) throw new Recusa('endereco', 'Informe o bairro.');
      if (!endereco.rua || !endereco.numero) throw new Recusa('endereco', 'Complete a rua e o número.');
    } else if (tipo !== 'retirada') throw new Recusa('tipo', 'Escolha entrega ou retirada.');

    const v = somar(itens, taxa);
    if (tipo === 'entrega' && v.subtotal < loja.minimo) throw new Recusa('minimo', 'O pedido ainda não atingiu o mínimo para entrega.', { falta: loja.minimo - v.subtotal });
    // O cliente finaliza vendo um total. Se o cálculo do servidor der outro valor, ele precisa ver o novo antes.
    if (d.totalVisto !== v.total) throw new Recusa('total_mudou', 'O valor mudou. Confira o novo total antes de finalizar.', { total: v.total }, 409);

    if (!Object.hasOwn(PAGAMENTOS, String(d.pagamento))) throw new Recusa('pagamento', 'Escolha a forma de pagamento.');
    let troco = null;
    if (d.pagamento === 'dinheiro' && d.troco != null) {
      troco = Number(d.troco);
      if (!Number.isInteger(troco) || troco < v.total || troco > 1_000_000) throw new Recusa('troco', 'O troco precisa ser para um valor maior que o total.');
    }
    if (itens.some((l) => l.alcool) && d.maior18 !== true) throw new Recusa('idade', 'Confirme que você tem 18 anos ou mais.');
    if (itens.some((l) => l.casco) && d.cascos !== true) throw new Recusa('casco', 'Confirme que você tem os cascos vazios para a troca.');

    const p = {
      n: ++estado.numero, token: crypto.randomBytes(18).toString('base64url'), rev: 1, etapa: 'novo', criado: agora(),
      cliente: { nome, fone }, tipo, endereco, itens, ...v, pagamento: d.pagamento, troco,
      maior18: itens.some((l) => l.alcool), cascos: itens.reduce((s, l) => s + (l.casco || 0), 0),
      pago: null, visto: null, quem: null, previsao: null, troca: null, motivo: null, alertaDono: null, demora: false,
      historico: [{ em: agora(), o: 'Pedido enviado' }],
    };
    pedidos.push(p);
    chaves.set(chave, p);
    return { pedido: p, repetido: false };
  }

  const mudar = (p, o) => { p.rev += 1; p.historico.push({ em: agora(), o }); return p; };
  const porN = (n) => { const p = pedidos.find((x) => x.n === Number(n)); if (!p) throw new Recusa('nao_achei', 'Pedido não encontrado.', {}, 404); return p; };
  const porToken = (t) => { const p = pedidos.find((x) => x.token === t); if (!p) throw new Recusa('nao_achei', 'Pedido não encontrado.', {}, 404); return p; };
  function irPara(p, etapa) {
    if (!ETAPAS[p.etapa].includes(etapa)) throw new Recusa('etapa', 'Este pedido já mudou de etapa.', {}, 409);
    p.etapa = etapa;
  }

  // Ações da loja. "rev" é a versão que a pessoa estava vendo: se outra pessoa mexeu antes, a ação é recusada.
  function acaoLoja(n, d) {
    const p = porN(n), quem = texto(d.quem, 30) || 'Equipe';
    if (d.acao === 'ver') {
      if (!p.visto) { p.visto = agora(); mudar(p, `${quem} abriu o pedido`); }
      return p;
    }
    // Separar item vale o que a pessoa marcou (não alterna), então toques rápidos ou repetidos não se atrapalham.
    if (d.acao === 'separar') {
      const l = p.itens[Number(d.item)];
      if (!l || l.v !== Number(d.v) || p.etapa !== 'confirmado') throw new Recusa('etapa', 'Este item não pode ser separado agora.', {}, 409);
      l.separado = d.separado === true;
      p.rev += 1;
      return p;
    }
    if (Number(d.rev) !== p.rev) throw new Recusa('conflito', p.quem && p.quem !== quem ? `${p.quem} já está cuidando deste pedido.` : 'O pedido acabou de mudar. Confira de novo.', {}, 409);
    switch (d.acao) {
      case 'confirmar': {
        const min = Number(d.minutos);
        if (!Number.isInteger(min) || min < 5 || min > 240) throw new Recusa('prazo', 'Escolha o prazo.');
        irPara(p, 'confirmado');
        Object.assign(p, { quem, visto: p.visto || agora(), previsao: agora() + min * 60_000, demora: false });
        return mudar(p, `${quem} confirmou, prazo de ${min} min`);
      }
      case 'propor': {
        const l = p.itens[Number(d.item)];
        if (!l || !['novo', 'confirmado'].includes(p.etapa)) throw new Recusa('etapa', 'Este pedido não aceita mais trocas.', {}, 409);
        if (p.troca) throw new Recusa('troca', 'Já existe uma troca esperando o cliente.', {}, 409);
        const nova = d.v ? linha({ v: d.v, q: l.q }) : null;
        if (nova?.produto === l.produto && nova.v === l.v) throw new Recusa('troca', 'Escolha um produto diferente.');
        if (nova?.casco && nova.casco > p.cascos) throw new Recusa('troca', 'Este produto exige mais cascos do que o cliente confirmou ter.');
        if (nova?.alcool && !p.maior18) throw new Recusa('troca', 'O cliente não confirmou ter 18 anos. Sugira um produto sem álcool.');
        p.troca = { item: Number(d.item), nova, diferenca: (nova?.total || 0) - l.total };
        p.quem ||= quem;
        return mudar(p, nova ? `${quem} sugeriu ${nova.nome} no lugar de ${l.nome}` : `${quem} avisou que ${l.nome} está em falta`);
      }
      case 'despachar': {
        if (p.troca) throw new Recusa('troca', 'Espere o cliente responder a troca.', {}, 409);
        if (p.itens.some((l) => !l.separado)) throw new Recusa('separar', 'Faltam itens para separar.', {}, 409);
        irPara(p, p.tipo === 'entrega' ? 'saiu' : 'pronto');
        return mudar(p, p.tipo === 'entrega' ? 'Saiu para entrega' : 'Pronto para retirada');
      }
      // Pix adiantado, combinado pelo WhatsApp. Guarda o valor recebido: se o total mudar depois, sobra a diferença.
      case 'pago': {
        if (['concluido', 'cancelado'].includes(p.etapa)) throw new Recusa('etapa', 'Este pedido já terminou.', {}, 409);
        if (p.troca) throw new Recusa('troca', 'Espere o cliente responder a troca.', {}, 409);
        if (d.pago === false) { p.pago = null; return mudar(p, `${quem} desfez o pagamento adiantado`); }
        Object.assign(p, { pago: p.total, pagamento: 'pix', troco: null, reverTroco: false });
        return mudar(p, `${quem} marcou como pago por Pix adiantado`);
      }
      case 'concluir': irPara(p, 'concluido'); return mudar(p, 'Pedido concluído');
      case 'cancelar': {
        const motivo = texto(d.motivo, 120);
        if (!motivo) throw new Recusa('motivo', 'Escolha o motivo.');
        irPara(p, 'cancelado');
        Object.assign(p, { motivo, troca: null });
        return mudar(p, `${quem} cancelou: ${motivo}`);
      }
      default: throw new Recusa('acao', 'Ação desconhecida.');
    }
  }

  function acaoCliente(token, d) {
    const p = porToken(token);
    if (d.acao === 'cancelar') {
      if (p.etapa !== 'novo') throw new Recusa('etapa', 'A loja já confirmou. Fale com ela para cancelar.', {}, 409);
      irPara(p, 'cancelado');
      Object.assign(p, { motivo: 'Cancelado por você', troca: null, porCliente: true });
      return mudar(p, 'O cliente cancelou');
    }
    if (d.acao === 'troca') {
      const t = p.troca;
      if (!t || Number(d.rev) !== p.rev) throw new Recusa('troca', 'Esta sugestão mudou. Confira de novo.', {}, 409);
      const antiga = p.itens[t.item];
      const resto = p.itens.filter((_, i) => i !== t.item);
      p.troca = null;
      if (d.aceita === true && t.nova) p.itens = p.itens.map((l, i) => (i === t.item ? t.nova : l));
      else if (!resto.length) {
        irPara(p, 'cancelado');
        p.motivo = 'O único item estava em falta';
        return mudar(p, 'Troca recusada e pedido sem itens');
      } else p.itens = resto;
      Object.assign(p, somar(p.itens, p.taxa));
      p.cascos = p.itens.reduce((s, l) => s + (l.casco || 0), 0);
      if (p.troco != null && p.troco < p.total) { p.troco = null; p.reverTroco = true; }
      return mudar(p, d.aceita === true && t.nova ? `O cliente aceitou ${t.nova.nome}` : `O cliente seguiu sem ${antiga.nome}`);
    }
    throw new Recusa('acao', 'Ação desconhecida.');
  }

  // Pedido parado: avisa o dono por um segundo canal (aqui, simulado) e mostra ao cliente que está demorando.
  function vigiar() {
    const mudaram = [];
    for (const p of pedidos.filter((x) => x.etapa === 'novo')) {
      const espera = agora() - p.criado;
      if (!p.alertaDono && espera >= loja.alertaDonoMs) { p.alertaDono = agora(); mudar(p, 'Pedido parado há mais de 1 min'); mudaram.push(p); }
      if (!p.demora && espera >= loja.esperaClienteMs) { p.demora = true; p.rev += 1; if (!mudaram.includes(p)) mudaram.push(p); }
    }
    return mudaram;
  }

  // O que o cliente pode ver: sem nome de atendente e sem histórico interno.
  const paraCliente = (p) => {
    const { quem, historico, alertaDono, ...resto } = p;
    return { ...resto, itens: p.itens.map(({ separado, ...l }) => l) };
  };
  const publico = () => ({ loja: { nome: loja.nome, endereco: loja.endereco, whatsapp: loja.whatsapp, horarios: loja.horarios, minimo: loja.minimo, bairros: loja.bairros, prazo: loja.prazoPadrao, aberta: estado.aberta }, secoes: catalogo.secoes, sabores: catalogo.sabores, produtos: catalogo.produtos, kits, falta: [...falta] });
  function marcarFalta(id, sim) {
    if (!catalogo.produtos.some((p) => p.id === id)) throw new Recusa('nao_achei', 'Produto não encontrado.', {}, 404);
    if (sim) falta.add(id); else falta.delete(id);
  }
  return { criar, acaoLoja, acaoCliente, vigiar, paraCliente, publico, marcarFalta, porToken, pedidos, estado, porVar };
}
