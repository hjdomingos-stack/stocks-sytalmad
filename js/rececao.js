"use strict";
/* =====================================================================
   RECEÇÃO · separador Receção (operadores e gestores) · SÓ LEITURA
   As entradas da mercadoria dão-se no Picar: no campo «Pedido» escreve-se o nº
   do pedido que vem na guia (basta o fim: 4 → A202612004) e as entradas dos
   artigos desse pedido ficam ligadas a ele (movimentos.encomenda; ver
   pedidoAtivo() em app.js). Aqui só se vê o que já chegou:
   1. Lista dos pedidos enviados (#rc-inicio), com três separadores: «À espera»
      (de origem: por receber ou parcial), «Recebidos» (tudo recebido ou receção
      fechada; o mais recente primeiro) e «Todos». Procura-se pelo nº (ou o fim)
      ou pelo fornecedor; picar um artigo mostra o pedido à espera que o tem.
   2. Um pedido (#rc-pedido): encomendado / recebido / falta de cada artigo e as
      entradas ligadas ao pedido (data, quantidade, guia), mais as que chegaram
      com ele mas não estão no pedido. «Dar entrada no Picar» abre o Picar com
      esse pedido escolhido.
   Fechar a receção de um pedido (o resto já não vem) e reabri-la: só gestores
   (função fechar_rececao no Supabase). O trigger movimentos_encomenda_valida
   só aceita entradas de artigos que estão no pedido enviado.
   ===================================================================== */
let REC = null;   // pedido aberto: { e (pedido), ult (último código picado), linhas: [{ c, d, u, enc, rec }], entradas }
let REC_FILTRO = "espera";   // separador da lista: espera (de origem) / recebidos (recebido ou fechada) / todos
let REC_ESCOLHA = null;   // artigo picado que está em vários pedidos: { a, cids (pedidos possíveis) }
const Rec = {};
const ESTADO_REC = { "por receber": "est-enc", parcial: "est-ENCOMENDAR", recebido: "", fechada: "est-A-ESGOTAR" };
const recAberta = e => ["por receber", "parcial"].includes(estadoRececao(e));
const pedidosEnviados = () => (DB.encomendas || []).filter(e => pedEnviado(e) && e.numero);
const faltaDe = l => Math.max(0, Math.round((l.enc - l.rec) * 1000) / 1000);

/* ---------- ecrã: escolher o pedido ou o pedido aberto ---------- */
Rec.render = function(){
  $("#rc-inicio").hidden = !!REC; $("#rc-pedido").hidden = !REC;
  if (REC) return Rec.renderPedido();
  Rec.renderLista();
  lerRecebido().then(() => { if (vista === "rececao" && !REC) Rec.renderLista(); })
    .catch(e => { console.warn(e); if (D.modo === "supabase" && !D.online) return; Rec.aviso(esc(e.message || String(e)), true); });
};
/* Barra de aviso por cima da lista (txt em HTML; erro = vermelho, senão verde) */
Rec.aviso = function(txt, erro){
  const el = $("#rc-aviso"); el.hidden = !txt; el.innerHTML = txt || ""; el.classList.toggle("erro", !!erro); el.classList.toggle("ok", !!txt && !erro);
};
/* Pedidos de cada separador da lista */
const FILTRO_REC = {
  espera: recAberta,
  recebidos: e => ["recebido", "fechada"].includes(estadoRececao(e)),
  todos: () => true,
};
/* Procura no que se escreveu, dentro do separador (filtro; de origem o escolhido em REC_FILTRO):
   só algarismos = nº do pedido (até 3 = a sequência do mês: 4 → A……004); texto = fornecedor ou nº. */
function pedidosRececao(q, filtro){
  q = q.trim();
  const l = pedidosEnviados().filter(FILTRO_REC[filtro || REC_FILTRO] || recAberta);
  if (!q) return l;
  const dig = q.replace(/\D/g, ""), so = /^[\d\s]+$/.test(q), k = chave(q);
  return l.filter(e => {
    if (so) return dig.length <= 3 ? +e.numero.slice(7) === +dig : e.numero.replace(/\D/g, "").endsWith(dig);
    return chave(e.numero).includes(k) || chave(e.forn).includes(k);
  });
}
/* Lista dos pedidos (ecrã #rc-inicio): separadores À espera / Recebidos / Todos, ou, depois de picar
   um artigo que está em vários pedidos, só esses (REC_ESCOLHA) */
