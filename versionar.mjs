// Rode antes de cada publicação: node versionar.mjs. Troca o ?v= dos arquivos para o navegador não misturar versões.
import fs from 'node:fs';
const v = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
for (const f of ['index.html', 'app.css', 'app.js', 'arte.js', 'busca.js', 'comum.js', 'demo.js', 'painel.html', 'painel.css', 'painel.js']) {
  const t = fs.readFileSync(f, 'utf8');
  fs.writeFileSync(f, t.replace(/\.\/((?:app|comum|arte|busca|icones|demo|regras|painel)\.js|(?:app|painel)\.css|cardapio\.json|(?:inter|rokkitt)\.woff2|logo\.png)(\?v=\d+)?/g, `./$1?v=${v}`));
}
console.log(v);
