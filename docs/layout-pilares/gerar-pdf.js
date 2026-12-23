// Gera armazem.html (5 páginas A4 deitadas): maquete 3D, planta geral cotada, os dois recantos à escala e as letras/medidas/material.
// Dados: layout-armazem.js desta pasta (rascunho com os pilares). Ordem: node imagem-3d.js → node gerar-pdf.js → node pdf.js (ver README.md).
const fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/layout-armazem.js', 'utf8') + '\nthis.L = LAYOUT_ARMAZEM;', ctx);
const EL = ctx.L.elementos;
const by = c => EL.find(e => e.codigo === c);
const est = EL.filter(e => e.tipo === 'estante');
const pal = EL.filter(e => e.tipo === 'palete');
const pil = EL.filter(e => e.tipo === 'pilar');

// medidas reais de cada estante (comprimento × fundo, níveis)
const vert = e => e.profundidade > e.largura;
const comp = e => Math.round(Math.max(e.largura, e.profundidade) * 1000), fundo = e => Math.round(Math.min(e.largura, e.profundidade) * 1000);
const mm = e => `${comp(e)}×${fundo(e)}`;
const n2 = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');

// zonas por tamanho do material
const ZONAS = {
  grande: { nome: 'Caixas grandes', cor: '#e0662a', claro: '#fbe1d3' },
  medio: { nome: 'Material médio', cor: '#2f5d9e', claro: '#d8e3f3' },
  mpecas: { nome: 'Material médio e peças', cor: '#4f8fd6', claro: '#e1edfa' },
  pequeno: { nome: 'Peças pequenas', cor: '#1f8a70', claro: '#d5efe7' },
  palete: { nome: 'Paletes', cor: '#c99a00', claro: '#fff0b8' },
  reserva: { nome: 'Zona de obras (R)', cor: '#e8701a', claro: '#ffe4cc' },
  posto: { nome: 'Posto do armazenista', cor: '#3d6fb6', claro: '#e3ecfa' },
  pilar: { nome: 'Pilar (medido)', cor: '#4a4e55', claro: '#9aa0a8' } };
const zona = c => /^A|^B1$/.test(c) ? 'grande' : /^[CD]/.test(c) ? 'medio' : /^R\d$/.test(c) ? 'reserva' : /^[EF]/.test(c) ? 'mpecas' : /^[GHI]|^B[23]$/.test(c) ? 'pequeno' : /^P\d/.test(c) ? 'palete' : c === 'R' ? 'reserva' : 'posto';

