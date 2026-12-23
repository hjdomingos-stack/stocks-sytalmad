"use strict";
/* =====================================================================
   ECRÃ INVENTÁRIO: contagens de inventário (todos contam; só gestores aprovam)
   1. Escolhe-se o que contar: uma estante / palete / zona do mapa, ou artigos
      à escolha (qualquer artigo que se pique).
   2. Pica-se cada artigo. A 1.ª leitura conta 1 (ou as unidades da caixa do
      fornecedor); as seguintes somam. Com o teclado do ecrã escreve-se o total
      contado do artigo que está em cima (o primeiro algarismo substitui).
      Durante a contagem o stock do sistema não aparece: conta-se o que está na prateleira.
   3. "Terminar e enviar": a contagem vai para aprovação. Os artigos da estante
      que não foram contados ficam de fora (para os contar a zero: "Não há").
      Ver enviarContagem() em dados.js.
   4. O gestor abre a contagem (janela m-inv): stock do sistema à hora da
      contagem, contado e diferença. Aprova os acertos (cada um vira um movimento
      de ACERTO: entrada se sobra, saída se falta) ou rejeita com motivo.
      Ver fecharContagem() em dados.js e a função fechar_contagem no schema.sql.
   A contagem em curso fica guardada no tablet (INV): se a app fechar, continua.
   Antes de contar, "O que existe" mostra os artigos da localização escolhida
   (ou todos, com procura): localização e data da última contagem aprovada.
   A quantidade em stock aparece conforme INV_STOCK (ver abaixo).
   ===================================================================== */
const Inv = {
  ult: null,      // código do artigo que está em cima (o teclado mexe nele)
  txt: null,      // o que se está a escrever no teclado (null = mostra a quantidade)
  novo: true,     // a próxima tecla substitui a quantidade (acabou de se picar)
  rev: null,      // contagem aberta na janela de revisão
  sel: new Set()  // na revisão: códigos marcados para acertar
};
const TIPO_EL = { estante: "estante", palete: "palete", zona: "zona" };
/* Quem vê a quantidade em stock no Inventário:
   "gestor" = só os gestores, na lista "O que existe" (a contagem continua às cegas);
   "todos"  = todos, na lista "O que existe" (durante a contagem continua escondida);
   "sempre" = todos, também durante a contagem (sem contagem às cegas). */
let INV_STOCK = "todos";     // escolha do dono (dez. 2026): todos veem o stock antes de contar
const verStockInv = () => INV_STOCK === "gestor" ? D.gestor : true;
const dataHora = iso => iso ? new Date(iso).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" }) : "";
const difInv = l => Math.round((l.contado - l.sistema) * 1000) / 1000;

/* Estantes, paletes e zonas do mapa, com quantos artigos lá estão */
function zonasInv(){
  return LAYOUT.elementos.filter(e => TIPO_EL[e.tipo] && guardaStock(e)).sort((a, b) => a.codigo.localeCompare(b.codigo, "pt", { numeric: true }))
    .map(e => ({ e, n: DB.artigos.filter(a => a.loc === e.id).length }));
}
Inv.render = function(){
  const inv = lerINV();
  $("#inv-inicio").hidden = !!inv; $("#inv-contar").hidden = !inv;
  if (inv) return Inv.renderContar();
  const sel = $("#inv-zona").value;
  $("#inv-zona").innerHTML = `<option value="">Artigos à escolha (pique os que quiser contar)</option>` +
    zonasInv().map(({ e, n }) => `<option value="${e.id}" ${e.id === sel ? "selected" : ""}>${TIPO_EL[e.tipo][0].toUpperCase() + TIPO_EL[e.tipo].slice(1)} ${esc(e.codigo)}${e.rotulo ? " · " + esc(e.rotulo) : ""} · ${n} ${n === 1 ? "artigo" : "artigos"}</option>`).join("");
  Inv.renderLista(DB.contagens || []); Inv.renderExiste();
  lerContagens().then(l => { if (vista === "inventario" && !INV){ Inv.renderLista(l); Inv.renderExiste(); } })
    .catch(e => { console.warn(e); $("#inv-aviso").hidden = false; $("#inv-aviso").textContent = e.message; });
};

