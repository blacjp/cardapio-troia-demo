// Busca tolerante a acento e erro de digitação.
import { norm } from './comum.js?v=202612291647';
const SINONIMOS = { refri: 'refrigerante', breja: 'cerveja', cerva: 'cerveja', gelada: 'cerveja', coca: 'coca cola', barrigudinha: 'litrinho', chips: 'salgadinho', bala: 'doce', chocolate: 'chocolate', pinga: 'cachaca', guarana: 'guarana', latinha: 'lata', whiskey: 'whisky', uisque: 'whisky', wisky: 'whisky', vodca: 'vodka' };
export function distancia(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let ant2, ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) {
      at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) at[j] = Math.min(at[j], ant2[j - 2] + 1);
    }
    ant2 = ant; ant = at;
  }
  return ant[b.length];
}
const tolerancia = (t) => (t.length < 4 ? 0 : t.length < 7 ? 1 : 2);
export function criarBusca(produtos, secoes) {
  const nomeSec = Object.fromEntries(secoes.map((s) => [s.id, s.nome]));
  const indice = produtos.map((p) => ({ p, nome: norm(p.nome).split(' '), resto: norm(`${nomeSec[p.sec]} ${['lata', 'latao', 'litrinho', 'long', 'garrafa', 'ultra', 'zero'].includes(p.sec) ? 'cerveja' : ''} ${p.obs || ''} ${p.vars.map((v) => v.rotulo).join(' ')}`).split(' ') }));
  const nota = (termo, palavra) => {
    if (palavra === termo) return 10;
    if (palavra.startsWith(termo)) return 8;
    const tol = tolerancia(termo);
    if (!tol || /\d/.test(termo)) return 0;
    const d = Math.min(distancia(termo, palavra, tol), palavra.length > termo.length ? distancia(termo, palavra.slice(0, termo.length), 1) + 0.5 : 9);
    return d <= tol ? 6 - d : 0;
  };
  return (consulta) => {
    const termos = norm(consulta).split(' ').flatMap((t) => (SINONIMOS[t] || t).split(' ')).filter((t) => t && !['de', 'com', 'e'].includes(t));
    if (!termos.length) return { achados: [], parciais: false };
    const avaliar = (exigeTodos) => indice.map(({ p, nome, resto }) => {
      let soma = 0, bateu = 0;
      for (const t of termos) {
        const n = Math.max(...nome.map((w, i) => { const x = nota(t, w); return x && x + (i === 0 ? 1.5 : 1); }), ...resto.map((w) => nota(t, w) * 0.6));
        if (n > 0) bateu++;
        soma += n;
      }
      return { p, soma, ok: exigeTodos ? bateu === termos.length : bateu > 0 };
    }).filter((x) => x.ok).sort((a, b) => b.soma - a.soma).map((x) => x.p);
    const todos = avaliar(true);
    return todos.length ? { achados: todos, parciais: false } : { achados: avaliar(false).slice(0, 12), parciais: true };
  };
}
