"use strict";
/* =====================================================================
   Modo DEMONSTRAÇÃO: usado quando não há Supabase configurado (ou sem login).
   - Sem js/demo-dados.js: artigos fictícios (abaixo).
   - Com js/demo-dados.js (gerado por ferramentas/excel_para_supabase.py --demo,
     fica fora do Git porque tem dados reais): artigos reais da carga inicial,
     com algumas localizações atribuídas por palavra da descrição.
   O layout é o do armazém real (js/layout-armazem.js), com artigos de exemplo
   arrumados nalgumas estantes.
   ===================================================================== */
function dadosDemo(){
  let n = 0;
  const A = (c, d, f, s, m, v, loc, niv) => ({ c, d, f, s, m, v, loc, niv, u: "", e: "", je: false, obs: "", qi: s, di: "2026-01-05",
    ns: (n = (n * 7 + 5) % 23), qs: n * 3, cm: +(n * 0.4).toFixed(2), us: n ? "2026-11-" + pad2(1 + n % 28) : null, rot: s <= 0 ? "" : n ? "ATIVO" : "SEM SAÍDAS" });
  const artigos = [
    A("PAR3,5X13BEZ", "PARAFUSO 3,5X13 C/ BROCA CABEÇA EMBEBER ZINCADO (CX 1000)", "PARAFUSARIA SUL", 4200, 2000, .012, "L-G1", "1"),
    A("PAR3,9X19BQZ", "PARAFUSO 3,9X19 C/ BROCA CABEÇA QUEIJO ZINCADO (CX 1000)", "PARAFUSARIA SUL", 1500, 2000, .014, "L-G1", "1"),
    A("PAR4,8X25EZ", "PARAFUSO 4,8X25 S/ BROCA CABEÇA EMBEBER ZINCADO (CX 500)", "PARAFUSARIA SUL", 800, 500, .03, "L-G1", "2"),
    A("PARM5X50EI", "PARAFUSO M5X50 CABEÇA EMBEBER INOX", "PARAFUSARIA SUL", 230, 100, .21, "L-G1", "2"),
    A("REBITE4X11", "REBITE ALUMÍNIO 4X11MM (CX 500)", "FIXAÇÕES NORTE", 3, 2, 18.5, "L-G1", "3"),
    A("ANILHAM6", "ANILHA LISA M6 ZINCADA (CX 1000)", "FIXAÇÕES NORTE", 6, 2, 6.2, "L-G1", "3"),
    A("BUCHA6X30", "BUCHA NYLON 6X30MM (CX 500)", "FIXAÇÕES NORTE", 4, 2, 9.9, "L-G1", "4"),
    A("BROCAØ6", "BROCA MARTELO PERFURADOR Ø6MM", "FERRAMENTAS LDA", 8, 3, 3.4, "L-G2", "1"),
    A("BROCAØ8", "BROCA MARTELO PERFURADOR Ø8MM", "FERRAMENTAS LDA", 5, 3, 3.9, "L-G2", "1"),
    A("BROCAØ10", "BROCA MARTELO PERFURADOR Ø10MM", "FERRAMENTAS LDA", 2, 3, 4.6, "L-G2", "1"),
    A("BROCAHSS6,5", "BROCA HSS 6,5MM", "FERRAMENTAS LDA", 20, 10, 1.2, "L-G2", "2"),
    A("DISCO115X1", "DISCO CORTE INOX 115X1MM", "FERRAMENTAS LDA", 75, 50, .85, "L-G2", "2"),
    A("LAMINAX18", "LÂMINA X-ATO 18MM (PACK 10)", "FERRAMENTAS LDA", 12, 5, 2.1, "L-G2", "3"),
    A("ÓLEOCORTE", "ÓLEO DE CORTE 400ML", "QUÍMICOS & CIA", 9, 4, 6.5, "L-G2", "4"),
    A("ESPUMA750", "ESPUMA POLIURETANO PISTOLA 750ML", "QUÍMICOS & CIA", 14, 6, 7.9, "L-H1", "1"),
    A("SILICONE-BR", "SILICONE NEUTRO BRANCO 300ML", "QUÍMICOS & CIA", 30, 12, 3.2, "L-H1", "1"),
    A("SILICONE-TR", "SILICONE NEUTRO TRANSPARENTE 300ML", "QUÍMICOS & CIA", 4, 12, 3.2, "L-H1", "1"),
    A("FITA-DUPLA", "FITA DUPLA FACE ESPUMA 19MM", "QUÍMICOS & CIA", 22, 10, 4.4, "L-H1", "2"),
    A("LAVAMÃOS", "SABÃO LAVA-MÃOS OFICINA 4L", "QUÍMICOS & CIA", 3, 2, 11.9, "L-H1", "4"),
    A("MANETE-DTO-BB", "MANETE MINIMALISTA DIREITA BRANCO BRILHANTE", "ALUMÍNIOS XPTO", 2, 0, 11.52, "L-C1", "2"),
    A("MANETE-ESQ-BB", "MANETE MINIMALISTA ESQUERDA BRANCO BRILHANTE", "ALUMÍNIOS XPTO", 8, 0, 11.52, "L-C1", "2"),
    A("RODIZIO-N", "RODÍZIO JANELA CORRER NOVO", "ALUMÍNIOS XPTO", 75, 40, 4, "L-C1", "3"),
    A("FECHO-707-BR", "FECHO 707 BRANCO", "ALUMÍNIOS XPTO", 40, 20, 2.75, "L-C1", "3"),
    A("FECHO-707-PR", "FECHO 707 PRETO", "ALUMÍNIOS XPTO", 0, 20, 2.75, "L-C1", "3"),
    A("ESQ460", "ESQUADRO DE ALINHAMENTO 460", "ALUMÍNIOS XPTO", 150, 100, .9, "L-C2", "1"),
    A("VEDANTE-EPDM", "VEDANTE EPDM ROLO 100M", "VEDAÇÕES SA", 6, 3, 38, "L-C2", "2"),
    A("ESCOVA-5X5", "ESCOVA VEDAÇÃO 5X5 ROLO 250M", "VEDAÇÕES SA", 3, 2, 22, "L-C2", "2"),
    A("CHAPA-2000X1000", "CHAPA ALUMÍNIO 2000X1000X1,5", "METAIS & CHAPAS", 18, 10, 41, "L-P1", ""),
    A("CHAPA-3000X1500", "CHAPA ALUMÍNIO 3000X1500X2", "METAIS & CHAPAS", 7, 5, 88, "L-P2", ""),
    A("CX-GR", "CAIXA CARTÃO GRANDE", "EMBALAGENS LDA", 120, 50, .95, "L-P3", ""),
    A("CX-PE", "CAIXA CARTÃO PEQUENA", "EMBALAGENS LDA", 300, 100, .45, "L-P3", ""),
    A("MOLA-INOX-20", "MOLA INOX 20MM (SACO 50)", "FIXAÇÕES NORTE", 12, 5, 4.2, "L-A3", "C7"),      // num tubo da A3 (A3.C7)
    A("PERNO-M8X60", "PERNO ROSCADO M8X60 ZINCADO (SACO 25)", "FIXAÇÕES NORTE", 30, 10, 2.1, "L-A3", "B4"),
    A("ETIQ105X30", "ETIQUETAS TÉRMICAS 105X30 (ROLO 5000)", "EMBALAGENS LDA", 100, 20, 3.7, "", "")
  ];
  // layout real do armazém (js/layout-armazem.js); cópia para o modo demonstração poder mexer à vontade
  const elementos = JSON.parse(JSON.stringify(LAYOUT_ARMAZEM.elementos)), armazem = { ...LAYOUT_ARMAZEM.armazem };
  if (window.DADOS_DEMO){            // dados reais da carga inicial (só na pré-visualização privada)
    const R = window.DADOS_DEMO, porDesc = [["PARAFUSO", "L-G1"], ["BROCA", "L-G2"], ["SILICONE", "L-H1"], ["MANETE", "L-C1"], ["CHAPA", "L-P1"]];
    R.artigos.forEach(a => { const r = porDesc.find(([p]) => a.d.toUpperCase().startsWith(p)); if (r){ a.loc = r[1]; a.niv = r[1].includes("-P") ? "" : String(1 + (a.c.length % 4)); } });
    return { db: { artigos: R.artigos, obras: R.obras, kpi: R.kpi, orfaos: R.orfaos, inativos: [], geradoEm: Date.now(), origem: "demo-real", versao: VERSAO_DEMO }, layout: { armazem, elementos } };
  }
  return {
    db: { artigos, obras: ["202600239", "202600258", "Oficina", "Manutenção"], inativos: [], geradoEm: Date.now(), origem: "demo", versao: VERSAO_DEMO,
          kpi: { ult_saida: hoje(), dev90: 2, ace90: 1 }, orfaos: [] },
    layout: { armazem, elementos }
  };
}
