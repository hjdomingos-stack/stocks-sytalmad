"use strict";
/* =====================================================================
   Layout do armazém como ficou montado (dezembro de 2026, com os pilares)
   - Fonte única do layout: usado no modo demonstração (demo.js) e para
     gerar supabase/layout_armazem.sql (ferramentas/layout_para_sql.js).
   - Medidas em metros. x da esquerda (parede I) para a direita (parede B);
     y da parede do fundo (A, em cima no mapa) para a frente (porta).
     x,y = canto de cima à esquerda; largura = medida em x; profundidade = em y.
   - Planta: corpo de 20 × 5 m + dois recantos de 5 × 5 m em baixo; entre
     os recantos é exterior. Porta de 1,80 m (duas folhas) na parede da frente.
   - Pilares medidos: elementos do tipo "parede" com código PILAR-n.
   - Campos a mais em alguns elementos:
       stock: false  → estante que não guarda stock (R1–R3, material das
                       obras): não se lhe atribuem artigos (também no SQL);
       tubos: { nivel, linhas, colunas } → nesse nível a estante tem tubos de
                       arrumação, cada um uma localização (A3: 5 × 13 tubos,
                       códigos A3.A1 a A3.E13; letra = linha de cima para
                       baixo, número = coluna da esquerda para a direita).
   - removidos: códigos de elementos que existiam e deixaram de existir; o
     SQL gerado apaga-os (os artigos que lá estavam ficam sem localização).
   - Descrição: docs/layout-armazem.md. Maquete 3D: docs/maquete-armazem.html.
     PDF da disposição: docs/layout-pilares/.
   Para mudar o layout: editar abaixo, correr o gerador do SQL, subir
   VERSAO_DEMO em dados.js e correr o SQL no Supabase (ou mexer no mapa da
   app, em modo Editar).
   ===================================================================== */
const LAYOUT_ARMAZEM = (() => {
  // tipos de estante: [comprimento, fundo, níveis]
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
  const muda = (codigo, campos) => Object.assign(els.find(e => e.codigo === codigo), campos);

  // A: caixas grandes encostadas às paredes do corpo, entre pilares
  filaV("A", 1.0, "g", () => 0);                 // A1: parede esquerda, entre o canto e o pilar
  filaH("A", .30, "gi", () => 0);                // A2–A3: parede do fundo, 1.º vão (0,25 a 4,70)
  filaH("A", 15.25, "hh", () => 0);              // A4–A5: parede do fundo, último vão (15,15 a 19,60)
  filaV("A", .40, "g", f => 20 - f);             // A6: parede direita, abaixo do pilar do canto
  muda("A1", { niveis: 3 }); muda("A2", { niveis: 3 });
  muda("A3", { rotulo: "Nível 2: 65 tubos", tubos: { nivel: 2, linhas: 5, colunas: 13 } });
  // B: parede da frente, do pilar (10,50) à esquina do recanto direito (15,00)
  filaH("B", 10.5, "gde", f => 5 - f);
  // recanto direito
  filaV("C", 5.5, "ecc", () => 15);              // C1 encosta ao pilar da esquina; C3 ao pilar do canto do fundo
  filaV("D", 4, "ccc", f => 17.45 - f); filaV("E", 4, "ccc", () => 17.45);
  filaV("F", 3.25, "a", f => 20 - f);            // F1: parede direita, antes do pilar
  // recanto esquerdo
  filaV("G", 4, "aaaae", f => 2.67 - f); filaV("H", 4, "ffffee", () => 2.67);
  filaV("I", 4.8, "aeeeee", f => 5 - f);         // I6 encosta à parede do fundo do recanto
  // R1–R3: estantes da zona das obras (não são stock), parede esquerda, do pilar (5,25) ao fundo
  estante("R", "a", 0, 5.25, true);              // R1 encostada ao pilar
  estante("R", "b", 0, 6.8, true);               // R2 junto à R3
  estante("R", "b", 0, 8.4, true);               // R3 encostada à parede do fundo
  for (const c of ["R1", "R2", "R3"]) muda(c, { rotulo: "Obras", stock: false });
  // paletes: P1–P8 (1200×1200) a 0,30 da parede do fundo (os pilares saem 0,25);
  // P9–P15 (650×650) no recanto direito, do pilar da parede direita ao pilar do canto do fundo
  for (let i = 0; i < 8; i++) el("P" + (i + 1), "palete", 4.75 + i * 1.2, .30, 1.2, 1.2);
  for (let i = 0; i < 7; i++) el("P" + (i + 9), "palete", 19.35, 5.35 + i * .65, .65, .65, "650×650");
  el("POSTO", "zona", 5.55, 3.4, 1.3, 1.55, "Posto");             // ao lado da porta, entre o pilar da esquina e a porta
  el("PORTA", "porta", 6.9, 4.85, 1.8, .3, "Porta");
  el("PAREDE-1", "parede", 5, 4.9, 1.9, .15); el("PAREDE-2", "parede", 8.7, 4.9, 6.3, .15);   // parede da frente (com a porta)
  el("PAREDE-3", "parede", 5, 5, .15, 5);   el("PAREDE-4", "parede", 14.85, 5, .15, 5);      // paredes dos recantos
  // pilares medidos (largura ao longo da parede × quanto sai)
  [[0, 0, .25, .25], [4.70, 0, .5, .25], [9.70, 0, .5, .25], [14.65, 0, .5, .25], [19.75, 0, .25, .30],
   [0, 4.75, .25, .5], [19.66, 4.80, .34, .5], [5.0, 4.5, .5, .5], [10.0, 4.6, .5, .4], [15, 5, .34, .5],
   [15, 9.9, .34, .1], [19.66, 9.9, .34, .1]].forEach(([x, y, w, d], i) => el("PILAR-" + (i + 1), "parede", x, y, w, d, "Pilar"));
  el("EXTERIOR", "zona", 5.15, 5.05, 9.7, 4.95, "Exterior", null, "#dcd9d2");
  el("CORREDOR", "texto", 7.5, 2.3, 5, .8, "Corredor principal");
  // deixaram de existir: E4 (as estantes de 800 foram para C1 e B3), F2–F4 (são agora as R1–R3, das obras)
  // e a zona reservada R (passou a ter as estantes R1–R3, que já dizem «Obras»)
  return { armazem: { largura: 20, profundidade: 10 }, elementos: els, removidos: ["E4", "F2", "F3", "F4", "R"] };
})();
