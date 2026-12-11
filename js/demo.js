"use strict";
/* =====================================================================
   Modo DEMONSTRAÇÃO: usado quando não há Supabase configurado (ou sem login).
   - Sem js/demo-dados.js: artigos fictícios (abaixo).
   - Com js/demo-dados.js (gerado por ferramentas/excel_para_supabase.py --demo,
     fica fora do Git porque tem dados reais): artigos reais da carga inicial,
     com algumas localizações atribuídas por palavra da descrição.
   O layout do armazém aqui é só um exemplo (30 × 20 m).
   ===================================================================== */
function dadosDemo(){
  let n = 0;
  const A = (c, d, f, s, m, v, loc, niv) => ({ c, d, f, s, m, v, loc, niv, u: "", e: "", je: false, obs: "", qi: s, di: "2026-01-05",
    ns: (n = (n * 7 + 5) % 23), qs: n * 3, cm: +(n * 0.4).toFixed(2), us: n ? "2026-11-" + pad2(1 + n % 28) : null, rot: s <= 0 ? "" : n ? "ATIVO" : "SEM SAÍDAS" });
  const artigos = [
    A("PAR3,5X13BEZ", "PARAFUSO 3,5X13 C/ BROCA CABEÇA EMBEBER ZINCADO (CX 1000)", "PARAFUSARIA SUL", 4200, 2000, .012, "d-e1", "1"),
    A("PAR3,9X19BQZ", "PARAFUSO 3,9X19 C/ BROCA CABEÇA QUEIJO ZINCADO (CX 1000)", "PARAFUSARIA SUL", 1500, 2000, .014, "d-e1", "1"),
    A("PAR4,8X25EZ", "PARAFUSO 4,8X25 S/ BROCA CABEÇA EMBEBER ZINCADO (CX 500)", "PARAFUSARIA SUL", 800, 500, .03, "d-e1", "2"),
    A("PARM5X50EI", "PARAFUSO M5X50 CABEÇA EMBEBER INOX", "PARAFUSARIA SUL", 230, 100, .21, "d-e1", "2"),
    A("REBITE4X11", "REBITE ALUMÍNIO 4X11MM (CX 500)", "FIXAÇÕES NORTE", 3, 2, 18.5, "d-e1", "3"),
    A("ANILHAM6", "ANILHA LISA M6 ZINCADA (CX 1000)", "FIXAÇÕES NORTE", 6, 2, 6.2, "d-e1", "3"),
    A("BUCHA6X30", "BUCHA NYLON 6X30MM (CX 500)", "FIXAÇÕES NORTE", 4, 2, 9.9, "d-e1", "4"),
    A("BROCAØ6", "BROCA MARTELO PERFURADOR Ø6MM", "FERRAMENTAS LDA", 8, 3, 3.4, "d-e2", "1"),
    A("BROCAØ8", "BROCA MARTELO PERFURADOR Ø8MM", "FERRAMENTAS LDA", 5, 3, 3.9, "d-e2", "1"),
    A("BROCAØ10", "BROCA MARTELO PERFURADOR Ø10MM", "FERRAMENTAS LDA", 2, 3, 4.6, "d-e2", "1"),
    A("BROCAHSS6,5", "BROCA HSS 6,5MM", "FERRAMENTAS LDA", 20, 10, 1.2, "d-e2", "2"),
    A("DISCO115X1", "DISCO CORTE INOX 115X1MM", "FERRAMENTAS LDA", 75, 50, .85, "d-e2", "2"),
    A("LAMINAX18", "LÂMINA X-ATO 18MM (PACK 10)", "FERRAMENTAS LDA", 12, 5, 2.1, "d-e2", "3"),
    A("ÓLEOCORTE", "ÓLEO DE CORTE 400ML", "QUÍMICOS & CIA", 9, 4, 6.5, "d-e2", "4"),
    A("ESPUMA750", "ESPUMA POLIURETANO PISTOLA 750ML", "QUÍMICOS & CIA", 14, 6, 7.9, "d-e3", "1"),
    A("SILICONE-BR", "SILICONE NEUTRO BRANCO 300ML", "QUÍMICOS & CIA", 30, 12, 3.2, "d-e3", "1"),
    A("SILICONE-TR", "SILICONE NEUTRO TRANSPARENTE 300ML", "QUÍMICOS & CIA", 4, 12, 3.2, "d-e3", "1"),
    A("FITA-DUPLA", "FITA DUPLA FACE ESPUMA 19MM", "QUÍMICOS & CIA", 22, 10, 4.4, "d-e3", "2"),
    A("LAVAMÃOS", "SABÃO LAVA-MÃOS OFICINA 4L", "QUÍMICOS & CIA", 3, 2, 11.9, "d-e3", "4"),
    A("MANETE-DTO-BB", "MANETE MINIMALISTA DIREITA BRANCO BRILHANTE", "ALUMÍNIOS XPTO", 2, 0, 11.52, "d-e4", "2"),
    A("MANETE-ESQ-BB", "MANETE MINIMALISTA ESQUERDA BRANCO BRILHANTE", "ALUMÍNIOS XPTO", 8, 0, 11.52, "d-e4", "2"),
    A("RODIZIO-N", "RODÍZIO JANELA CORRER NOVO", "ALUMÍNIOS XPTO", 75, 40, 4, "d-e4", "3"),
    A("FECHO-707-BR", "FECHO 707 BRANCO", "ALUMÍNIOS XPTO", 40, 20, 2.75, "d-e4", "3"),
    A("FECHO-707-PR", "FECHO 707 PRETO", "ALUMÍNIOS XPTO", 0, 20, 2.75, "d-e4", "3"),
    A("ESQ460", "ESQUADRO DE ALINHAMENTO 460", "ALUMÍNIOS XPTO", 150, 100, .9, "d-e5", "1"),
    A("VEDANTE-EPDM", "VEDANTE EPDM ROLO 100M", "VEDAÇÕES SA", 6, 3, 38, "d-e5", "2"),
    A("ESCOVA-5X5", "ESCOVA VEDAÇÃO 5X5 ROLO 250M", "VEDAÇÕES SA", 3, 2, 22, "d-e5", "2"),
    A("CHAPA-2000X1000", "CHAPA ALUMÍNIO 2000X1000X1,5", "METAIS & CHAPAS", 18, 10, 41, "d-p1", ""),
    A("CHAPA-3000X1500", "CHAPA ALUMÍNIO 3000X1500X2", "METAIS & CHAPAS", 7, 5, 88, "d-p2", ""),
    A("CX-GR", "CAIXA CARTÃO GRANDE", "EMBALAGENS LDA", 120, 50, .95, "d-p3", ""),
    A("CX-PE", "CAIXA CARTÃO PEQUENA", "EMBALAGENS LDA", 300, 100, .45, "d-p3", ""),
    A("ETIQ105X30", "ETIQUETAS TÉRMICAS 105X30 (ROLO 5000)", "EMBALAGENS LDA", 100, 20, 3.7, "", "")
  ];
  const E = (id, codigo, tipo, x, y, largura, profundidade, rotulo = "", niveis = null) =>
    ({ id, codigo, tipo, x, y, largura, profundidade, rotulo, niveis, rotacao: 0, cor: null });
  const elementos = [
    E("d-w1", "PAREDE-N", "parede", 0, 0, 30, .3), E("d-w2", "PAREDE-O", "parede", 0, 0, .3, 20),
    E("d-w3", "PAREDE-E", "parede", 29.7, 0, .3, 20), E("d-w4", "PAREDE-S1", "parede", 0, 19.7, 12, .3),
    E("d-w5", "PAREDE-S2", "parede", 16, 19.7, 14, .3), E("d-porta", "PORTÃO", "porta", 12, 19.6, 4, .5, "Portão de cargas"),
    E("d-e1", "E1", "estante", 2, 1, 6, 1, "Parafusaria", 4), E("d-e2", "E2", "estante", 9, 1, 6, 1, "Ferramenta", 4),
    E("d-e3", "E3", "estante", 16, 1, 6, 1, "Químicos", 4), E("d-e4", "E4", "estante", 2, 5, 6, 1, "Ferragens", 4),
    E("d-e5", "E5", "estante", 9, 5, 6, 1, "Vedações", 4), E("d-e6", "E6", "estante", 16, 5, 6, 1, "", 4),
    E("d-p1", "P1", "palete", 24, 2, 1.2, 1), E("d-p2", "P2", "palete", 24, 4, 1.2, 1), E("d-p3", "P3", "palete", 24, 6, 1.2, 1),
    E("d-rec", "REC", "zona", 2, 12, 8, 5, "Receção de material"), E("d-exp", "EXP", "zona", 19, 12, 8, 5, "Expedição"),
    E("d-t1", "CORREDOR", "texto", 9, 3.2, 6, .8, "Corredor principal")
  ];
  if (window.DADOS_DEMO){            // dados reais da carga inicial (só na pré-visualização privada)
    const R = window.DADOS_DEMO, porDesc = [["PARAFUSO", "d-e1"], ["BROCA", "d-e2"], ["SILICONE", "d-e3"], ["MANETE", "d-e4"], ["CHAPA", "d-p1"]];
    R.artigos.forEach(a => { const r = porDesc.find(([p]) => a.d.toUpperCase().startsWith(p)); if (r){ a.loc = r[1]; a.niv = r[1].includes("-e") ? String(1 + (a.c.length % 4)) : ""; } });
    return { db: { artigos: R.artigos, obras: R.obras, kpi: R.kpi, orfaos: R.orfaos, inativos: [], geradoEm: Date.now(), origem: "demo-real", versao: VERSAO_DEMO }, layout: { armazem: { largura: 30, profundidade: 20 }, elementos } };
  }
  return {
    db: { artigos, obras: ["202600239", "202600258", "Oficina", "Manutenção"], inativos: [], geradoEm: Date.now(), origem: "demo", versao: VERSAO_DEMO,
          kpi: { ult_saida: hoje(), dev90: 2, ace90: 1 }, orfaos: [] },
    layout: { armazem: { largura: 30, profundidade: 20 }, elementos }
  };
}