/* ---------- o que existe (antes de contar) ---------- */
/* Data da última contagem aprovada em que entrou cada artigo (das contagens lidas) */
function ultimasContagens(){
  const m = new Map();
  for (const c of DB.contagens || []) if (c.estado === "aprovada")
    for (const l of c.linhas) if (!m.has(l.c) || m.get(l.c) < c.data) m.set(l.c, c.data);
  return m;
}
Inv.renderExiste = function(){
  const id = $("#inv-zona").value, el = id && elemento(id), q = $("#inv-q").value.trim(), ult = ultimasContagens(), stock = verStockInv();
  let l = el ? DB.artigos.filter(a => a.loc === el.id) : q ? filtrar(q) : DB.artigos;
  if (el && q){ const k = new Set(filtrar(q).map(a => a.c)); l = l.filter(a => k.has(a.c)); }
  l = l.slice().sort((a, b) => (textoLocal(a) || "~").localeCompare(textoLocal(b) || "~", "pt", { numeric: true }) || a.c.localeCompare(b.c));
  const n = l.length, mostra = l.slice(0, el ? 500 : 60);
  $("#inv-existe-tit").textContent = el ? `O que existe em ${el.codigo}` : "O que existe no armazém";
  $("#inv-existe-info").textContent = `${n} ${n === 1 ? "artigo" : "artigos"}${stock ? "" : " · a quantidade só o gestor vê (a contagem é às cegas)"}`;
  $("#inv-existe-tab").innerHTML = !n ? `<p class="muted inv-vazio">${el ? "Ainda não há artigos atribuídos a esta localização (Mapa → Atribuir artigos)." : "Nenhum artigo encontrado."}</p>` :
    `<div class="scroll"><table><tr><th>Código</th><th>Descrição</th><th>Localização</th><th>Última contagem</th>${stock ? `<th class="n">Em stock</th>` : ""}</tr>
    ${mostra.map(a => { const s = stockEstimado(a), d = ult.get(a.c); return `<tr><td class="cod">${esc(a.c)}</td><td>${esc(a.d)}</td>
      <td>${a.loc ? `<i class="tag-p">${esc(textoLocal(a))}</i>` : `<span class="muted">sem localização</span>`}</td>
      <td>${d ? dataPT(d.slice(0, 10)) : `<span class="muted">nunca contado</span>`}</td>
      ${stock ? `<td class="n inv-n" style="color:${s < 0 ? "var(--erro)" : "inherit"}">${fmt(s)}${a.u ? ` <span class="muted">${esc(a.u)}</span>` : ""}</td>` : ""}</tr>`; }).join("")}</table></div>
    ${n > mostra.length ? `<p class="muted nota inv-vazio">A mostrar ${mostra.length} de ${n}. Escolha a localização em cima ou procure (ou pique) o artigo.</p>` : ""}`;
};

/* ---------- lista das contagens enviadas ---------- */
function estadoCont(c){
  if (c.estado === "por_aprovar") return `<span class="est est-ENCOMENDAR">por aprovar</span>`;
  if (c.estado === "aprovada") return `<span class="est">aprovada</span>${c.fechadoPor ? ` <span class="muted">por ${esc(c.fechadoPor)}</span>` : ""}`;
  return `<span class="est est-NEGATIVO" title="${esc(c.motivo)}">rejeitada</span>${c.fechadoPor ? ` <span class="muted">por ${esc(c.fechadoPor)}</span>` : ""}`;
}
Inv.renderLista = function(l){
  $("#inv-aviso").hidden = true;
  const por = l.filter(c => c.estado === "por_aprovar"), outras = l.filter(c => c.estado !== "por_aprovar").slice(0, 30);
  const nDif = c => c.linhas.filter(x => difInv(x)).length;
  const tabela = (xs, pendentes) => `<div class="scroll"><table><tr><th>Nº</th><th>Enviada</th><th>O que se contou</th><th>Contou</th><th class="n">Artigos</th>
      <th class="n">Diferenças</th><th>Estado</th><th></th></tr>
    ${xs.map(c => `<tr><td class="cod">${esc(c.numero)}</td><td>${dataHora(c.data)}</td><td>${c.zona ? `<i class="tag-p">${esc(c.zona)}</i>` : "à escolha"}</td>
      <td><b>${esc(c.por || "—")}</b></td><td class="n">${c.linhas.length}</td>
      <td class="n">${pendentes && !D.gestor ? "—" : nDif(c)}</td><td>${estadoCont(c)}</td>
      <td class="ped-acoes">${pendentes && !D.gestor ? `<span class="ped-quem">à espera de um gestor</span>`
        : `<button class="btn ${pendentes ? "pri" : ""}" data-invver="${c.id}">${pendentes ? "Rever e aprovar" : "Ver"}</button>`}</td></tr>`).join("")}</table></div>`;
  $("#inv-lista").innerHTML =
    (por.length ? `<div class="forn por-confirmar"><div class="forn-cab"><h2>Por aprovar</h2>
        <span class="muted">${D.gestor ? "reveja as diferenças e aprove os acertos (ou rejeite, por exemplo para mandar contar de novo)" : "um gestor vai rever as diferenças e aprovar os acertos"}</span></div>
        ${tabela(por, true)}</div>` : "") +
    `<div class="forn"><div class="forn-cab"><h2>Últimas contagens</h2></div>
      ${outras.length ? tabela(outras, false) : `<p class="muted inv-vazio">Ainda não há contagens fechadas.</p>`}</div>`;
};

