# SYTALMAD – Picagem de stocks

Página web para tablet de armazém: com uma pistola Zebra (modo teclado/HID) pica-se o código de barras do artigo, indica-se a quantidade e regista-se a ENTRADA ou a SAÍDA. Depois os movimentos são exportados para as folhas ENTRADA / SAIDA do `STOCKS_SYTALMAD.xlsx`.

## Como usar
1. Abrir `index.html` no tablet (Chrome).
2. **Artigos** → carregar o Excel. Lê STOCK, ENTRADA e SAIDA e calcula o stock (fica guardado só no tablet).
3. **Etiquetas** → imprimir os códigos de barras (A4 3×8 ou impressora Zebra 50×25 / 100×50) e colar nas prateleiras/caixas.
4. **Picar** → escolher ENTRADA/SAÍDA, picar, indicar a quantidade no teclado do ecrã e CONFIRMAR (ou picar o próximo artigo, que confirma o anterior).
   - Picar o mesmo artigo outra vez soma +1.
   - Códigos de comando: `#ENTRADA`, `#SAIDA`, `#CONFIRMAR`, `#CANCELAR`.
5. **Movimentos** → exportar CSV ou copiar para o Excel e marcar como lançados.

## Notas técnicas
- Código de barras Code 128. O texto do código vai sem acentos e em maiúsculas (`BROCAMARTELOØ10` → `BROCAMARTELOO10`); a leitura é feita pela mesma regra.
- Os dados da fábrica não vão para o repositório (ver `.gitignore`).
- `vendor/xlsx.full.min.js`: SheetJS 0.18.5 (Apache-2.0), para ler o Excel no browser.