const REC_MAX = 50;   // sem nada escrito, «Recebidos» e «Todos» mostram só os mais recentes
const REC_NOMES = { espera: "À espera", recebidos: "Recebidos", todos: "Todos" };
Rec.renderLista = function(){
  const q = $("#rc-num").value.trim(), esc_ = REC_ESCOLHA, f = REC_FILTRO;
  let l = esc_ ? pedidosEnviados().filter(e => esc_.cids.includes(e.cid)) : pedidosRececao(q);
  // ordem: nos recebidos, a última entrada mais recente primeiro; nos outros, o envio mais recente primeiro
  const env = e => e.enviado || e.data || "", ult = e => ultimaRececao(e) || (e.recFechada || "").slice(0, 10) || env(e);
  l = l.slice().sort((a, b) => f === "recebidos" && !esc_ ? ult(b).localeCompare(ult(a)) || env(b).localeCompare(env(a)) : env(b).localeCompare(env(a)));
  const total = l.length, corta = !esc_ && !q && f !== "espera" && total > REC_MAX;
  if (corta) l = l.slice(0, REC_MAX);
  const linha = e => {
    const st = estadoRececao(e), falta = e.linhas.filter(x => recebidoDe(e, x.codigo) < +x.quantidade - 1e-9).length, u = ultimaRececao(e);
    return `<tr class="rc-l" data-rcped="${esc(e.cid)}"><td class="cod rc-n">${esc(e.numero)}</td><td><b>${esc(e.forn)}</b></td>
      <td>${dataPT(env(e).slice(0, 10))}${e.prazo ? `<div class="muted">prazo ${dataPT(e.prazo)}</div>` : ""}</td>
      <td>${e.linhas.length} · <span class="muted">${esc(e.linhas.slice(0, 3).map(x => x.codigo).join(", "))}${e.linhas.length > 3 ? "…" : ""}</span></td>
      <td>${celRececao(e)}${st === "parcial" ? `<div class="muted">faltam ${falta} ${falta === 1 ? "artigo" : "artigos"}</div>` : ""}${u && st !== "por receber" ? `<div class="muted">última entrada ${dataPT(u)}</div>` : ""}</td>
      <td class="ped-acoes">${recAberta(e) ? `<button class="btn pri" data-rcdar="${esc(e.cid)}">Dar entrada</button>` : ""}<button class="btn" data-rcped="${esc(e.cid)}">Ver</button></td></tr>`;
  };
  // separadores (com quantos pedidos tem cada um, já com o que se escreveu)
  const chips = esc_ ? "" : `<div class="barra rc-filtro"><span class="grupo chips">${Object.keys(REC_NOMES).map(k =>
    `<button class="chip ${k === f ? "on" : ""}" data-rcf="${k}">${REC_NOMES[k]} <span class="muted">${pedidosRececao(q, k).length}</span></button>`).join("")}</span></div>`;
  const tit = esc_ ? `O artigo ${esc(esc_.a.c)} está em ${l.length} pedidos à espera`
    : { espera: "À espera de mercadoria", recebidos: "Pedidos recebidos", todos: "Todos os pedidos enviados" }[f];
  const sub = esc_ ? `toque no pedido para o ver <button class="btn" id="rc-esc-cancelar">Cancelar</button>`
    : `${corta ? `os ${REC_MAX} mais recentes de ` : ""}${total} ${total === 1 ? "pedido" : "pedidos"}${q ? ` com «${esc(q)}»` : ""}`;
  // nada neste separador: dizer se há noutro
  let vazio = q ? `Nenhum pedido ${{ espera: "à espera", recebidos: "recebido", todos: "enviado" }[f]} com esse número ou fornecedor.`
    : { espera: "Não há pedidos à espera de mercadoria.", recebidos: "Ainda não há pedidos recebidos.", todos: "Ainda não há pedidos enviados." }[f];
  const noTodos = f !== "todos" && q ? pedidosRececao(q, "todos").length : 0;
  if (noTodos) vazio += ` <button class="btn" data-rcf="todos">Ver em Todos (${noTodos})</button>`;
  $("#rc-lista").innerHTML = `${chips}<div class="forn ${esc_ ? "por-confirmar" : ""}"><div class="forn-cab"><h2>${tit}</h2><span class="muted">${sub}</span></div>
    ${l.length ? `<div class="scroll"><table><tr><th>Nº pedido</th><th>Fornecedor</th><th>Enviado</th><th>Artigos</th><th>Receção</th><th></th></tr>${l.map(linha).join("")}</table></div>`
      : `<p class="muted inv-vazio">${vazio}</p>`}</div>`;
};
/* Enter no campo do nº: se só há um pedido, abre-o */
Rec.procurar = function(){
  const q = $("#rc-num").value;
  let l = pedidosRececao(q);
  if (!l.length) l = pedidosRececao(q, "todos");   // o nº da guia de um pedido já recebido também abre (para ver)
  if (l.length === 1) return Rec.abrir(l[0]);
  if (!l.length){ som("erro"); toast("Nenhum pedido com esse número.", true); }
};

