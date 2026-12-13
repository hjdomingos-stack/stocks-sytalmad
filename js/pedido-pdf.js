"use strict";
/* =====================================================================
   PDF DO PEDIDO DE ENCOMENDA (A4), no estilo dos pedidos da SYTALMAD:
   logótipo, caixa DESTINO (morada de entrega), caixa do fornecedor,
   tabela Nº PEDIDO / Data / Prazo / NIF / Referência, linhas dos artigos
   e OBSERVAÇÕES. Se as linhas não couberem, continua noutra página.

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

async function pdfPedido(p){
  await prepararPdf();
  const doc = new _jspdf({ unit: "mm", format: "a4" });
  const X0 = 12, LARG = 186, XF = X0 + LARG;                      // margens: tabela de 12 a 198 mm
  // colunas da tabela de artigos: [título, largura, alinhamento]
  const COLS = [["Ref.", 34, "left"], ["DESCRIÇÃO", 108, "left"], ["Unidade", 24, "left"], ["Quant.", 20, "right"]];
  const Y_TAB = 96, Y_FIM = 262;                                  // a tabela vai de Y_TAB até Y_FIM em cada página
  const linhaH = 3.8;                                             // altura de uma linha de texto (tamanho 8.5)

  // Linhas dos artigos já partidas em várias linhas de texto, quando a descrição é comprida
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
  const linhas = p.linhas.map(l => {
    const desc = doc.splitTextToSize(l.descricao || "", COLS[1][1] - 3), un = doc.splitTextToSize(l.unidade || "", COLS[2][1] - 3);
    const cod = doc.splitTextToSize(l.codigo || "", COLS[0][1] - 3);
    return { l, desc, un, cod, h: Math.max(desc.length, un.length, cod.length, 1) * linhaH + 3 };
  });
  // repartir pelas páginas
  const paginas = [[]]; let y = Y_TAB + 7;
  for (const r of linhas){
    if (y + r.h > Y_FIM && paginas[paginas.length - 1].length){ paginas.push([]); y = Y_TAB + 7; }
    paginas[paginas.length - 1].push(r); y += r.h;
  }

  paginas.forEach((rs, ip) => {
    if (ip) doc.addPage();
    cabecalho(doc, p, ip + 1, paginas.length, X0, XF);
    // tabela: cabeçalho cinzento, linhas e colunas até ao fundo
    doc.setDrawColor(0); doc.setLineWidth(.3);
    doc.setFillColor(235, 235, 235); doc.rect(X0, Y_TAB, LARG, 7, "FD");
    doc.rect(X0, Y_TAB, LARG, Y_FIM - Y_TAB);
    let x = X0;
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
    COLS.forEach(([t, w, al], i) => {
      doc.text(t, al === "right" ? x + w - 1.5 : x + 1.5, Y_TAB + 4.7, { align: al });
      x += w; if (i < COLS.length - 1) doc.line(x, Y_TAB, x, Y_FIM);
    });
    doc.setFont("helvetica", "normal"); doc.setLineWidth(.15); doc.setDrawColor(150);
    let yl = Y_TAB + 7;
    for (const r of rs){
      x = X0;
      const yt = yl + 4.2;
      doc.text(r.cod, x + 1.5, yt); x += COLS[0][1];
      doc.text(r.desc, x + 1.5, yt); x += COLS[1][1];
      doc.text(r.un, x + 1.5, yt); x += COLS[2][1];
      doc.text(qtPdf(r.l.quantidade), x + COLS[3][1] - 1.5, yt, { align: "right" });
      yl += r.h; doc.line(X0, yl, XF, yl);
    }
    doc.setDrawColor(0);
    // observações só na última página
    if (ip === paginas.length - 1){
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("OBSERVAÇÕES", X0, Y_FIM + 6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      if (p.obs) doc.text(doc.splitTextToSize(p.obs, LARG).slice(0, 6), X0, Y_FIM + 11);
    }
  });
  return doc.output("blob");
}

/* Parte de cima de cada página */
function cabecalho(doc, p, pag, total, X0, XF){
  if (_logo) doc.addImage(_logo, "PNG", 16, 14, 80, 28.5);
  // DESTINO: caixa com contorno duplo
  const dx = 106, dw = XF - dx;
  doc.setDrawColor(0); doc.setLineWidth(.5); doc.rect(dx, 10, dw, 28); doc.setLineWidth(.2); doc.rect(dx + 1, 11, dw - 2, 26);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
  const dest = doc.splitTextToSize("DESTINO: " + (p.destino || "").trim(), dw - 5).slice(0, 6);
  doc.text(dest, dx + 2.5, 15.5);
  // fornecedor: caixa azul
  const f = p.forn || {};
  doc.setDrawColor(30, 60, 200); doc.setLineWidth(.35); doc.rect(dx + 2, 41, dw - 2, 33);
  doc.setFontSize(9);
  const tf = [f.nome, f.morada, f.localidade, f.telefone ? "Telf.: " + f.telefone : "", f.email].filter(Boolean)
    .flatMap(t => doc.splitTextToSize(t, dw - 8)).slice(0, 6);
  doc.text(tf, dx + 5, 46.5, { lineHeightFactor: 1.45 });
  // Nº PEDIDO · Data · Prazo · NIF · Referência
  const cols = [["Nº PEDIDO", 34, p.numero], ["Data", 24, dataPT((p.data || "").slice(0, 10))], ["Prazo", 24, dataPT(p.prazo) || ""],
    ["NIF Fornecedor", 34, f.nif || ""], ["Referência", XF - X0 - 116, p.ref || ""]];
  const y = 78; let x = X0;
  doc.setDrawColor(0); doc.setLineWidth(.3); doc.setFontSize(8.5);
  for (const [t, w, v] of cols){
    doc.setFillColor(235, 235, 235); doc.rect(x, y, w, 5.5, "FD"); doc.rect(x, y + 5.5, w, 6);
    doc.setFont("helvetica", "bold"); doc.text(t, x + w / 2, y + 3.9, { align: "center" });
    doc.setFont("helvetica", "normal"); doc.text(doc.splitTextToSize(String(v), w - 2)[0] || "", t === "Referência" ? x + 1.5 : x + w / 2, y + 9.6, { align: t === "Referência" ? "left" : "center" });
    x += w;
  }
  doc.setFontSize(8); doc.text(`Página ${pag}${total > 1 ? " de " + total : ""}`, XF, 93.5, { align: "right" });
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
