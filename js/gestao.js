"use strict";
/* =====================================================================
   ENCOMENDAS (todos os perfis) e GESTÃO (só gestores)
   - Encomendas: artigos com stock abaixo do mínimo, por fornecedor; marcar
     "encomendado"; encomendar por email (Outlook) com quantidades.
   - Gestão → Artigos: criar / editar / desativar artigos (formulário m-artigo).
   - Gestão → Análises: indicadores como a folha PAINEL do Excel.
   Os valores em € (a.v) só chegam aos gestores: no Supabase a tabela
   artigos_custos só é legível por gestores, por isso para operadores vem 0.
   ===================================================================== */
const G = { aba: "artigos", enc: "por", fil: "todos", ord: "c", desc: false };

function estadoArt(a){
  const s = stockEstimado(a);
  return s < 0 ? "NEGATIVO" : !(a.m > 0) ? "A ESGOTAR" : s < a.m ? "ENCOMENDAR" : "OK";
}
const ESTADO_TXT = { NEGATIVO: "Negativo", "A ESGOTAR": "Sem mínimo", ENCOMENDAR: "Abaixo do mínimo", OK: "OK" };
const badgeEstado = e => `<span class="est est-${e.replace(" ", "-")}">${ESTADO_TXT[e]}</span>`;
const parado = a => a.rot === "PARADO >6M" || a.rot === "SEM SAÍDAS";

/* ---------------------------------------------------------------------
   Encomendas: artigos com stock mínimo e stock abaixo dele (como a folha ENCOMENDAS)
   --------------------------------------------------------------------- */