/* ---------- abrir um pedido (só leitura) ---------- */
Rec.abrir = async function(e, leitura){
  if (vista !== "rececao") await irPara("rececao");
  REC_ESCOLHA = null; Rec.aviso("");
  REC = { e, ult: leitura ? leitura.a.c : null, entradas: null,
    linhas: e.linhas.map(l => ({ c: l.codigo, d: l.descricao, u: l.unidade || "", enc: +l.quantidade, rec: 0 })) };
  $("#mr-erro").textContent = "";
  Rec.recalcular(); Rec.render(); window.scrollTo(0, 0);
  try { await lerRecebido([e.numero]); } catch (err){ console.warn(err); }   // sem rede: fica o que se sabia
  if (REC && REC.e === e){ Rec.recalcular(); Rec.renderPedido(); }
  try { const l = await entradasDoPedido(e); if (REC && REC.e === e){ REC.entradas = l; Rec.renderEntradas(); } }
  catch (err){ console.warn(err); if (REC && REC.e === e){ REC.entradas = []; Rec.renderEntradas(err.message || String(err)); } }
};
Rec.recalcular = function(){ for (const l of REC.linhas) l.rec = recebidoDe(REC.e, l.c); };
Rec.voltar = function(){ REC = null; $("#rc-num").value = ""; Rec.render(); };

/* Estado de cada artigo do pedido */
function ficaRec(l){
  const d = Math.round((l.rec - l.enc) * 1000) / 1000;
  if (d === 0) return `<span class="est">completo</span>`;
  if (d > 0) return `<span class="est est-enc">+${fmt(d)} a mais</span>`;
  return l.rec > 0 ? `<span class="est est-ENCOMENDAR">faltam ${fmt(-d)}</span>` : `<span class="muted">não chegou</span>`;
}
Rec.renderPedido = function(){
  const e = REC.e, fechada = !!e.recFechada;
  $("#mr-tit").textContent = `Pedido Nº ${e.numero} · ${e.forn}`;
  $("#mr-info").innerHTML = `Enviado ${dataPT((e.enviado || e.data || "").slice(0, 10))}${e.envPor ? ` por ${esc(e.envPor)}` : ""}` +
    `${e.prazo ? ` · prazo de entrega ${dataPT(e.prazo)}` : ""} · ${e.linhas.length} ${e.linhas.length === 1 ? "artigo" : "artigos"} · ${celRececao(e)}` +
    (fechada ? `<br><b>Receção fechada</b> por ${esc(e.recPor || "—")} em ${dataPT(e.recFechada.slice(0, 10))}: ${esc(e.recMotivo)}.` +
      `${D.gestor ? "" : " Se chegou mais mercadoria, fale com um gestor para a reabrir."}` : "");
  $("#mr-tab").innerHTML = `<tr><th>Código</th><th>Descrição</th><th class="n">Encomendado</th><th class="n">Recebido</th><th class="n">Falta</th><th>Estado</th></tr>` +
    REC.linhas.map(l => { const falta = faltaDe(l); return `<tr class="${l.c === REC.ult ? "ativo" : ""} ${falta ? "" : "ja-completo"}">
      <td class="cod">${esc(l.c)}</td><td>${esc(l.d)}${l.u ? ` <span class="muted">· ${esc(l.u)}</span>` : ""}</td>
      <td class="n">${fmt(l.enc)}</td><td class="n">${l.rec ? fmt(l.rec) : ""}</td><td class="n ${falta ? "falta" : ""}">${falta ? fmt(falta) : ""}</td>
      <td>${ficaRec(l)}</td></tr>`; }).join("");
  const faltam = REC.linhas.filter(l => faltaDe(l) > 0), amais = REC.linhas.filter(l => l.rec > l.enc + 1e-9);
  const completos = REC.linhas.length - faltam.length;
  $("#mr-resumo").innerHTML = `<div><b>${completos}</b> de ${REC.linhas.length} ${completos === 1 ? "artigo completo" : "artigos completos"}</div>
     <div class="${faltam.length ? "aviso" : ""}"><b>${faltam.length}</b> com falta${faltam.length ? `: <span class="muted">${esc(faltam.slice(0, 4).map(l => `${l.c} (−${fmt(faltaDe(l))})`).join(", "))}${faltam.length > 4 ? "…" : ""}</span>` : ""}</div>
     <div class="${amais.length ? "aviso" : ""}"><b>${amais.length}</b> a mais${amais.length ? `: <span class="muted">${esc(amais.map(l => `${l.c} (+${fmt(l.rec - l.enc)})`).join(", "))}</span>` : ""}</div>`;
  $("#rc-dar").hidden = fechada || !recAberta(e);
  $("#mr-fechar-ped").hidden = !D.gestor || fechada || estadoRececao(e) === "recebido";
  $("#mr-reabrir").hidden = !D.gestor || !fechada;
  Rec.renderEntradas();
};
/* Entradas ligadas ao pedido (e as que chegaram com ele mas não estão no pedido) */
Rec.renderEntradas = function(erro){
  const el = $("#mr-entradas"), l = REC.entradas;
  if (!l){ el.innerHTML = `<p class="muted">A ler as entradas…</p>`; return; }
  el.innerHTML = (erro ? `<p class="alerta erro">${esc(erro)}</p>` : "") + (!l.length ? `<p class="muted">Ainda não há entradas deste pedido. Dão-se no Picar, com o nº do pedido no campo «Pedido».</p>` :
    `<table class="me-tab"><tr><th>Data</th><th>Código</th><th>Descrição</th><th class="n">Quantidade</th><th>Guia</th><th></th></tr>` +
    l.map(m => `<tr class="${m.fora ? "rc-fora" : ""}"><td>${dataPT(m.data)}</td><td class="cod">${esc(m.c)}</td><td>${esc(m.d || "")}</td>
      <td class="n">+${fmt(m.qt)}</td><td>${esc(m.ref || "")}</td>
      <td>${m.fora ? `<span class="est est-NEGATIVO">fora do pedido</span>` : ""}${m.local ? ` <span class="muted">por enviar</span>` : ""}</td></tr>`).join("") + `</table>`);
};

