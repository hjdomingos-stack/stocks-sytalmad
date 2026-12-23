// Tira a imagem da maquete 3D (maquete-armazem.html desta pasta), parada e sem porta-paletes nem operador.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'light' });
  p.on('pageerror', e => console.log('ERRO', e.message)); await p.goto('file://' + __dirname + '/maquete-armazem.html');
  await p.addStyleTag({ content: '.bar,.dica{display:none!important} canvas{height:1000px!important}' });
  await p.evaluate(() => { document.getElementById('brod').click(); document.getElementById('bpp').click(); document.getElementById('bop').click(); });
  await p.waitForTimeout(9000);
  // recorta a maquete (sem as margens vazias do canvas) para maquete-3d.png, usada na 1.ª página do PDF
  const bb = await (await p.$('canvas')).boundingBox();
  await p.screenshot({ path: __dirname + '/maquete-3d.png', clip: { x: bb.x + 135, y: bb.y + 100, width: 1431, height: 845 } });
  await b.close();
})();