function listaEncomendar(){
  return DB.artigos.filter(a => a.m > 0 && stockEstimado(a) < a.m).map(a => {
    const s = stockEstimado(a), falta = a.m - s; return { a, s, falta, valor: falta * (a.v || 0) };
  }).sort((x, y) => (x.a.je - y.a.je) || (y.a.qs || 0) - (x.a.qs || 0) || x.a.c.localeCompare(y.a.c));
}
function contarEncomendar(){
  const n = DB.artigos.filter(a => a.m > 0 && !a.je && stockEstimado(a) < a.m).length;
  $("#badge-enc").hidden = !n; $("#badge-enc").textContent = n;
}
function renderEncomendas(){
  const l = listaEncomendar(), por = l.filter(x => !x.a.je), ja = l.filter(x => x.a.je), ges = D.gestor;
  $$("[data-genc]").forEach(b => b.classList.toggle("on", b.dataset.genc === G.enc));
  $("#g-enc-resumo").innerHTML = `<div><b>${por.length}</b> por encomendar</div><div><b>${ja.length}</b> já encomendados, à espera</div>` +
    (ges ? `<div><b>${euro(por.reduce((t, x) => t + x.valor, 0))}</b> valor estimado do que falta encomendar</div>` : "");
  const ver = G.enc === "por" ? por : G.enc === "ja" ? ja : l;
  const grupos = new Map();
  for (const x of ver){ const f = x.a.f || "(sem fornecedor)"; if (!grupos.has(f)) grupos.set(f, []); grupos.get(f).push(x); }
  const ord = [...grupos].sort((A, B) => B[1].length - A[1].length || A[0].localeCompare(B[0], "pt"));
  $("#g-enc-lista").innerHTML = !ver.length ? `<div class="vazio-tab">${G.enc === "ja" ? "Nada marcado como encomendado." : "Nenhum artigo abaixo do stock mínimo."}</div>` :
    ord.map(([f, xs]) => { const nPor = xs.filter(x => !x.a.je).length; return `<div class="forn">
      <div class="forn-cab"><h2>${esc(f)}</h2><span class="muted">${xs.length} ${xs.length === 1 ? "artigo" : "artigos"}${ges ? " · " + euro(xs.reduce((t, x) => t + (x.a.je ? 0 : x.valor), 0)) : ""}</span>
        <span class="esp"></span>
        ${nPor ? `<button class="btn" data-encmarca="${esc(f)}">Marcar ${nPor === 1 ? "" : "todos "}como encomendado${nPor === 1 ? "" : "s"}</button>
        <button class="btn pri" data-encforn="${esc(f)}"><svg class="ic"><use href="#i-email"/></svg>Encomendar ${nPor === 1 ? "" : "todos "}por email</button>` : ""}</div>
      <div class="scroll"><table><tr><th>Código</th><th>Descrição</th><th class="n">Stock</th><th class="n">Mínimo</th><th class="n">Em falta</th><th class="n">Consumo/mês</th>
        ${ges ? `<th class="n">Valor unit.</th><th class="n">Valor estimado</th>` : ""}<th>Unidade · obs.</th><th></th><th></th></tr>
      ${xs.map(x => { const ue = x.a.je && ultimaEncomenda(x.a.c); return `<tr class="${x.a.je ? "je" : ""}"><td class="cod">${esc(x.a.c)}</td>
        <td>${esc(x.a.d)}${ue ? `<div class="pedido">Pedido ${dataPT(ue.data)}: ${fmt(ue.qt)}</div>` : ""}</td>
        <td class="n" style="color:${x.s < 0 ? "var(--erro)" : "inherit"}">${fmt(x.s)}</td><td class="n">${fmt(x.a.m)}</td><td class="n falta">${fmt(x.falta)}</td>
        <td class="n">${x.a.cm ? fmt(x.a.cm) : ""}</td>
        ${ges ? `<td class="n">${x.a.v ? euro(x.a.v) : ""}</td><td class="n">${x.a.v ? euro(x.valor) : ""}</td>` : ""}
        <td class="muted">${esc([x.a.u, x.a.obs].filter(Boolean).join(" · "))}</td>
        <td><button class="btn enc" data-encart="${esc(x.a.c)}"><svg class="ic"><use href="#i-email"/></svg>Encomendar</button></td>
        <td><button class="interruptor ${x.a.je ? "on" : ""}" data-je="${esc(x.a.c)}" aria-pressed="${x.a.je}"><i></i>${x.a.je ? "Encomendado" : "Por encomendar"}</button></td></tr>`; }).join("")}
      </table></div></div>`; }).join("");
  const semMin = DB.artigos.filter(a => !(a.m > 0)).length;
  $("#g-enc-nota").innerHTML = `Um artigo entra nesta lista quando o stock fica abaixo do mínimo e sai sozinho quando a entrada o repõe; nessa altura o "encomendado" também se desliga.
    ${semMin ? `${semMin} artigos não têm stock mínimo e nunca aparecem aqui${D.gestor ? ' (defina-o em Gestão → Artigos → "Sem mínimo")' : ""}.` : ""}`;
  contarEncomendar();
}
/* ---------------------------------------------------------------------
   Encomendar por email: um email por fornecedor com todos os artigos e quantidades
   --------------------------------------------------------------------- */
