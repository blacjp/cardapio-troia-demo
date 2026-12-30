# Tróia Bebidas · demonstração do cardápio

Página estática, só para visualização: nenhum pedido é enviado e nada do que for digitado sai do aparelho.
Produtos, preços e fotos vieram do cardápio da própria loja em 29/12/2026 e foram conferidos em 30/12/2026.

Antes de publicar uma mudança: `node versionar.mjs`.

## Apresentação e painel

- `apresentacao.html`: celular do cliente ao lado do painel da loja, para mostrar em reunião.
- `painel.html`: painel de pedidos de demonstração.
- `demo.js` e `regras.js`: a loja de mentira. Os pedidos ficam no `localStorage` e só aparecem entre janelas do mesmo navegador. Não há servidor: um pedido feito em outro aparelho não chega ao painel.