/* ---------- contar ---------- */
Inv.comecar = function(){
  const id = $("#inv-zona").value, el = id && elemento(id);
  INV = { cid: uid(), zona: el ? el.id : "", zonaCod: el ? el.codigo : "", inicio: Date.now(), linhas: [] };
  Inv.ult = null; Inv.txt = null; Inv.novo = true; guardarINV(); som("bip"); Inv.render();
};
Inv.cancelar = async function(){
  if (INV.linhas.length && !await pergunta(`Cancelar esta contagem? Perdem-se os ${INV.linhas.length} artigos já contados.`, { sim: "Cancelar contagem", nao: "Continuar a contar" })) return;
  INV = null; guardarINV(); Inv.render();
};
const linhaInv = c => INV && INV.linhas.find(l => l.c === c);
/* leitura da pistola com o separador Inventário aberto (cf = código do fornecedor: a caixa vale cf.un) */
Inv.lido = function(a, cf){
  if (!lerINV()){ som("bip"); $("#inv-q").value = a.c; return Inv.renderExiste(); }   // antes de contar: picar mostra o artigo em "O que existe"
  const un = cf ? cf.un : 1;
  let l = linhaInv(a.c);
  if (l) l.qt = Math.round((l.qt + un) * 1000) / 1000;
  else { l = { c: a.c, qt: un }; INV.linhas.push(l); }
  l.em = Date.now(); Inv.ult = a.c; Inv.txt = null; Inv.novo = true; guardarINV(); som("bip"); Inv.renderContar();
  if (INV.zona && a.loc !== INV.zona) toast(`${a.c} ${a.loc ? "está em " + textoLocal(a) : "não tem localização"}: conta na mesma nesta contagem.`);
};
/* teclado do ecrã: mexe no artigo de cima */
Inv.tecla = function(k){
  const l = linhaInv(Inv.ult); if (!l) return;
  let t = Inv.txt ?? qtTxt(l.qt);
  if (k === "del") t = Inv.novo ? "" : t.slice(0, -1);
  else if (k === ","){ if (Inv.novo) t = "0"; if (!t.includes(",")) t += ","; }
  else t = (Inv.novo || t === "0") ? k : t + k;
  Inv.novo = false; Inv.txt = t.slice(0, 9);
  l.qt = num(Inv.txt) || 0; l.em = Date.now(); guardarINV(); Inv.renderContar();
};
Inv.somar = function(n){
  const l = linhaInv(Inv.ult); if (!l) return;
  l.qt = Math.round(((Inv.novo && l.qt === 1 && Inv.txt === null ? 0 : l.qt) + n) * 1000) / 1000;
  Inv.txt = null; Inv.novo = true; l.em = Date.now(); guardarINV(); Inv.renderContar();
};
Inv.selecionar = function(c){ if (!linhaInv(c)) return; Inv.ult = c; Inv.txt = null; Inv.novo = true; Inv.renderContar(); };
Inv.tirar = function(c){ INV.linhas = INV.linhas.filter(l => l.c !== c); if (Inv.ult === c) Inv.ult = INV.linhas.at(-1)?.c || null; guardarINV(); Inv.renderContar(); };
/* artigo da estante que não está lá: conta 0 */
Inv.zero = function(c){ if (!linhaInv(c)) INV.linhas.push({ c, qt: 0, em: Date.now() }); Inv.ult = c; Inv.txt = null; Inv.novo = true; guardarINV(); Inv.renderContar(); };
Inv.terminar = async function(){
  const mau = INV.linhas.find(l => !(l.qt >= 0));
  if (mau) throw new Error("Quantidade inválida em " + mau.c);
  if (!INV.linhas.length) throw new Error("Ainda não contou nenhum artigo.");
  const faltam = artigosPorContar().length;
  if (!await pergunta(`Enviar a contagem (${INV.linhas.length} ${INV.linhas.length === 1 ? "artigo" : "artigos"}) para um gestor aprovar?` +
      (faltam ? ` Faltam contar ${faltam} ${faltam === 1 ? "artigo" : "artigos"} de ${INV.zonaCod}: ficam de fora (se não estão lá, marque "Não há").` : ""),
      { sim: "Enviar para aprovação", nao: "Continuar a contar" })) return;
  $("#inv-terminar").disabled = true;
  try {
    const c = await enviarContagem(INV);
    som("ok"); toast(`✓ Contagem Nº ${c.numero} enviada para aprovação`);
    Inv.ult = null; Inv.render();
  } finally { $("#inv-terminar").disabled = false; }
};
const artigosPorContar = () => INV && INV.zona ? DB.artigos.filter(a => a.loc === INV.zona && !linhaInv(a.c)) : [];