let ENC = null;
const SEM_FORN = "(sem fornecedor)";
const refFornecedor = a => { const m = /\(\s*REF\.?\s*:?\s*([^)]+?)\s*\)/i.exec(a.d); return m ? m[1].trim() : ""; };
const descSemRef = a => a.d.replace(/\s*\(\s*REF\.?\s*:?[^)]*\)/i, "").trim();
const sugestao = a => { const s = stockEstimado(a); return a.m > 0 && s < a.m ? Math.ceil((a.m - s) * 1000) / 1000 : ""; };
function abrirEncomenda(forn, foco){
  const doForn = a => (a.f || SEM_FORN) === forn;
  const abaixo = listaEncomendar().filter(x => doForn(x.a));
  const linhas = abaixo.map(x => ({ a: x.a, qt: qtTxt(sugestao(x.a)), sel: foco ? x.a === foco : !x.a.je }));
  if (foco && !linhas.some(l => l.a === foco)) linhas.unshift({ a: foco, qt: qtTxt(sugestao(foco) || 1), sel: true });
  if (foco){ const i = linhas.findIndex(l => l.a === foco); linhas.unshift(...linhas.splice(i, 1)); }
  ENC = { forn, linhas, editado: false };
  const fd = (DB.fornecedores || {})[forn] || {};
  $("#me-tit").textContent = "Encomenda a " + forn;
  $("#me-email").value = fd.email || ""; $("#me-cc").value = fd.cc || LS.get("sy_enc_cc", "");
  $("#me-assin").value = LS.get("sy_enc_assin", "Com os melhores cumprimentos,\nSYTALMAD");
  $("#me-busca").value = ""; $("#me-res").innerHTML = ""; $("#me-erro").textContent = "";
  renderEncTab(); atualizarEmail(true);
  $("#m-enc").classList.add("on");
  setTimeout(() => { const q = $(`#me-tab input[data-meqt="${foco ? 0 : 0}"]`); if (!fd.email && !foco) $("#me-email").focus(); else if (q){ q.focus(); q.select(); } }, 60);
}
function adicionarEnc(a){
  let i = ENC.linhas.findIndex(l => l.a === a);
  if (i < 0){ ENC.linhas.push({ a, qt: qtTxt(sugestao(a) || 1), sel: true }); i = ENC.linhas.length - 1; } else ENC.linhas[i].sel = true;
  $("#me-busca").value = ""; $("#me-res").innerHTML = ""; som("bip");
  renderEncTab(); atualizarEmail(); const q = $(`[data-meqt="${i}"]`); q.focus(); q.select();
}
function renderEncTab(){
  $("#me-tab").innerHTML = `<tr><th></th><th>Código</th><th>Ref. fornecedor</th><th>Descrição</th><th class="n">Stock</th><th class="n">Mínimo</th><th class="n">Quantidade</th><th>Unidade</th></tr>` +
    ENC.linhas.map((l, i) => { const s = stockEstimado(l.a); return `<tr class="${l.sel ? "" : "fora"}">
      <td><input type="checkbox" data-mesel="${i}" ${l.sel ? "checked" : ""} aria-label="Incluir ${esc(l.a.c)}"></td>
      <td class="cod">${esc(l.a.c)}</td><td>${esc(refFornecedor(l.a))}</td><td>${esc(descSemRef(l.a))}${l.a.je ? ` <span class="est est-enc">já encomendado</span>` : ""}</td>
      <td class="n" style="color:${s < 0 ? "var(--erro)" : "inherit"}">${fmt(s)}</td><td class="n">${l.a.m ? fmt(l.a.m) : ""}</td>
      <td class="n"><input class="me-qt" data-meqt="${i}" inputmode="decimal" value="${esc(l.qt)}" aria-label="Quantidade de ${esc(l.a.c)}"></td>
      <td class="muted">${esc(l.a.u || "")}</td></tr>`; }).join("");
}
const linhasEnc = () => ENC.linhas.filter(l => l.sel).map(l => ({ a: l.a, qt: num(l.qt) }));
function atualizarEmail(forcar){
  if (ENC.editado && !forcar) return;
  const ls = linhasEnc().filter(l => l.qt > 0);
  $("#me-assunto").value = `Encomenda SYTALMAD · ${ENC.forn} · ${dataPT(hoje())}`;
  $("#me-corpo").value = ["Bom dia,", "", "Solicitamos o fornecimento dos seguintes artigos:", "",
    ...ls.map(l => `- Ref. ${refFornecedor(l.a) || l.a.c} · ${descSemRef(l.a)} · Qtd: ${qtTxt(l.qt)}${l.a.u ? " (" + l.a.u + ")" : ""}`),
    "", "Agradecemos a confirmação da encomenda e do prazo de entrega.", "", $("#me-assin").value].join("\n");
  ENC.editado = false;
}
function validarEnc(){
  const ls = linhasEnc();
  if (!ls.length) throw new Error("Marque pelo menos um artigo.");
  const mau = ls.find(l => !(l.qt > 0)); if (mau) throw new Error("Indique a quantidade de " + mau.a.c);
  const email = $("#me-email").value.trim(), cc = $("#me-cc").value.trim();
  const ok = e => !e || e.split(/[;,]\s*/).every(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (!ok(email) || !ok(cc)) throw new Error("Email inválido.");
  return { ls, email, cc };
}
async function enviarEncomenda(como){
  $("#me-erro").textContent = "";
  try {
    const { ls, email, cc } = validarEnc();
    LS.set("sy_enc_assin", $("#me-assin").value); LS.set("sy_enc_cc", cc);
    guardarFornecedor(ENC.forn, email, cc).catch(e => console.warn(e));
    const assunto = $("#me-assunto").value, corpo = $("#me-corpo").value.replace(/\n/g, "\r\n"), E = encodeURIComponent;
    if (como === "copiar"){ await copiarTexto(`Para: ${email}${cc ? "\r\nCc: " + cc : ""}\r\nAssunto: ${assunto}\r\n\r\n${corpo}`); }
    else if (como === "web") window.open(`https://outlook.office.com/mail/deeplink/compose?to=${E(email)}${cc ? "&cc=" + E(cc) : ""}&subject=${E(assunto)}&body=${E(corpo)}`, "_blank");
    else { const a = document.createElement("a"); a.href = `mailto:${email.split(/[;,]\s*/).map(E).join(",")}?${cc ? "cc=" + E(cc) + "&" : ""}subject=${E(assunto)}&body=${E(corpo)}`; a.click(); }
    const forn = ENC.forn;
    if (await pergunta(`Depois de enviar o email, marque os ${ls.length} ${ls.length === 1 ? "artigo" : "artigos"} como encomendados (fica registado o pedido de hoje com as quantidades).`,
        { sim: "Enviei · marcar como encomendado", nao: "Ainda não enviei" })){
      await registarEncomenda(forn, email, ls);
      $("#m-enc").classList.remove("on"); som("ok"); toast(`✓ Encomenda a ${forn} registada`);
      if (vista === "encomendas") renderEncomendas();
    }
  } catch (err){ som("erro"); $("#me-erro").textContent = err.message || String(err); }
}
function procurarParaEnc(){
  const q = $("#me-busca").value.trim();
  $("#me-res").innerHTML = !q ? "" : filtrar(q).filter(a => !ENC.linhas.some(l => l.a === a)).slice(0, 8).map(a =>
    `<button class="res" data-meadd="${esc(a.c)}"><b>${esc(a.c)}</b><span>${esc(a.d)} · stock ${fmt(stockEstimado(a))}${(a.f || SEM_FORN) !== ENC.forn ? ` · <i>outro fornecedor: ${esc(a.f || "—")}</i>` : ""}</span></button>`).join("");
}
function exportarEncomendas(){
  const l = listaEncomendar(), ges = D.gestor;
  const cab = ["CÓDIGO", "DESCRIÇÃO", "FORNECEDOR", "STOCK ATUAL", "STOCK MÍNIMO", "EM FALTA P/ MÍNIMO", "QT SAÍDA (unidades)", "CONSUMO MÉDIO/MÊS", "JÁ ENCOMENDADO?", "SITUAÇÃO",
    ...(ges ? ["VALOR UNIT. €", "VALOR ESTIMADO €"] : []), "INFO UNIDADE", "OBSERVAÇÕES"];
  baixarCSV(`encomendas_${hoje()}.csv`, [cab, ...l.map(x => [x.a.c, x.a.d, x.a.f, qtTxt(x.s), qtTxt(x.a.m), qtTxt(x.falta), qtTxt(x.a.qs || 0), qtTxt(x.a.cm || 0),
    x.a.je ? "SIM" : "NÃO", x.a.je ? "JÁ ENCOMENDADO" : "POR ENCOMENDAR", ...(ges ? [qtTxt(x.a.v || 0), qtTxt(x.a.je ? 0 : x.valor)] : []), x.a.u, x.a.obs])]);
}

/* ---------------------------------------------------------------------
   Gestão · Artigos
   --------------------------------------------------------------------- */
function renderGestao(){
  if (!D.gestor) return irPara("picar");
  $$("[data-gaba]").forEach(b => b.classList.toggle("on", b.dataset.gaba === G.aba));
  $$(".g-aba").forEach(s => { s.hidden = s.id !== "g-" + G.aba; });
  if (G.aba === "artigos") renderGArtigos(); else renderAnalises();
}
const COLS_ART = [
  ["c", "Código"], ["d", "Descrição"], ["f", "Fornecedor"], ["loc", "Local"], ["s", "Stock", 1], ["m", "Mín.", 1], ["e", "Estado"],
  ["v", "Valor unit.", 1], ["vt", "Valor total", 1], ["cm", "Consumo/mês", 1], ["us", "Última saída"], ["rot", "Rotação"]];
function valorCol(a, k){
  return k === "s" ? stockEstimado(a) : k === "vt" ? stockEstimado(a) * (a.v || 0) : k === "e" ? estadoArt(a) : k === "loc" ? textoLocal(a) : a[k] ?? "";
}
function artigosGestao(){
  let l = G.fil === "inativos" ? (DB.inativos || []) : DB.artigos;
  if (G.fil === "parados") l = l.filter(parado);
  else if (!["todos", "inativos"].includes(G.fil)) l = l.filter(a => estadoArt(a) === G.fil || (G.fil === "ENCOMENDAR" && estadoArt(a) === "NEGATIVO" && a.m > 0));
  l = filtrar($("#g-busca").value, l);
  const num1 = COLS_ART.find(c => c[0] === G.ord)?.[2];
  return l.slice().sort((x, y) => { const a = valorCol(x, G.ord), b = valorCol(y, G.ord);
    const r = num1 ? (+a || 0) - (+b || 0) : String(a).localeCompare(String(b), "pt", { numeric: true }); return G.desc ? -r : r; });
}
function renderGArtigos(){
  $$("[data-gfil]").forEach(b => b.classList.toggle("on", b.dataset.gfil === G.fil));
  const l = artigosGestao(), tot = l.reduce((t, a) => t + stockEstimado(a) * (a.v || 0), 0);
  $("#g-art-info").textContent = `${l.length} artigos · ${euro(tot)}`;
  $("#g-art-tab").innerHTML = !l.length ? `<div class="vazio-tab">Nenhum artigo.</div>` : `<table class="t-art"><tr>${COLS_ART.map(([k, t, n]) =>
      `<th class="${n ? "n" : ""}"><button data-gord="${k}">${t}${G.ord === k ? (G.desc ? " ▾" : " ▴") : ""}</button></th>`).join("")}</tr>
    ${l.slice(0, 500).map(a => { const s = stockEstimado(a), e = estadoArt(a); return `<tr data-gart="${esc(a.c)}">
      <td class="cod">${esc(a.c)}</td><td>${esc(a.d)}${a.je ? ` <span class="est est-enc">encomendado</span>` : ""}</td><td>${esc(a.f)}</td>
      <td>${a.loc ? `<i class="tag-p">${esc(textoLocal(a))}</i>` : ""}</td>
      <td class="n" style="color:${s < 0 ? "var(--erro)" : "inherit"}">${fmt(s)}</td><td class="n">${a.m ? fmt(a.m) : ""}</td><td>${badgeEstado(e)}</td>
      <td class="n">${a.v ? euro(a.v) : ""}</td><td class="n">${a.v && s ? euro(s * a.v) : ""}</td><td class="n">${a.cm ? fmt(a.cm) : ""}</td>
      <td>${dataPT(a.us)}</td><td class="muted">${esc(a.rot || "")}</td></tr>`; }).join("")}</table>
    ${l.length > 500 ? `<p class="muted nota">A mostrar 500 de ${l.length}. Use a procura para encontrar os restantes.</p>` : ""}`;
}
function exportarArtigos(){
  const cab = ["CÓDIGO", "DESCRIÇÃO", "FORNECEDOR", "LOCALIZAÇÃO", "STOCK ATUAL", "STOCK MÍNIMO", "ESTADO", "VALOR UNIT. €", "VALOR TOTAL €", "Nº SAÍDAS", "CONSUMO MÉDIO/MÊS", "ÚLTIMA SAÍDA", "ROTAÇÃO", "JÁ ENCOMENDADO", "INFO UNIDADE", "OBSERVAÇÕES"];
  baixarCSV(`artigos_${hoje()}.csv`, [cab, ...artigosGestao().map(a => { const s = stockEstimado(a); return [a.c, a.d, a.f, textoLocal(a).replace(" · nível ", "-N"), qtTxt(s), qtTxt(a.m || 0),
    estadoArt(a), qtTxt(a.v || 0), qtTxt(Math.round(s * (a.v || 0) * 100) / 100), a.ns || 0, qtTxt(a.cm || 0), dataPT(a.us), a.rot || "", a.je ? "SIM" : "NÃO", a.u, a.obs]; })]);
}

/* ---------------------------------------------------------------------
   Formulário de artigo (novo / editar)
   --------------------------------------------------------------------- */
let artEdit = null;
function abrirArtigo(a, codigoNovo = ""){
  if (!D.gestor) return toast("Só um gestor pode criar ou alterar artigos.", true);
  artEdit = a; const novo = !a;
  $("#ma-tit").textContent = novo ? "Novo artigo" : "Artigo " + a.c;
  $$("#f-artigo .so-novo").forEach(e => { e.hidden = !novo; }); $$("#f-artigo .so-edit").forEach(e => { e.hidden = novo; });
  $("#ma-c").readOnly = !novo; $("#ma-c").value = novo ? codigoNovo : a.c;
  $("#ma-c-aviso").textContent = novo ? "" : "O código não se muda: o histórico de movimentos está ligado a ele. Para trocar, crie um artigo novo e desative este.";
  const v = (id, x) => { $(id).value = x ?? ""; };
  v("#ma-d", a?.d); v("#ma-f", a?.f); v("#ma-u", a?.u); v("#ma-m", a?.m ? qtTxt(a.m) : ""); v("#ma-v", a?.v ? qtTxt(a.v) : "");
  v("#ma-qi", ""); v("#ma-di", hoje()); v("#ma-niv", a?.niv); v("#ma-obs", a?.obs);
  $("#ma-je").checked = !!a?.je; $("#ma-ativo").checked = !a || !(DB.inativos || []).includes(a);
  const els = LAYOUT.elementos.filter(e => ["estante", "palete", "zona"].includes(e.tipo)).sort((x, y) => x.codigo.localeCompare(y.codigo, "pt", { numeric: true }));
  $("#ma-loc").innerHTML = `<option value="">Sem localização</option>` + els.map(e => `<option value="${e.id}" ${a?.loc === e.id ? "selected" : ""}>${esc(e.codigo)}${e.rotulo ? " · " + esc(e.rotulo) : ""}</option>`).join("");
  $("#l-forn").innerHTML = [...new Set(DB.artigos.map(x => x.f).filter(Boolean))].sort().map(f => `<option value="${esc(f)}">`).join("");
  $("#ma-info").textContent = a ? `Stock inicial ${fmt(a.qi || 0)} em ${dataPT(a.di) || "—"} · ${a.ns || 0} saídas registadas · última ${dataPT(a.us) || "—"}` : "";
  $("#ma-erro").textContent = ""; $("#ma-cb").value = ""; $("#ma-cb-un").value = "1";
  renderCodsArtigo();
  $("#m-artigo").classList.add("on");
  setTimeout(() => (novo && !codigoNovo ? $("#ma-c") : $("#ma-d")).focus(), 50);
}
/* Códigos do fornecedor do artigo aberto (ver associarCodigo() em dados.js) */
function renderCodsArtigo(){
  if (!artEdit) return;
  const l = codigosDoArtigo(artEdit.c);
  $("#ma-cods").innerHTML = l.length ? l.map(x => `<div class="lin-cod"><b>${esc(x.cb)}</b><span>cada leitura = ${fmt(x.un)}</span>
      <button type="button" class="btn" data-rmcod="${esc(x.cb)}">Desligar</button></div>`).join("")
    : `<p class="muted">Nenhum. Quando se pica a caixa do fornecedor na receção, a app pergunta a que artigo corresponde e fica aqui.</p>`;
}
async function acrescentarCodArtigo(){
  const txt = $("#ma-cb").value.trim(), ja = CODIGOS.get(chave(txt));
  $("#ma-erro").textContent = "";
  try {
    if (ja && ja.c !== artEdit.c && !await pergunta(`O código ${ja.cb} está ligado ao artigo ${ja.c}. Passar para ${artEdit.c}?`, { sim: "Passar" })) return;
    associarCodigo(txt, artEdit, num($("#ma-cb-un").value));
    $("#ma-cb").value = ""; $("#ma-cb-un").value = "1"; renderCodsArtigo(); som("ok");
  } catch (err){ som("erro"); $("#ma-erro").textContent = err.message || String(err); }
}
function validarCodigo(c){
  if (!c) return "Indique o código.";
  if (c.startsWith("#")) return "O código não pode começar por # (reservado para os comandos).";
  const k = chave(c);
  if (!/^[\x20-\x7E]+$/.test(k)) return "O código só pode ter letras, números e símbolos simples.";
  const iguais = [...DB.artigos, ...(DB.inativos || [])].filter(a => chave(a.c) === k);
  if (iguais.length) return `Já existe um artigo com este código de barras: ${iguais[0].c}${(DB.inativos || []).includes(iguais[0]) ? " (inativo)" : ""}.`;
  if (CODIGOS.has(k)) return `Este código é o do fornecedor do artigo ${CODIGOS.get(k).c} (ver Códigos do fornecedor nesse artigo).`;
  return "";
}
async function guardarFormArtigo(){
  const novo = !artEdit, c = $("#ma-c").value.trim();
  const n = id => { const t = $(id).value.trim(); if (!t) return 0; const x = num(t); if (!isFinite(x) || x < 0) throw new Error("Número inválido: " + t); return x; };
  try {
    if (novo){ const e = validarCodigo(c); if (e) throw new Error(e); }
    const d = $("#ma-d").value.trim(); if (!d) throw new Error("Indique a descrição.");
    const x = { c, d, f: $("#ma-f").value.trim(), u: $("#ma-u").value.trim(), m: n("#ma-m"), v: n("#ma-v"), qi: n("#ma-qi"), di: $("#ma-di").value || hoje(),
      loc: $("#ma-loc").value || null, niv: $("#ma-niv").value.trim(), obs: $("#ma-obs").value.trim(), je: $("#ma-je").checked, ativo: novo || $("#ma-ativo").checked };
    $("#ma-guardar").disabled = true;
    await guardarArtigo(x, novo);
    $("#m-artigo").classList.remove("on"); som("ok"); toast(novo ? "✓ Artigo criado: " + c : "✓ Artigo guardado");
    renderGArtigos(); contarEncomendar();
    if (novo && await pergunta(`Artigo ${c} criado. Imprimir já a etiqueta?`, { sim: "Ver etiqueta" })){
      irPara("etiquetas"); mostrarEAba("artigos"); $("#e-busca").value = c; $("#e-forn").value = ""; $("#e-local").value = ""; renderEtiquetas();
    }
  } catch (err){ som("erro"); $("#ma-erro").textContent = err.message || String(err); }
  finally { $("#ma-guardar").disabled = false; }
}

/* ---------------------------------------------------------------------
   Gestão · Análises (= folha PAINEL)
   --------------------------------------------------------------------- */
async function renderAnalises(){
  const arts = DB.artigos.map(a => ({ a, s: stockEstimado(a) })), val = x => x.s * (x.a.v || 0);
  const conta = e => DB.artigos.filter(a => estadoArt(a) === e).length;
  const parados = arts.filter(x => parado(x.a) && x.s > 0);
  const kpi = (n, t, sub = "", cls = "") => `<div class="kpi ${cls}"><div class="n">${n}</div><div class="kt">${t}</div>${sub ? `<div class="ks">${sub}</div>` : ""}</div>`;
  const desenhar = k => {
    $("#g-kpis").innerHTML =
      kpi(fmt(DB.artigos.length), "Artigos ativos", (DB.inativos || []).length ? `${DB.inativos.length} inativos` : "") +
      kpi(euro(arts.reduce((t, x) => t + val(x), 0)), "Valor total em stock") +
      kpi(fmt(conta("ENCOMENDAR")), "Abaixo do mínimo", `${listaEncomendar().filter(x => x.a.je).length} já encomendados`, conta("ENCOMENDAR") ? "atencao" : "") +
      kpi(fmt(conta("NEGATIVO")), "Stock negativo", "falta registar entradas?", conta("NEGATIVO") ? "mau" : "") +
      kpi(fmt(conta("A ESGOTAR")), "Sem stock mínimo", "nunca pedem encomenda") +
      kpi(fmt(parados.length), "Parados", euro(parados.reduce((t, x) => t + val(x), 0)) + " imobilizados") +
      kpi(k ? fmt(k.dev90 ?? 0) : "…", "Devoluções", "últimos 90 dias") +
      kpi(k ? fmt(k.ace90 ?? 0) : "…", "Acertos de saída", "últimos 90 dias · retiradas sem aviso");
    const dias = k?.ult_saida ? Math.round((Date.parse(hoje()) - Date.parse(k.ult_saida)) / 864e5) : null;
    $("#g-an-aviso").hidden = !(dias > 7);
    if (dias > 7) $("#g-an-aviso").textContent = `Última saída registada: ${dataPT(k.ult_saida)} (há ${dias} dias). Confirme se as saídas estão a ser registadas: o stock pode estar inflacionado.`;
    const or = k?.orfaos || [], porCod = new Map();
    for (const m of or){ const g = porCod.get(m.c) || { c: m.c, n: 0, ult: "" }; g.n++; if (m.data > g.ult) g.ult = m.data; porCod.set(m.c, g); }
    $("#g-orfaos").innerHTML = !k ? "A carregar…" : !or.length ? `<p class="ok-txt">Nenhum.</p>` :
      `<table><tr><th>Código no movimento</th><th class="n">Movimentos</th><th>Último</th><th></th></tr>${[...porCod.values()].sort((a, b) => b.n - a.n).slice(0, 40).map(g =>
        `<tr><td class="cod">${esc(g.c)}</td><td class="n">${g.n}</td><td>${dataPT(g.ult)}</td><td><button class="btn" data-criar="${esc(g.c)}">Criar artigo</button></td></tr>`).join("")}</table>
       <p class="muted nota">${or.length} movimentos em ${porCod.size} códigos.</p>`;
  };
  desenhar(null);
  // valor por fornecedor: barras horizontais, uma só cor, valor escrito ao lado
  const pf = new Map(); for (const x of arts){ const f = x.a.f || "(sem fornecedor)"; pf.set(f, (pf.get(f) || 0) + val(x)); }
  let fl = [...pf].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (fl.length > 12){ const resto = fl.slice(11).reduce((t, [, v]) => t + v, 0); fl = fl.slice(0, 11).concat([[`Outros (${fl.length - 11})`, resto]]); }
  const max = fl[0]?.[1] || 1;
  $("#g-forn").innerHTML = `<div class="barras">${fl.map(([f, v]) => `<div class="barra-l" title="${esc(f)}: ${euro(v)}"><span class="r">${esc(f)}</span>
    <span class="trilho"><i style="width:${Math.max(.5, v / max * 100)}%"></i></span><span class="v">${euro(v)}</span></div>`).join("")}</div>`;
  const tab = (l, cols) => !l.length ? `<p class="ok-txt">Nenhum.</p>` : `<table><tr>${cols.map(c => `<th class="${c[2] ? "n" : ""}">${c[0]}</th>`).join("")}</tr>${l.map(x =>
    `<tr data-gart="${esc(x.a.c)}">${cols.map(c => `<td class="${c[2] ? "n" : ""}">${c[1](x)}</td>`).join("")}</tr>`).join("")}</table>`;
  $("#g-parado").innerHTML = tab(parados.sort((a, b) => val(b) - val(a)).slice(0, 10), [
    ["Artigo", x => `<b class="cod">${esc(x.a.c)}</b><br><small class="muted">${esc(x.a.d)}</small>`], ["Stock", x => fmt(x.s), 1], ["Valor", x => euro(val(x)), 1],
    ["Última saída", x => x.a.us ? dataPT(x.a.us) : "nunca"]]);
  $("#g-top").innerHTML = tab(arts.filter(x => x.a.qs > 0).sort((a, b) => b.a.qs - a.a.qs).slice(0, 10), [
    ["Artigo", x => `<b class="cod">${esc(x.a.c)}</b><br><small class="muted">${esc(x.a.d)}</small>`], ["Saídas", x => fmt(x.a.qs), 1], ["Registos", x => fmt(x.a.ns), 1],
    ["Stock", x => fmt(x.s), 1], ["Estado", x => badgeEstado(estadoArt(x.a))]]);
  try { desenhar(await lerIndicadores()); }
  catch (e){ console.warn(e); $("#g-orfaos").textContent = "Sem ligação: não foi possível ler os movimentos."; }
}
