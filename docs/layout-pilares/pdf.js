// Converte armazem.html (feito por gerar-pdf.js) no PDF da disposição e tira uma imagem de cada página (pg1.png…) para conferir.
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + __dirname + '/armazem.html'); await p.waitForTimeout(500);
  await p.pdf({ path: __dirname + '/Armazem-SYTALMAD-disposicao-estantes.pdf', format: 'A4', landscape: true, printBackground: true, margin: { top: 0, bottom: 0, left: 0, right: 0 } });
  // pré-visualização de cada página para conferir
  await p.setViewportSize({ width: 1123, height: 794 });
  const n = await p.$$eval('.p', l => l.length);
  for (let i = 0; i < n; i++){ const el = (await p.$$('.p'))[i]; await el.screenshot({ path: __dirname + `/pg${i + 1}.png` }); }
  console.log('páginas', n, await p.$$eval('.p', l => l.map(x => x.scrollHeight > x.clientHeight + 2 ? 'TRANSBORDA' : 'ok').join(' ')));
  await b.close(); })();