/* ---------- leitura da pistola no separador Receção: mostra o pedido desse artigo ---------- */
Rec.lido = function(a){
  if (REC){
    const i = REC.linhas.findIndex(l => l.c === a.c);
    if (i < 0){ som("erro"); return toast(`${a.c} não está no pedido Nº ${REC.e.numero}.`, true); }
    som("bip"); REC.ult = a.c; Rec.renderPedido(); return;
  }
  const l = pedidosEnviados().filter(e => recAberta(e) && e.linhas.some(x => x.codigo === a.c));
  if (l.length === 1){ som("bip"); return Rec.abrir(l[0], { a }); }
  if (l.length > 1){
    som("bip"); REC_ESCOLHA = { a, cids: l.map(e => e.cid) }; $("#rc-num").value = "";
    Rec.aviso(""); return Rec.renderLista();
  }
  som("erro");
  Rec.aviso(`<b>${esc(a.c)}</b> (${esc(a.d)}) não está em nenhum pedido à espera de mercadoria. ` +
    `<button class="btn" data-rcpicar="${esc(a.c)}">Dar entrada no Picar</button>`, true);
};

/* Fechar a receção (o resto já não vem) · só gestores */
Rec.fecharPed = async function(e = REC.e){
  const motivo = await pergunta(`Fechar a receção do pedido Nº ${e.numero}? O que falta deixa de se esperar. Motivo:`,
    { valor: "O fornecedor já não envia o resto", sim: "Fechar pedido" });
  if (motivo === null) return;
  if (!motivo.trim()) return toast("Indique o motivo.", true);
  await fecharRececao(e, motivo.trim());
  som("ok"); toast(`Pedido Nº ${e.numero}: receção fechada`);
  if (vista === "rececao") Rec.render(); else renderPedidosVista();
};
Rec.reabrir = async function(){
  await fecharRececao(REC.e, null, true);
  toast(`Pedido Nº ${REC.e.numero}: receção reaberta`); Rec.renderPedido();
};

/* Enter no nº do pedido abre-o */
$("#v-rececao").addEventListener("input", ev => { if (ev.target.id === "rc-num"){ REC_ESCOLHA = null; Rec.renderLista(); } });
$("#v-rececao").addEventListener("keydown", ev => {
  if (ev.key !== "Enter" || ev.defaultPrevented) return;          // (a pistola já foi tratada)
  if (ev.target.id === "rc-num"){ ev.preventDefault(); Rec.procurar(); }
});

/* Célula "Receção" (lista da Receção e Gestão → Pedidos) */
function celRececao(e){
  const st = estadoRececao(e); if (!st) return "";
  const n = e.linhas.filter(l => recebidoDe(e, l.codigo) >= +l.quantidade - 1e-9).length;
  return `<span class="est ${ESTADO_REC[st]}">${st}${st === "parcial" ? ` · ${n} de ${e.linhas.length}` : ""}</span>` +
    (st === "fechada" && e.recMotivo ? `<div class="muted">${esc(e.recMotivo)}</div>` : "");
}
