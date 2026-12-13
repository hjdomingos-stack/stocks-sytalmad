"use strict";
/* =====================================================================
   PDF DO PEDIDO DE ENCOMENDA (A4), com a mesma informação dos pedidos da
   SYTALMAD mas com um aspeto mais limpo:
   - topo: logótipo; à direita "PEDIDO DE ENCOMENDA", o Nº em grande e
     Data / Prazo / Referência; uma linha amarela (a cor da app) por baixo;
   - dois cartões cinzentos: FORNECEDOR (nome, morada, NIF, telefone, email)
     e ENTREGAR EM (morada de entrega, o antigo "DESTINO");
   - tabela dos artigos com cabeçalho escuro e linhas alternadas;
   - observações e uma nota a pedir a confirmação;
   - rodapé em todas as páginas (Nº do pedido e "Página x de y").
   Se as linhas não couberem, continua noutra página (com um topo reduzido).

   Usa a biblioteca jsPDF (vendor/jspdf.umd.min.js, licença MIT), que só
   é carregada na primeira vez que se gera um PDF.
   verPdf(blob, titulo) mostra um PDF dentro da app (janela m-pdf), desenhado
   com o pdf.js (vendor/pdfjs.min.js, Mozilla, licença Apache 2.0), porque o
   Chrome do Android não mostra PDFs dentro de uma página.
   Medidas em milímetros; a folha A4 tem 210 × 297.

   pdfPedido(p) → Blob, com p = {
     numero, data (ISO), prazo (aaaa-mm-dd), ref, obs, destino (texto com quebras de linha),
     forn: { nome, morada, localidade, telefone, email, nif },
     linhas: [{ codigo, descricao, unidade, quantidade }] }
   ===================================================================== */
let _jspdf = null, _logo = null;
function carregarScript(src){
  return new Promise((ok, falha) => { const s = document.createElement("script"); s.src = src; s.onload = ok;
    s.onerror = () => falha(new Error("Não foi possível carregar " + src + " (sem rede?)")); document.head.appendChild(s); });
}
async function prepararPdf(){
  if (!_jspdf){ if (!window.jspdf) await carregarScript("vendor/jspdf.umd.min.js"); _jspdf = window.jspdf.jsPDF; }
  if (!_logo){          // logótipo em base64 (fica em memória)
    try { const b = await (await fetch("img/logo-sytalmad.png")).blob();
      _logo = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); }); }
    catch { _logo = ""; }
  }
}
const qtPdf = n => (+n || 0).toFixed(2).replace(".", ",");          // 45 → "45,00", como nos pedidos
// cores (as da app): tinta, cinzento do texto, fundo dos cartões, linhas, amarelo
const COR = { tinta: [23, 25, 28], cinza: [100, 104, 112], fundo: [244, 243, 239], linha: [222, 220, 214], amarelo: [245, 196, 0], branco: [255, 255, 255] };