/* ---------- desenho em SVG (unidades: cm) ---------- */
const S = 100;
function planta(v, o = {}) {
  // v = { x0, y0, x1, y1 } em metros; o.dims = escrever medidas nas estantes; o.f = tamanho da letra (cm)
  const f = o.f || 16, out = [];
  const R = (x, y, w, h, a) => `<rect x="${x * S}" y="${y * S}" width="${w * S}" height="${h * S}" ${a}/>`;
  const T = (x, y, t, a = '') => `<text x="${x * S}" y="${y * S}" ${a}>${t}</text>`;
  // chão: corpo 20×5 + recantos
  out.push(`<path d="M0 0H${20 * S}V${10 * S}H${15 * S}V${5 * S}H${5 * S}V${10 * S}H0Z" fill="#fbfaf7"/>`);
  out.push(R(5.15, 5.05, 9.7, 4.95, 'fill="url(#ext)"'));
  out.push(T(10, 7.6, 'EXTERIOR', `font-size="${f * 1.2}" fill="#9a968d" text-anchor="middle" letter-spacing="8"`));
  // zonas no chão
  const r = by('R'), po = by('POSTO');
  out.push(R(r.x, r.y, r.largura, r.profundidade, `fill="${ZONAS.reserva.claro}" stroke="${ZONAS.reserva.cor}" stroke-width="3" stroke-dasharray="14 9"`));
  out.push(T(r.x + r.largura / 2, r.y + .32, 'R', `font-size="${f * 1.1}" text-anchor="middle" font-weight="800" fill="#8a3c00"`), T(r.x + r.largura / 2, r.y + .32 + f * .009, 'obras', `font-size="${f * .6}" text-anchor="middle" font-weight="700" fill="#8a3c00"`));
  out.push(R(po.x, po.y, po.largura, po.profundidade, `fill="${ZONAS.posto.claro}" stroke="${ZONAS.posto.cor}" stroke-width="3" stroke-dasharray="12 8"`));
  out.push(R(po.x + .05, po.y + po.profundidade - .65, 1.2, .6, `fill="#d9c7a6" stroke="#6d5b3c" stroke-width="2"`));   // secretária 1200×600, encostada à parede da frente
  out.push(T(po.x + po.largura / 2, po.y + .4, 'POSTO', `font-size="${f * .9}" font-weight="700" text-anchor="middle" fill="#24467a"`));
  out.push(T(po.x + po.largura / 2, po.y + .4 + f * .007, '1,30×1,55 m', `font-size="${f * .5}" text-anchor="middle" fill="#24467a"`));
  // paletes
  for (const p of pal) {
    const pq = p.largura < 1, ps = pq ? .55 : 1;   // paletes pequenas (650×650): letra mais pequena
    out.push(R(p.x + .03, p.y + .03, p.largura - .06, p.profundidade - .06, `fill="${ZONAS.palete.claro}" stroke="${ZONAS.palete.cor}" stroke-width="${pq ? 2.5 : 3}"`));
    out.push(T(p.x + p.largura / 2, p.y + p.profundidade / 2 + (o.dims ? -.02 : .08) * ps, p.codigo, `font-size="${f * 1.25 * ps}" font-weight="800" text-anchor="middle" fill="#6b5200"`));
    if (o.dims) out.push(T(p.x + p.largura / 2, p.y + p.profundidade / 2 + .2 * ps, pq ? '650×650' : '1200×1200', `font-size="${f * .72 * ps}" text-anchor="middle" fill="#6b5200"`));
  }
  out.push(R(4.75, 1.535, 9.6, .045, 'fill="#e0a800"'));   // só à frente de P1–P8   // linha amarela à frente das paletes
  // estantes
  for (const e of est) {
    const z = ZONAS[zona(e.codigo)], v2 = vert(e);
    out.push(R(e.x, e.y, e.largura, e.profundidade, `fill="${z.claro}" stroke="${z.cor}" stroke-width="3.5"`));
    // traços dos níveis (só um traço central a lembrar a estante)
    const cx = (e.x + e.largura / 2) * S, cy = (e.y + e.profundidade / 2) * S;
    const big = e.niveis === 2, fs1 = Math.min(f * (big ? 1.5 : 1.15), (v2 ? e.largura : e.profundidade) * S * (o.dims ? .42 : .7));
    const t1 = `<tspan font-weight="800" fill="${z.cor}">${e.codigo}</tspan>`;
    const t2 = o.dims ? `<tspan x="0" dy="${fs1 * 1.0}" font-size="${fs1 * .78}" fill="#333">${mm(e)}${big ? ' · 2 n.' : ''}</tspan>` : '';
    out.push(`<text transform="translate(${cx} ${cy}) rotate(${v2 ? -90 : 0})" font-size="${fs1}" text-anchor="middle" y="${o.dims ? -fs1 * .12 : fs1 * .35}">${t1}${t2}</text>`);
  }
  // paredes e porta (porta de 1,80 m em duas folhas, de 6,90 a 8,70)
  const W = 'stroke="#2b2d31" stroke-width="12" fill="none" stroke-linecap="square"';
  out.push(`<path d="M${5 * S} ${5 * S}H${6.9 * S}M${8.7 * S} ${5 * S}H${15 * S}V${10 * S}H${20 * S}V0H0V${10 * S}H${5 * S}V${5 * S}" ${W}/>`);
  out.push(R(6.9, 4.94, 1.8, .12, 'fill="#1faa4a"'));
  out.push(`<path d="M${7.8 * S} ${5 * S}A${.9 * S} ${.9 * S} 0 0 0 ${6.9 * S} ${4.1 * S}V${5 * S}M${7.8 * S} ${5 * S}A${.9 * S} ${.9 * S} 0 0 1 ${8.7 * S} ${4.1 * S}V${5 * S}" fill="none" stroke="#1faa4a" stroke-width="2" stroke-dasharray="8 6"/>`);
  out.push(T(7.8, 5.5, 'PORTA 1,80 m', `font-size="${f * 1.05}" font-weight="700" text-anchor="middle" fill="#127a33"`));
  // pilares por cima das paredes
  for (const p of pil) out.push(R(p.x, p.y, p.largura, p.profundidade, 'fill="url(#pil)" stroke="#2b2d31" stroke-width="3"'));
  // cotas
  for (const c of o.cotas || []) out.push(cota(...c, f));
  const vb = [v.x0 * S, v.y0 * S, (v.x1 - v.x0) * S, (v.y1 - v.y0) * S].join(' ');
  return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
    <defs><pattern id="ext" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="30" height="30" fill="#ecebe6"/><line x1="0" y1="0" x2="0" y2="30" stroke="#d6d3cb" stroke-width="6"/></pattern>
    <pattern id="pil" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="#9aa0a8"/><line x1="0" y1="0" x2="0" y2="14" stroke="#4a4e55" stroke-width="5"/></pattern>
    <marker id="seta" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="#c4161c"/></marker></defs>
    ${out.join('\n')}</svg>`;
}
// cota de (x1,y1) a (x2,y2); texto ao meio (vertical roda o texto)
function cota(x1, y1, x2, y2, txt, f, k = 1) {
  const ver = Math.abs(x2 - x1) < 1e-6, fs = f * 1.25 * k;
  const mx = (x1 + x2) / 2 * S, my = (y1 + y2) / 2 * S;
  const ext = ver ? `<path d="M${(x1 - .09) * S} ${y1 * S}h${.18 * S}M${(x2 - .09) * S} ${y2 * S}h${.18 * S}" stroke="#c4161c" stroke-width="2"/>`
    : `<path d="M${x1 * S} ${(y1 - .09) * S}v${.18 * S}M${x2 * S} ${(y2 - .09) * S}v${.18 * S}" stroke="#c4161c" stroke-width="2"/>`;
  const w = txt.length * fs * .58 + fs * .7;
  const tx = ver ? `<g transform="translate(${mx} ${my}) rotate(-90)"><rect x="${-w / 2}" y="${-fs * .72}" width="${w}" height="${fs * 1.35}" rx="4" fill="#fff" stroke="#c4161c" stroke-width="1.5"/><text font-size="${fs}" text-anchor="middle" y="${fs * .33}" font-weight="700" fill="#c4161c">${txt}</text></g>`
    : `<g transform="translate(${mx} ${my})"><rect x="${-w / 2}" y="${-fs * .72}" width="${w}" height="${fs * 1.35}" rx="4" fill="#fff" stroke="#c4161c" stroke-width="1.5"/><text font-size="${fs}" text-anchor="middle" y="${fs * .33}" font-weight="700" fill="#c4161c">${txt}</text></g>`;
  return `<g><line x1="${x1 * S}" y1="${y1 * S}" x2="${x2 * S}" y2="${y2 * S}" stroke="#c4161c" stroke-width="2" marker-start="url(#seta)" marker-end="url(#seta)"/>${ext}${tx}</g>`;
}
// cadeia de cotas horizontais/verticais por posições
const cadeiaH = (y, xs, f, k, minTxt = .25) => xs.slice(1).map((x, i) => [xs[i], y, x, y, (x - xs[i]) >= minTxt ? n2(x - xs[i]) : '', k]).filter(c => c[4]);
const cadeiaV = (x, ys, f, k, minTxt = .25) => ys.slice(1).map((y, i) => [x, ys[i], x, y, (y - ys[i]) >= minTxt ? n2(y - ys[i]) : '', k]).filter(c => c[4]);

/* ---------- página 2: planta geral ---------- */
const fimFila = l => Math.max(...est.filter(e => e.codigo[0] === l).map(e => e.y + e.profundidade));
const geral = planta({ x0: -1.5, y0: -1.75, x1: 21.5, y1: 11.1 }, { dims: false, f: 21, cotas: [
  [0, -1.35, 20, -1.35, '20,00 m', 1.15],
  ...cadeiaH(-.65, [0, .30, 3.10, 4.60, 4.75, 14.35, 15.25, 17.15, 19.05, 20], 0, .95, .5),
  [20.8, 0, 20.8, 5, '5,00 m', 1.1], [20.8, 5, 20.8, 10, '5,00 m', 1.1],
  [-.75, 4, -.75, 10, 'R · 6,00 m', 1], ...cadeiaV(-.75, [0, 1, 3.8], 0, .9, .5),
  [12.55, 1.5, 12.55, 4.1, 'Corredor 2,60 m', 1.05], [2.45, .9, 2.45, 4, '3,10', 1],
  ...cadeiaH(6.05, [5.5, 6.9, 8.7, 10.0], 0, .85, .25), ...cadeiaH(6.05, [10.5, 13.3, 14.2, 15.0], 0, .85, .25),
  [15.3, .9, 15.3, 3.15, '2,25', 1] ] });

/* ---------- páginas 3 e 4: recantos ---------- */
const xsEsq = [0, .63, 2.22, 2.67, 3.13, 4.55, 5];
const recEsq = planta({ x0: -.95, y0: 3.35, x1: 6.2, y1: 10.95 }, { dims: true, f: 11, cotas: [
  ...cadeiaH(10.45, xsEsq, 0, 1, .3),
  [-.5, 4, -.5, 10, '6,00', 1],
  ...['G', 'H', 'I'].map((l, i) => { const x = [1.95, 3.4, 4.3][i], y = fimFila(l); return [x, y, x, 10, n2(10 - y), .95]; }).filter(c => 10 - c[1] > .2), [5.45, 4.8, 5.45, 10, '5,20', .9] ] });
const xsDir = [15, 15.6, 16.85, 17.45, 18.05, 19.35, 20];
const recDir = planta({ x0: 14.3, y0: 2.75, x1: 21.0, y1: 10.95 }, { dims: true, f: 11, cotas: [
  ...cadeiaH(10.45, xsDir, 0, 1, .3),
  ...cadeiaV(14.6, [5.0, 5.5, 6.3, 9.9], 0, .9, .3), [20.55, 3.25, 20.55, 4.45, '1,20', .9], [20.55, 5.35, 20.55, 9.9, '4,55', .9],
  ...['C', 'D', 'E', 'F'].map((l, i) => { const x = [16.2, 16.6, 18.3, 18.7][i], y = fimFila(l); return [x, y, x, 10, n2(10 - y), .95]; }).filter(c => 10 - c[1] > .2) ] });

/* ---------- textos ---------- */
const PARA = {
  A: ['A1 na parede esquerda; A2–A3 e A4–A5 na parede do fundo, entre pilares; A6 na parede direita', 'grande', 'Caixas grandes. A1 e A2 com 3 níveis. A3: no nível de cima, 65 tubos de arrumação 100×100 (13 na horizontal × 5 em altura).'],
  B: ['Parede da frente, do pilar à esquina do recanto (10,50 a 15,00 m)', 'grande', 'B1: caixas grandes. B2–B3 (4 níveis): peças.'],
  C: ['Recanto direito, parede junto à porta, de pilar a pilar', 'medio', 'C2–C3: material médio. C1 (800×400): peças.'],
  D: ['Recanto direito, ilha (lado do 1.º corredor)', 'medio', 'Material médio.'],
  E: ['Recanto direito, ilha (lado do 2.º corredor)', 'mpecas', 'Material médio e peças.'],
  F: ['Recanto direito, encostada à parede da direita, antes do pilar', 'mpecas', 'Material médio e peças.'],
  R: ['Zona das obras, parede esquerda, do pilar ao fundo', 'reserva', 'Material das obras. Não é stock.'],
  G: ['Recanto esquerdo, ilha (lado da zona das obras)', 'pequeno', 'Peças pequenas.'],
  H: ['Recanto esquerdo, ilha (lado da parede de 5 m)', 'pequeno', 'Peças pequenas.'],
  I: ['Recanto esquerdo, encostada à parede de 5 m', 'pequeno', 'Peças pequenas.'] };
const fila = l => est.filter(e => e.codigo[0] === l);
const ordem = l => fila(l).map(e => `<b>${e.codigo}</b> ${mm(e)}`).join(' · ');
const nivs = l => [...new Set(fila(l).map(e => e.niveis))].join(' / ');
const tabFila = ls => `<table class="t"><tr><th>Fila</th><th>Encostada a / posição</th><th>Estantes, ${/[AB]/.test(ls[0]) ? 'da esquerda para a direita' : 'a partir do corredor principal'} (comprimento × fundo, mm)</th><th>Níveis</th><th>Material</th></tr>
  ${ls.map(l => { const z = ZONAS[PARA[l][1]]; return `<tr><td><span class="let" style="background:${z.cor}">${l}</span></td><td>${PARA[l][0]}</td><td>${ordem(l)}<div class="mut">Total ${n2(fila(l).reduce((s, e) => s + comp(e) / 1000, 0))} m${/[ABFR]/.test(l) ? '' : ` · folga ao fundo ${n2(10 - fimFila(l))} m`}</div></td><td>${nivs(l)}</td><td><b style="color:${z.cor}">${z.nome}</b></td></tr>`; }).join('')}</table>`;

const legenda = `<div class="leg">${['grande', 'medio', 'mpecas', 'pequeno', 'palete', 'reserva', 'posto', 'pilar'].map(k => `<span><i style="background:${ZONAS[k].claro};border-color:${ZONAS[k].cor}"></i>${ZONAS[k].nome}</span>`).join('')}</div>`;
const cab = (n, tit, sub) => `<header><div><b>SYTALMAD · Armazém</b><span>Disposição das estantes · com os pilares medidos · dez. 2026</span></div><div class="pg">${n} / 5</div></header><h1>${tit}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}`;

// contagem por medida
const porMedida = {};
est.forEach(e => { const k = mm(e) + '|' + e.niveis; (porMedida[k] = porMedida[k] || []).push(e.codigo); });

const n2n = est.filter(e => e.niveis === 2).length;
const html = `<!DOCTYPE html><html lang="pt-PT"><head><meta charset="utf-8"><title>Armazém SYTALMAD · disposição das estantes</title>
<style>
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,sans-serif;color:#17191c;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.p{width:297mm;height:210mm;padding:9mm 11mm 8mm;page-break-after:always;position:relative;overflow:hidden;display:flex;flex-direction:column}
.p:last-child{page-break-after:auto}
header{display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #17191c;padding-bottom:2mm;margin-bottom:3mm;font-size:9pt}
header b{background:#ffc400;padding:1mm 2.5mm;border-radius:1.5mm;margin-right:3mm;font-weight:800}
header span{color:#5d6168}
.pg{color:#5d6168;font-weight:600}
h1{font-size:17pt;margin:0 0 1mm;letter-spacing:-.2px}
.sub{margin:0 0 2.5mm;color:#4a4e55;font-size:9.5pt;line-height:1.35}
svg{display:block;width:100%;height:100%}
.leg{display:flex;flex-wrap:wrap;gap:1.5mm 5mm;font-size:8.5pt;margin-top:2mm}
.leg span{display:flex;align-items:center;gap:1.5mm}
.leg i{display:inline-block;width:5mm;height:3.5mm;border:1.6px solid;border-radius:.8mm}
.t{width:100%;border-collapse:collapse;font-size:8.6pt;line-height:1.3}
.t th{text-align:left;color:#5d6168;font-weight:600;font-size:7.8pt;border-bottom:1.5px solid #17191c;padding:1.2mm 1.5mm}
.t td{border-bottom:1px solid #d8d6d0;padding:1.3mm 1.5mm;vertical-align:top}
.let{display:inline-block;min-width:7mm;padding:.6mm 1.2mm;border-radius:1.2mm;color:#fff;font-weight:800;text-align:center;font-size:10pt}
.mut{color:#6b6f76;font-size:7.6pt;margin-top:.6mm}
.dois{display:grid;grid-template-columns:1fr 1fr;gap:6mm;flex:1;min-height:0}
.lado{display:grid;grid-template-columns:150mm 1fr;grid-template-rows:minmax(0,1fr);gap:5mm;flex:1;min-height:0}.lado>div:first-child{min-height:0;height:100%}
.caixa{border:1px solid #d8d6d0;border-radius:2mm;padding:2.5mm 3mm;font-size:8.6pt;line-height:1.38;background:#faf9f6}
.caixa h3{margin:0 0 1.5mm;font-size:10pt}
.caixa ul{margin:0;padding-left:4mm}.caixa li{margin-bottom:.8mm}
.img{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:#dcdad4;border-radius:2mm;overflow:hidden}
.img img{max-width:100%;max-height:100%;display:block}
.kp{display:flex;gap:7mm;margin:0 0 2.5mm}
.kp div{display:flex;flex-direction:column}.kp b{font-size:15pt;line-height:1}.kp span{font-size:7.8pt;color:#5d6168}
.nota{font-size:7.8pt;color:#5d6168;margin-top:1.5mm}
.zonas{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-top:3mm}
.zonas div{border-left:5px solid;padding:1.5mm 2.5mm;background:#faf9f6;border-radius:0 2mm 2mm 0;font-size:8.3pt;line-height:1.35}
.zonas b{display:block;font-size:9.5pt;margin-bottom:.5mm}
</style></head><body>

<section class="p">${cab(1, 'Maquete 3D', 'Disposição refeita com os pilares medidos e a porta nova (1,80 m). As mesmas 39 estantes; nenhuma fica encostada a um pilar. Paletes e caixas grandes à volta do corredor principal (2,6 m); peças nos dois recantos.')}
<div class="kp"><div><b>${est.length - fila('R').length} + ${fila('R').length}</b><span>estantes de stock + das obras (${[4, 3, 2].map(n => `${est.filter(e => e.niveis === n).length} de ${n} níveis`).join(' · ')})</span></div><div><b>8 + 7</b><span>lugares de palete 1200×1200 e 650×650</span></div><div><b>2,60 m</b><span>corredor principal</span></div><div><b>1,25–1,42 m</b><span>corredores dos recantos</span></div><div><b>20 × 5 m</b><span>+ 2 recantos de 5 × 5 m</span></div></div>
<div class="img"><img src="maquete-3d.png"></div>
<div class="zonas">
  <div style="border-color:${ZONAS.grande.cor}"><b>A1–A6 · B1: caixas grandes</b>Estantes de 2 níveis, 900 de fundo, entre pilares. Chega-se com o porta-paletes.</div>
  <div style="border-color:${ZONAS.medio.cor}"><b>C · D: material médio</b>E · F1: material médio e peças. R1–R3: obras (não é stock).</div>
  <div style="border-color:${ZONAS.pequeno.cor}"><b>G · H · I · B2–B3: peças pequenas</b>Recanto esquerdo, estantes estreitas de 4 níveis.</div>
  <div style="border-color:${ZONAS.palete.cor}"><b>Paletes</b>P1–P8 (1200×1200) na parede do fundo, a 0,30 m da parede. P9–P15 (650×650) no recanto direito, do pilar ao fundo.</div>
</div></section>

<section class="p">${cab(2, 'Planta geral cotada', 'Vista de cima. Medidas em metros, a partir das paredes interiores. As letras são as das etiquetas de cada estante (na app: localização).')}
<div style="flex:1;min-height:0">${geral}</div>${legenda}
<p class="nota">Pilares a cinzento tracejado. D, E, G e H começam a <b>4,00 m da parede do fundo</b>. A fila <b>C</b> vai do pilar da esquina ao pilar do canto do fundo e <b>I6</b> encosta ao fundo do recanto. R1–R3 são as estantes da zona das obras (não são stock); P9–P15 são paletes de 650×650. Medidas de cada estante nas páginas 3 e 4.</p></section>

<section class="p">${cab(3, 'Recanto esquerdo: filas G, H, I e zona das obras R1–R3', 'Estantes desenhadas à escala, com o código e a medida (comprimento × fundo, mm). A 1.ª estante de cada fila (G1, H1, I1) fica junto ao corredor principal.')}
<div class="lado"><div>${recEsq}</div><div style="display:flex;flex-direction:column;gap:3mm">
${tabFila(['G', 'H', 'I', 'R'])}</div></div></section>

<section class="p">${cab(4, 'Recanto direito: filas C, D, E, F1 e paletes P9–P15', 'Estantes desenhadas à escala, com o código e a medida (comprimento × fundo, mm). A 1.ª estante de cada fila (C1, D1, E1, F1) fica junto ao corredor principal.')}
<div class="lado"><div>${recDir}</div><div style="display:flex;flex-direction:column;gap:3mm">
${tabFila(['C', 'D', 'E', 'F'])}</div></div></section>

<section class="p">${cab(5, 'Letras, medidas e material a guardar em cada zona', '')}
<div class="dois"><div>${tabFila(['A', 'B'])}<div style="height:3mm"></div>
<table class="t"><tr><th>Zona</th><th>Onde</th><th>Medida</th><th>Para quê</th></tr>
<tr><td><span class="let" style="background:${ZONAS.palete.cor}">P1–P8</span></td><td>Parede do fundo, de 4,75 a 14,35 m, a 0,30 m da parede</td><td>8 × 1200×1200 (9,60 m)</td><td>Paletes; a que chega fica num lugar livre até ser conferida. Linha amarela no chão à frente.</td></tr>
<tr><td><span class="let" style="background:${ZONAS.reserva.cor}">R</span></td><td>Parede esquerda, do corredor ao fundo do recanto</td><td>6000×800</td><td>Zona das obras, com as estantes R1–R3 (do pilar da parede esquerda até ao fundo). Não é stock.</td></tr>
<tr><td><span class="let" style="background:${ZONAS.palete.cor}">P9–P15</span></td><td>Recanto direito, parede da direita, do pilar ao fundo</td><td>7 × 650×650 (4,55 m)</td><td>Paletes pequenas.</td></tr>
<tr><td><span class="let" style="background:${ZONAS.posto.cor}">POSTO</span></td><td>Ao lado da porta, entre o pilar da esquina e a porta</td><td>1,30 × 1,55 m</td><td>Secretária 1200×600, cadeira, tablet, pistola, impressora de etiquetas. Vê-se quem entra.</td></tr></table>
<div class="caixa" style="margin-top:3mm"><h3>Regras de arrumação</h3><ul>
<li>O que sai mais vai para as <b>primeiras estantes de cada fila</b> (C1, D1, G1, H1…), junto ao corredor principal, nos <b>níveis 2 e 3</b>.</li>
<li><b>Pesados em baixo</b>; pouco usados ao fundo dos recantos.</li>
<li>Corredor principal (2,60 m) sempre livre: é por onde passa o porta-paletes.</li>
<li>Depois de arrumar, atribuir a localização a cada artigo na app (Mapa) e imprimir as etiquetas.</li></ul></div></div>
<div><table class="t"><tr><th>Medida (mm)</th><th>Níveis</th><th>Qtd</th><th>Estantes</th></tr>
${Object.entries(porMedida).map(([k, l]) => { const [m, n] = k.split('|'); return `<tr><td><b>${m}</b></td><td>${n}</td><td>${l.length}</td><td>${l.join(', ')}</td></tr>`; }).join('')}
<tr><td colspan="2"><b>Total</b></td><td><b>${est.length}</b></td><td></td></tr></table>
<p class="nota">Todas as estantes com 1800 mm de altura. R1–R3 são das obras (não são stock).</p>
<table class="t" style="margin-top:2.5mm"><tr><th>Letra</th><th>Estantes</th><th>Onde</th><th>Material a guardar</th></tr>
${['C', 'D', 'E', 'F', 'G', 'H', 'I', 'R'].map(l => { const z = ZONAS[PARA[l][1]], f = fila(l); return `<tr><td><span class="let" style="background:${z.cor}">${l}</span></td><td>${f.length > 1 ? f[0].codigo + '–' + f[f.length - 1].codigo : f[0].codigo}</td><td>${PARA[l][0]}</td><td><b style="color:${z.cor}">${z.nome}</b></td></tr>`; }).join('')}</table>
</div></div></section>

</body></html>`;
fs.writeFileSync(__dirname + '/armazem.html', html);
console.log('ok', est.length, 'estantes');