Inv.renderContar = function(){
  const el = INV.zona && elemento(INV.zona), daZona = el ? DB.artigos.filter(a => a.loc === el.id).length : 0, faltam = artigosPorContar();
  const contadosZona = el ? INV.linhas.filter(l => artigoPorCodigo(l.c)?.loc === el.id).length : 0;
  $("#inv-cab").innerHTML = `<div class="inv-tit"><h2>${el ? `A contar a ${TIPO_EL[el.tipo] || ""} <i class="tag-p">${esc(el.codigo)}</i>` : "A contar artigos à escolha"}</h2>
      <p class="muted">${INV.linhas.length} ${INV.linhas.length === 1 ? "artigo contado" : "artigos contados"}${el ? ` · ${contadosZona} de ${daZona} desta localização` : ""} · começou às ${new Date(INV.inicio).toLocaleTimeString("pt-PT", { timeStyle: "short" })}</p>
      ${el && daZona ? `<div class="progresso"><i style="width:${Math.round(contadosZona / daZona * 100)}%"></i></div>` : ""}</div>
    <span class="esp"></span>
    <button class="btn" id="inv-cancelar">Cancelar contagem</button>
    <button class="btn pri" id="inv-terminar">Terminar e enviar</button>`;
  // artigo de cima: o último picado (ou escolhido na lista)
  const l = linhaInv(Inv.ult), a = l && artigoPorCodigo(l.c);
  $("#inv-atual").innerHTML = !a ? `<div class="inv-espera"><h2>Pique o ${INV.linhas.length ? "próximo" : "primeiro"} artigo</h2>
      <p>Cada leitura soma 1 (uma caixa do fornecedor soma as unidades da caixa). Depois de picar, pode escrever no teclado o total que contou.</p>
      ${INV_STOCK === "sempre" ? "" : `<p class="muted">Conte o que está na prateleira, sem olhar para o stock da lista: as diferenças aparecem ao gestor, na aprovação.</p>`}</div>`
    : `<div class="etq-corpo"><div class="art-cod">${esc(a.c)}</div><div class="art-desc">${esc(a.d)}</div>
      <div class="art-meta">${a.loc ? `<span class="tag"><svg class="ic"><use href="#i-pin"/></svg>${esc(textoLocal(a))}</span>` : `<span class="tag sem">Sem localização</span>`}
        ${a.u ? `<span>Unidade <b>${esc(a.u)}</b></span>` : ""}
        ${el && a.loc !== el.id ? `<span class="inv-fora">não é de ${esc(el.codigo)}</span>` : ""}</div>
      <div class="numeros"><div class="qtd"><div class="l">Contado</div><div class="n">${esc(Inv.txt ?? qtTxt(l.qt))}</div></div>
        ${INV_STOCK === "sempre" ? `<div class="qtd inv-sis"><div class="l">No sistema</div><div class="n">${fmt(stockEstimado(a))}</div></div>` : ""}</div></div>`;
  const ord = INV.linhas.slice().reverse();
  $("#inv-tab").innerHTML = (ord.length ? `<div class="forn"><div class="forn-cab"><h2>Contados</h2><span class="muted">toque num artigo para o corrigir no teclado</span></div>
    <div class="scroll"><table><tr><th>Código</th><th>Descrição</th><th>Localização</th><th class="n">Contado</th>${INV_STOCK === "sempre" ? `<th class="n">No sistema</th>` : ""}<th></th></tr>
    ${ord.map(x => { const b = artigoPorCodigo(x.c); return `<tr class="inv-l ${x.c === Inv.ult ? "ativo" : ""}" data-invsel="${esc(x.c)}">
      <td class="cod">${esc(x.c)}</td><td>${esc(b?.d || "")}</td>
      <td>${b?.loc ? `<i class="tag-p">${esc(textoLocal(b))}</i>` : `<span class="muted">sem</span>`}</td>
      <td class="n inv-n">${fmt(x.qt)}</td>${INV_STOCK === "sempre" && b ? `<td class="n ${x.qt !== stockEstimado(b) ? "dif-menos" : ""}">${fmt(stockEstimado(b))}</td>` : ""}
      <td><button class="btn" data-invrm="${esc(x.c)}" title="Tirar da contagem" aria-label="Tirar ${esc(x.c)} da contagem">✕</button></td></tr>`; }).join("")}
    </table></div></div>` : "") +
    (faltam.length ? `<div class="forn"><div class="forn-cab"><h2>Por contar em ${esc(el.codigo)}</h2><span class="muted">${faltam.length} ${faltam.length === 1 ? "artigo" : "artigos"} · pique-os ou, se não estão lá, toque em "Não há"</span></div>
    <div class="scroll"><table>${faltam.map(b => `<tr class="inv-falta"><td class="cod">${esc(b.c)}</td><td>${esc(b.d)}</td><td>${esc(textoNivel(el, b.niv))}</td>
      <td><button class="btn" data-invzero="${esc(b.c)}">Não há (0)</button></td></tr>`).join("")}</table></div></div>` : "");
  const sem = !a;
  $$(".pad-inv button[data-ik], .pad-inv button[data-iadd]").forEach(b => { b.disabled = sem; });
};