async function pdfPedido(p){
  await prepararPdf();
  const doc = new _jspdf({ unit: "mm", format: "a4" });
  const X0 = 16, XF = 194, LARG = XF - X0;                        // margens de 16 mm
  const Y_MAX = 270;                                              // por baixo disto só o rodapé
  // colunas da tabela: [título, largura, alinhamento]
  const COLS = [["#", 9, "right"], ["REFERÊNCIA", 33, "left"], ["DESCRIÇÃO", 94, "left"], ["UNIDADE", 24, "left"], ["QUANT.", 18, "right"]];
  const cor = (k, tipo = "text") => doc[tipo === "text" ? "setTextColor" : tipo === "fill" ? "setFillColor" : "setDrawColor"](...COR[k]);
  const fonte = (peso, tam, c = "tinta") => { doc.setFont("helvetica", peso); doc.setFontSize(tam); cor(c); };
  // texto com letras espaçadas; o jsPDF não conta o espaçamento ao alinhar à direita, por isso faz-se aqui
  const espacado = (t, x, y, cs, direita) => { const w = doc.getTextWidth(t) + cs * (t.length - 1); doc.text(t, direita ? x - w : x, y, { charSpace: cs }); };
  const rotulo = (t, x, y, direita) => { fonte("bold", 6.8, "cinza"); espacado(t, x, y, .5, direita); };

  // linhas dos artigos, já partidas em várias linhas de texto quando são compridas
  fonte("normal", 8.8);
  const LH = 4;                                                   // altura de uma linha de texto
  const linhas = p.linhas.map((l, i) => {
    const desc = doc.splitTextToSize(l.descricao || "", COLS[2][1] - 4), un = doc.splitTextToSize(l.unidade || "", COLS[3][1] - 4);
    const cod = doc.splitTextToSize(l.codigo || "", COLS[1][1] - 4);
    return { n: i + 1, l, desc, un, cod, h: Math.max(desc.length, un.length, cod.length, 1) * LH + 4 };
  });

  /* ---- topo da primeira página ---- */
  if (_logo) doc.addImage(_logo, "PNG", X0, 13, 60, 21.4);
  rotulo("PEDIDO DE ENCOMENDA", XF, 17.5, true);
  fonte("bold", 22); doc.text(p.numero || "", XF, 27.5, { align: "right" });
  // Data · Prazo · Referência
  const meta = [["DATA", dataPT((p.data || "").slice(0, 10))], ["PRAZO", dataPT(p.prazo) || "—"], ["REFERÊNCIA", p.ref || "—"]];
  let xm = XF - 96;
  meta.forEach(([t, v], i) => { const w = i < 2 ? 26 : 44; rotulo(t, xm, 34.5); fonte("bold", 9.5); doc.text(doc.splitTextToSize(v, w - 2)[0] || "", xm, 39.5); xm += w; });
  cor("amarelo", "fill"); doc.rect(X0, 44, LARG, 1.3, "F");

  /* ---- cartões: fornecedor e morada de entrega ---- */
  const f = p.forn || {}, wc = (LARG - 6) / 2, yc = 51;
  fonte("normal", 8.8);
  const tForn = [f.morada, f.localidade, [f.nif ? "NIF " + f.nif : "", f.telefone ? "Tel. " + f.telefone : ""].filter(Boolean).join("   ·   "), f.email]
    .filter(Boolean).flatMap(t => doc.splitTextToSize(t, wc - 10)).slice(0, 6);
  const tDest = doc.splitTextToSize((p.destino || "").trim(), wc - 10).slice(0, 7);
  const hc = Math.max(34, 17 + Math.max(tForn.length + 1, tDest.length) * 4.4);
  [[X0, "FORNECEDOR", f.nome || "", tForn], [X0 + wc + 6, "ENTREGAR EM", "", tDest]].forEach(([x, t, nome, txt]) => {
    cor("fundo", "fill"); doc.roundedRect(x, yc, wc, hc, 2, 2, "F");
    cor("amarelo", "fill"); doc.rect(x, yc + 4, 1.2, hc - 8, "F");
    rotulo(t, x + 6, yc + 7);
    let y = yc + 13;
    if (nome){ fonte("bold", 11); doc.text(doc.splitTextToSize(nome, wc - 10)[0], x + 6, y); y += 5.6; }
    fonte("normal", 8.8); if (txt.length) doc.text(txt, x + 6, y, { lineHeightFactor: 1.45 });
    if (!nome && !txt.length){ fonte("normal", 8.8, "cinza"); doc.text("—", x + 6, y); }
  });

  /* ---- tabela dos artigos ---- */
  const cabTabela = y => {
    cor("tinta", "fill"); doc.rect(X0, y, LARG, 8, "F");
    fonte("bold", 7.2, "branco"); let x = X0;
    for (const [t, w, al] of COLS){ espacado(t, al === "right" ? x + w - 2 : x + 2, y + 5.3, .3, al === "right"); x += w; }
    return y + 8;
  };
  let pag = 1, y = cabTabela(yc + hc + 9);
  linhas.forEach((r, i) => {
    if (y + r.h > Y_MAX){ doc.addPage(); pag++; y = cabTabela(topoContinuacao(doc, p, X0, XF)); }
    if (i % 2){ cor("fundo", "fill"); doc.rect(X0, y, LARG, r.h, "F"); }
    const yt = y + 5.2; let x = X0;
    fonte("normal", 8.8, "cinza"); doc.text(String(r.n), x + COLS[0][1] - 2, yt, { align: "right" }); x += COLS[0][1];
    fonte("bold", 8.8); doc.text(r.cod, x + 2, yt); x += COLS[1][1];
    fonte("normal", 8.8); doc.text(r.desc, x + 2, yt); x += COLS[2][1];
    fonte("normal", 8.8, "cinza"); doc.text(r.un, x + 2, yt); x += COLS[3][1];
    fonte("bold", 9.5); doc.text(qtPdf(r.l.quantidade), x + COLS[4][1] - 2, yt, { align: "right" });
    y += r.h;
    cor("linha", "draw"); doc.setLineWidth(.2); doc.line(X0, y, XF, y);
  });
  fonte("normal", 8, "cinza");
  doc.text(`${linhas.length} ${linhas.length === 1 ? "artigo" : "artigos"}`, XF, y + 5, { align: "right" });

  /* ---- observações e nota final ---- */
  fonte("normal", 8.8);
  const tObs = p.obs ? doc.splitTextToSize(p.obs, LARG - 12).slice(0, 8) : [];
  const hObs = tObs.length ? 12 + tObs.length * 4.4 : 0;
  if (y + 10 + hObs + 14 > Y_MAX){ doc.addPage(); pag++; y = topoContinuacao(doc, p, X0, XF); } else y += 10;
  if (tObs.length){
    cor("fundo", "fill"); doc.roundedRect(X0, y, LARG, hObs, 2, 2, "F");
    rotulo("OBSERVAÇÕES", X0 + 6, y + 6.5);
    fonte("normal", 8.8); doc.text(tObs, X0 + 6, y + 12, { lineHeightFactor: 1.45 });
    y += hObs + 7;
  }
  fonte("normal", 8.5, "cinza");
  doc.text(`Agradecemos a confirmação desta encomenda e do prazo de entrega, indicando o Nº de pedido ${p.numero || ""}.`, X0, y + 3);

  /* ---- rodapé em todas as páginas ---- */
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++){
    doc.setPage(i);
    cor("linha", "draw"); doc.setLineWidth(.3); doc.line(X0, 282, XF, 282);
    fonte("bold", 7.5, "tinta"); doc.text("SYTALMAD", X0, 287);
    fonte("normal", 7.5, "cinza"); doc.text(`Pedido de encomenda Nº ${p.numero || ""}`, X0 + 16, 287);
    doc.text(`Página ${i} de ${total}`, XF, 287, { align: "right" });
  }
  return doc.output("blob");
}

