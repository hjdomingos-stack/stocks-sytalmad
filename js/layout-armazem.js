"use strict";
/* =====================================================================
   Layout do armazém aprovado (maquete de dezembro de 2026)
   - Fonte única do layout: usado no modo demonstração (demo.js) e para
     gerar supabase/layout_armazem.sql (ferramentas/layout_para_sql.js).
   - Medidas em metros. x da esquerda para a direita, y do fundo (parede
     de cima no mapa) para a frente (porta). x,y = canto de cima à esquerda;
     largura = medida em x; profundidade = medida em y.
   - Planta: corpo de 20 × 5 m + dois recantos de 5 × 5 m em baixo; entre
     os recantos é exterior. Porta de 2 m na parede da frente (y = 5).
   - Descrição e motivos de cada fila: docs/layout-armazem.md.
     Maquete 3D: docs/maquete-armazem.html.
   Para mudar o layout: editar as filas abaixo, correr o gerador do SQL e
   correr o SQL no Supabase (ou mexer no mapa da app, em modo Editar).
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
  // fila horizontal: estantes lado a lado a partir de x0; yf(fundo) dá o y
  const filaH = (fila, x0, seq, yf) => { let x = x0; for (const k of seq){ estante(fila, k, x, yf(T[k][1]), false); x += T[k][0]; } };
  // fila vertical (recantos): começa no corredor principal (y0) e desce; xf(fundo) dá o x
  const filaV = (fila, y0, seq, xf) => { let y = y0; for (const k of seq){ estante(fila, k, xf(T[k][1]), y, true); y += T[k][0]; } };

  filaH("A", .05, "gh", () => 0);  filaH("A", 14.4, "ghd", () => 0);   // parede do fundo: caixas grandes (+ A5 900×440)
  filaH("B", 7.8, "ggi", f => 5 - f);                                   // parede da frente, à direita da porta: caixas grandes
  filaV("C", 4, "ccc", () => 15);      filaV("D", 4, "ccc", f => 17.45 - f);   // recanto direito
  filaV("E", 4, "ccee", () => 17.45);  filaV("F", 4, "bbaa", f => 20 - f);
  filaV("G", 4, "aaaae", f => 2.67 - f); filaV("H", 4, "ffffee", () => 2.67); // recanto esquerdo
  filaV("I", 4, "aeeeee", f => 5 - f);
  for (let i = 0; i < 8; i++) el("P" + (i + 1), "palete", 4.75 + i * 1.2, 0, 1.2, 1.2);   // paletes em frente à porta
  el("R", "zona", 0, 4, .8, 6, "Reservada");                     // zona reservada 6 × 0,8 m
  el("POSTO", "zona", 0, 1.25, 1.75, 2.4, "Posto");                  // posto do armazenista (secretária, tablet)
  el("PORTA", "porta", 5.5, 4.85, 2, .3, "Porta");
  el("PAREDE-1", "parede", 5, 4.9, .5, .15); el("PAREDE-2", "parede", 7.5, 4.9, 7.5, .15);   // parede da frente (com a porta)
  el("PAREDE-3", "parede", 5, 5, .15, 5);   el("PAREDE-4", "parede", 14.85, 5, .15, 5);      // paredes dos recantos
  el("EXTERIOR", "zona", 5.15, 5.05, 9.7, 4.95, "Exterior", null, "#dcd9d2");
  el("CORREDOR", "texto", 7.5, 2.3, 5, .8, "Corredor principal");
  return { armazem: { largura: 20, profundidade: 10 }, elementos: els };
})();
