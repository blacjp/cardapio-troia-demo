// Fotos do cardápio da própria loja. Nos cards, só baixam perto da tela; as já pedidas entram direto.
const pedidas = new Set();
const mostrar = (i) => { const s = i.dataset.src; pedidas.add(s); i.removeAttribute('data-src'); i.setAttribute('href', s); };
if (typeof document !== 'undefined') {
  const perto = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { perto.unobserve(e.target); e.target.querySelectorAll('image[data-src]').forEach(mostrar); } }, { rootMargin: '700px 0px' });
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) for (const i of n.querySelectorAll('image[data-src]')) { const c = i.closest('.card,.vend'); if (c) perto.observe(c); else mostrar(i); } }).observe(document.documentElement, { childList: true, subtree: true });
}
export function arte(p) {
  const s = `./fotos/${p.foto}.webp`;
  return `<svg class="arte" viewBox="0 0 120 116" aria-hidden="true"><image data-foto="${p.id}" ${pedidas.has(s) ? 'href' : 'data-src'}="${s}" x="2" y="2" width="116" height="112" preserveAspectRatio="xMidYMid meet"/></svg>`;
}