/* Topo reduzido das páginas seguintes; devolve onde começa o conteúdo */
function topoContinuacao(doc, p, X0, XF){
  if (_logo) doc.addImage(_logo, "PNG", X0, 12, 36, 12.8);
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...COR.tinta);
  doc.text(`Pedido Nº ${p.numero || ""}`, XF, 19, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...COR.cinza);
  doc.text("continuação", XF, 23.5, { align: "right" });
  doc.setFillColor(...COR.amarelo); doc.rect(X0, 28, XF - X0, 1, "F");
  return 35;
}

/* ---------------------------------------------------------------------
   Pré-visualização: desenha cada página do PDF numa imagem (canvas)
   --------------------------------------------------------------------- */
async function verPdf(blob, titulo){
  const caixa = $("#pv-paginas");
  $("#pv-tit").textContent = titulo || "Pré-visualização";
  caixa.innerHTML = `<p class="muted">A preparar…</p>`;
  $("#m-pdf").classList.add("on");
  if (!window.pdfjsLib){
    await carregarScript("vendor/pdfjs.min.js");
    pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdfjs.worker.min.js";
  }
  // isEvalSupported: false = não executa código vindo do PDF (recomendação de segurança do pdf.js)
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
  caixa.innerHTML = "";
  const larg = Math.min(caixa.clientWidth - 28, 820), dpr = window.devicePixelRatio || 1;
  for (let i = 1; i <= pdf.numPages; i++){
    const pag = await pdf.getPage(i), v0 = pag.getViewport({ scale: 1 });
    const vp = pag.getViewport({ scale: larg / v0.width * dpr });
    const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
    caixa.appendChild(cv);
    await pag.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  }
}
