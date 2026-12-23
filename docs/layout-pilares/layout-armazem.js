"use strict";
/* Layout do armazém com os pilares medidos e a porta nova (dez. 2026; rascunho, ainda não está na app).
   Medidas em metros. x da esquerda (parede I) para a direita (parede B); y da parede do fundo (A) para a frente.
   Regra: nenhuma estante encosta num pilar; onde há pilar numa parede, as estantes ficam entre pilares. */
const LAYOUT_ARMAZEM = (() => {
  const T = { a: [1.2, .45, 4], b: [1.6, .63, 4], c: [1.8, .6, 4], d: [.9, .44, 4], e: [.8, .4, 4], f: [.9, .46, 4],
              g: [2.8, .9, 2], h: [1.9, .9, 2], i: [1.5, .9, 2] };
  const els = [], conta = {};
  const r2 = v => Math.round(v * 100) / 100;
  const el = (codigo, tipo, x, y, largura, profundidade, rotulo = "", niveis = null, cor = null) =>
    els.push({ id: "L-" + codigo, codigo, tipo, x: r2(x), y: r2(y), largura: r2(largura), profundidade: r2(profundidade), rotulo, niveis, rotacao: 0, cor });
  const estante = (fila, k, x, y, vertical) => {
    const [c, f, n] = T[k]; conta[fila] = (conta[fila] || 0) + 1;
    el(fila + conta[fila], "estante", x, y, vertical ? f : c, vertical ? c : f, "", n);
  };
  // fila horizontal a partir de x0 (yf(fundo) dá o y); fila vertical a partir de y0 (xf(fundo) dá o x)
  const filaH = (fila, x0, seq, yf) => { let x = x0; for (const k of seq){ estante(fila, k, x, yf(T[k][1]), false); x += T[k][0]; } };
  const filaV = (fila, y0, seq, xf) => { let y = y0; for (const k of seq){ estante(fila, k, xf(T[k][1]), y, true); y += T[k][0]; } };

  // A: caixas grandes encostadas às paredes do corpo, entre pilares
  filaV("A", 1.0, "g", () => 0);                 // A1: parede I (esquerda), entre o canto e o pilar
  filaH("A", .30, "gi", () => 0);                // A2–A3: parede A, 1.º vão (0,25 a 4,70)
  filaH("A", 15.25, "hh", () => 0);              // A4–A5: parede A, último vão (15,15 a 19,60)
  filaV("A", .40, "g", f => 20 - f);             // A6: parede B (direita), abaixo do pilar do canto
  // B: parede da frente, à direita do pilar E (10,50 a 15,00)
  filaH("B", 10.5, "gde", f => 5 - f);   // B1 encosta ao pilar; B3 (800×400) acaba na esquina do recanto (15,00)
  // recanto direito: C contorna o pilar da esquina (5,00 a 5,50) e vai até ao pilar do canto do fundo; F contorna o pilar da parede B (4,80 a 5,30)
  filaV("C", 5.5, "ecc", () => 15);   // C1 encosta ao pilar da esquina; C3 ao pilar do canto do fundo (sem espaço livre)
  filaV("D", 4, "ccc", f => 17.45 - f); filaV("E", 4, "ccc", () => 17.45);   // E3: 1800×600 no lugar das duas de 800×400 (uma foi para C1, a outra é B3)
  filaV("F", 3.25, "a", f => 20 - f);          // F1: recanto direito, antes do pilar da parede B
  // R1–R3: estantes da zona R (obras; não são stock), encostadas à parede esquerda, do pilar (5,25) até ao fundo
  estante("R", "a", 0, 5.25, true);              // R1 encostada ao pilar da parede esquerda
  estante("R", "b", 0, 6.8, true);               // R2 junto à R3
  estante("R", "b", 0, 8.4, true);               // R3 encostada à parede do fundo do recanto
  // recanto esquerdo (sem pilares que estorvem)
  filaV("G", 4, "aaaae", f => 2.67 - f); filaV("H", 4, "ffffee", () => 2.67); filaV("I", 4.8, "aeeeee", f => 5 - f);   // I6 encosta à parede do fundo do recanto
  // paletes: afastadas 0,30 da parede A por causa dos pilares (saem 0,25)
  for (let i = 0; i < 8; i++) el("P" + (i + 1), "palete", 4.75 + i * 1.2, .30, 1.2, 1.2);
  // paletes pequenas 650×650 no recanto direito, encostadas à parede B, do pilar (5,30) ao pilar do canto do fundo (9,90)
  for (let i = 0; i < 7; i++) el("P" + (i + 9), "palete", 19.35, 5.35 + i * .65, .65, .65);
  el("R", "zona", 0, 4, .8, 6, "Obras");                          // zona das obras (com R1–R3)
  // níveis reais: A1 e A2 com 3 níveis; A3 com 2 níveis e tubos de arrumação no de cima
  for (const c of ["A1", "A2"]) els.find(e => e.codigo === c).niveis = 3;
  els.find(e => e.codigo === "A3").rotulo = "Nível 2: 65 tubos 100×100 (13 × 5)";
  el("POSTO", "zona", 5.55, 3.4, 1.3, 1.55, "Posto");             // ao lado da porta, entre o pilar da esquina e a porta
  el("PORTA", "porta", 6.9, 4.85, 1.8, .3, "Porta");
  // pilares medidos (largura ao longo da parede × quanto sai)
  [[0, 0, .25, .25], [4.70, 0, .5, .25], [9.70, 0, .5, .25], [14.65, 0, .5, .25], [19.75, 0, .25, .30],
   [0, 4.75, .25, .5], [19.66, 4.80, .34, .5], [5.0, 4.5, .5, .5], [10.0, 4.6, .5, .4], [15, 5, .34, .5],
   [15, 9.9, .34, .1], [19.66, 9.9, .34, .1]].forEach(([x, y, w, d], i) => el("PILAR-" + (i + 1), "pilar", x, y, w, d));
  el("EXTERIOR", "zona", 5.15, 5.05, 9.7, 4.95, "Exterior", null, "#dcd9d2");
  return { armazem: { largura: 20, profundidade: 10 }, elementos: els };
})();