/* ---------- revisão (gestor) e consulta ---------- */
Inv.abrir = function(id){
  const c = (DB.contagens || []).find(x => x.id === id); if (!c) return;
  if (c.estado === "por_aprovar" && !D.gestor) return toast("Só um gestor revê as contagens por aprovar.", true);
  Inv.rev = c; Inv.sel = new Set(c.estado === "por_aprovar" ? c.linhas.filter(l => difInv(l)).map(l => l.c) : []);
  $("#mi-tit").textContent = `Contagem Nº ${c.numero}${c.zona ? " · " + c.zona : ""}`;
  $("#mi-info").innerHTML = `Contada por <b>${esc(c.por || "—")}</b>, enviada ${dataHora(c.data)}. ` +
    (c.estado === "por_aprovar" ? "O stock do sistema é o que estava registado à hora em que cada artigo foi contado."
      : `${c.estado === "aprovada" ? "Aprovada" : "Rejeitada"} por <b>${esc(c.fechadoPor || "—")}</b> ${dataHora(c.fechadoEm)}${c.motivo ? ` · motivo: ${esc(c.motivo)}` : ""}.`);
  $("#mi-motivo").value = ""; $("#mi-erro").textContent = "";
  const aberta = c.estado === "por_aprovar" && D.gestor;
  $("#mi-motivo-w").hidden = $("#mi-rejeitar").hidden = $("#mi-aprovar").hidden = !aberta;
  Inv.renderRev();
  $("#m-inv").classList.add("on");
};
Inv.renderRev = function(){
  const c = Inv.rev, aberta = c.estado === "por_aprovar" && D.gestor, ges = D.gestor;
  const ls = c.linhas.slice().sort((x, y) => Math.abs(difInv(y)) - Math.abs(difInv(x)) || x.c.localeCompare(y.c));
  const difs = ls.filter(l => difInv(l)), val = l => difInv(l) * (artigoPorCodigo(l.c)?.v || 0);
  const mais = difs.filter(l => difInv(l) > 0).length, menos = difs.length - mais;
  $("#mi-resumo").innerHTML = `<div><b>${ls.length}</b> artigos contados</div><div><b>${ls.length - difs.length}</b> certos</div>
    <div><b>${difs.length}</b> com diferença${difs.length ? ` <span class="muted">(${menos} a menos · ${mais} a mais)</span>` : ""}</div>` +
    (ges ? `<div><b>${euro(difs.reduce((t, l) => t + val(l), 0))}</b> valor das diferenças</div>` : "");
  $("#mi-tab").innerHTML = `<tr>${aberta ? "<th>Acertar</th>" : ""}<th>Código</th><th>Descrição</th><th class="n">Sistema</th><th class="n">Contado</th><th class="n">Diferença</th>
      ${ges ? `<th class="n">Valor</th>` : ""}${aberta ? "" : "<th></th>"}</tr>` +
    ls.map(l => { const d = difInv(l), a = artigoPorCodigo(l.c); return `<tr class="${d ? "" : "certo"}">
      ${aberta ? `<td>${d ? `<input type="checkbox" data-misel="${esc(l.c)}" ${Inv.sel.has(l.c) ? "checked" : ""} aria-label="Acertar ${esc(l.c)}">` : ""}</td>` : ""}
      <td class="cod">${esc(l.c)}</td><td>${esc(a?.d || "")}</td><td class="n">${fmt(l.sistema)}</td><td class="n">${fmt(l.contado)}</td>
      <td class="n ${d > 0 ? "dif-mais" : d < 0 ? "dif-menos" : ""}">${d ? (d > 0 ? "+" : "−") + fmt(Math.abs(d)) : "certo"}</td>
      ${ges ? `<td class="n">${d && a?.v ? euro(val(l)) : ""}</td>` : ""}
      ${aberta ? "" : `<td>${l.acertado ? `<span class="est est-enc">acertado</span>` : ""}</td>`}</tr>`; }).join("");
  const n = [...Inv.sel].length;
  $("#mi-aprovar").textContent = n ? `Aprovar e acertar ${n} ${n === 1 ? "artigo" : "artigos"}` : "Aprovar sem acertos";
};
Inv.aprovar = async function(){
  const c = Inv.rev, cods = [...Inv.sel], n = cods.length;
  if (!await pergunta(n ? `Aprovar a contagem Nº ${c.numero} e acertar o stock de ${n} ${n === 1 ? "artigo" : "artigos"}? Cada acerto fica nos Movimentos como entrada ou saída de ACERTO (referência "Inventário ${c.numero}").`
      : `Aprovar a contagem Nº ${c.numero} sem acertar nenhum artigo?`, { sim: "Aprovar" })) return;
  await fecharInv(true, cods);
};
Inv.rejeitar = async function(){
  const motivo = $("#mi-motivo").value.trim();
  if (!motivo){ som("erro"); $("#mi-erro").textContent = "Indique o motivo da rejeição (ex.: contar de novo a estante)."; $("#mi-motivo").focus(); return; }
  if (!await pergunta(`Rejeitar a contagem Nº ${Inv.rev.numero}? O stock fica como está.`, { sim: "Rejeitar" })) return;
  await fecharInv(false, [], motivo);
};
async function fecharInv(aprovar, cods, motivo){
  $("#mi-erro").textContent = ""; $("#mi-aprovar").disabled = $("#mi-rejeitar").disabled = true;
  try {
    const c = await fecharContagem(Inv.rev, aprovar, cods, motivo);
    $("#m-inv").classList.remove("on"); som("ok");
    toast(aprovar ? `✓ Contagem Nº ${c.numero} aprovada${cods.length ? ` · ${cods.length} ${cods.length === 1 ? "acerto registado" : "acertos registados"}` : ""}` : `Contagem Nº ${c.numero} rejeitada`);
    contarEncomendar(); if (vista === "inventario") Inv.render();
  } catch (err){ som("erro"); $("#mi-erro").textContent = err.message || String(err); }
  finally { $("#mi-aprovar").disabled = $("#mi-rejeitar").disabled = false; }
}
$("#m-inv").addEventListener("change", e => {
  const c = e.target.dataset.misel; if (c === undefined) return;
  e.target.checked ? Inv.sel.add(c) : Inv.sel.delete(c); Inv.renderRev();
});

/* "O que existe": muda com a localização escolhida e com a procura */
$("#inv-zona").addEventListener("change", () => Inv.renderExiste());
$("#inv-q").addEventListener("input", () => Inv.renderExiste());
