"use strict";
/* =====================================================================
   RECEÇÃO CONTRA A ENCOMENDA · separador Receção (operadores e gestores)
   Quando chega mercadoria de um pedido de encomenda (já enviado):
   1. Escolher o pedido (ecrã #rc-inicio), de uma de três maneiras:
      - picar logo uma caixa do que chegou: a app procura os pedidos à espera
        que têm esse artigo; se só há um, abre-o (e a leitura já conta); se há
        vários, mostra-os para tocar no que vem na guia;
      - escrever o nº do pedido que vem na guia (basta o fim: 4 → A202612004)
        ou o nome do fornecedor;
      - tocar no pedido na lista dos que estão à espera.
      A lista tem três separadores: «À espera» (de origem: por receber ou parcial),
      «Recebidos» (tudo recebido ou receção fechada; o mais recente primeiro) e
      «Todos». O que se escreve no campo procura dentro do separador escolhido.
   2. Com o pedido aberto (#rc-pedido): guia de transporte, data e, para cada
      artigo, encomendado / já recebido / falta / "chegou agora". A pistola soma
      ao "chegou agora" (uma caixa do fornecedor soma as unidades da caixa);
      também se escreve a quantidade ou se toca em "Tudo" (= o que falta).
      Um artigo que não está no pedido: a app pergunta se é para dar entrada
      na mesma (fica entrada normal, com a guia, sem ligação ao pedido).
   3. "Registar entrada" (ou #CONFIRMAR na pistola): as entradas vão pela fila
      do tablet, como as do Picar (registarRececao em dados.js), ligadas ao pedido.
      Se ainda falta mercadoria, o pedido fica aberto (mesma guia) para continuar a picar;
      só volta à lista quando fica completo (ou com «Outro pedido»).
   No Picar, dar entrada de um artigo de um pedido à espera pergunta se é para vir para aqui
   (avisoRececao em app.js), para a mesma mercadoria não entrar duas vezes.
   Fechar a receção de um pedido (o resto já não vem) e reabri-la: só gestores
   (função fechar_rececao no Supabase). O trigger movimentos_encomenda_valida
   só aceita entradas de artigos que estão no pedido enviado.
   ===================================================================== */
let REC = null;   // pedido aberto: { e (pedido), ult (código picado por último), linhas: [{ c, d, u, enc, rec, agora (texto), fora }] }
let REC_FILTRO = "espera";   // separador da lista: espera (de origem) / recebidos (recebido ou fechada) / todos
let REC_ESCOLHA = null;   // leitura à espera de se escolher o pedido: { a, cf, cids (pedidos possíveis) }
const Rec = {};
const ESTADO_REC = { "por receber": "est-enc", parcial: "est-ENCOMENDAR", recebido: "", fechada: "est-A-ESGOTAR" };
const recAberta = e => ["por receber", "parcial"].includes(estadoRececao(e));
const pedidosEnviados = () => (DB.encomendas || []).filter(e => pedEnviado(e) && e.numero);
const qtAgora = l => { const q = num(l.agora); return l.agora.trim() === "" ? 0 : q; };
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
      <td class="ped-acoes"><button class="btn ${recAberta(e) ? "pri" : ""}" data-rcped="${esc(e.cid)}">${recAberta(e) ? "Receber" : "Ver"}</button></td></tr>`;
  };
  // separadores (com quantos pedidos tem cada um, já com o que se escreveu)
  const chips = esc_ ? "" : `<div class="barra rc-filtro"><span class="grupo chips">${Object.keys(REC_NOMES).map(k =>
    `<button class="chip ${k === f ? "on" : ""}" data-rcf="${k}">${REC_NOMES[k]} <span class="muted">${pedidosRececao(q, k).length}</span></button>`).join("")}</span></div>`;
  const tit = esc_ ? `O artigo ${esc(esc_.a.c)} está em ${l.length} pedidos à espera`
    : { espera: "À espera de mercadoria", recebidos: "Pedidos recebidos", todos: "Todos os pedidos enviados" }[f];
  const sub = esc_ ? `toque no pedido cujo número vem na guia <button class="btn" id="rc-esc-cancelar">Cancelar</button>`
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

/* ---------- abrir um pedido ---------- */
Rec.abrir = async function(e, leitura){
  if (vista !== "rececao") await irPara("rececao");
  REC_ESCOLHA = null; Rec.aviso("");
  REC = { e, ult: null, linhas: e.linhas.map(l => ({ c: l.codigo, d: l.descricao, u: l.unidade || "", enc: +l.quantidade, rec: 0, agora: "" })) };
  $("#mr-guia").value = ""; $("#mr-data").value = hoje(); $("#mr-erro").textContent = ""; $("#mr-ok").hidden = true;
  Rec.recalcular(); Rec.render(); window.scrollTo(0, 0);
  if (leitura) Rec.lido(leitura.a, leitura.cf);
  try { await lerRecebido([e.numero]); } catch (err){ console.warn(err); }   // sem rede: fica o que se sabia
  if (REC && REC.e === e){ Rec.recalcular(); Rec.renderPedido(); }
};
Rec.recalcular = function(){ for (const l of REC.linhas) l.rec = l.fora ? 0 : recebidoDe(REC.e, l.c); };
/* Voltar à lista (pergunta se há quantidades por registar) */
Rec.voltar = async function(){
  if (REC && REC.linhas.some(l => qtAgora(l) > 0) &&
      !await pergunta("Há quantidades por registar. Sair sem registar?", { sim: "Sair sem registar" })) return;
  REC = null; $("#rc-num").value = ""; Rec.render();
};

/* Como fica o artigo depois desta receção */
function ficaRec(l){
  const q = qtAgora(l), tot = l.rec + (q > 0 ? q : 0), d = Math.round((tot - l.enc) * 1000) / 1000;
  if (!(q >= 0)) return `<span class="est est-NEGATIVO">quantidade inválida</span>`;
  if (l.fora) return q > 0 ? `<span class="est est-enc">entrada sem pedido</span>` : `<span class="muted">—</span>`;
  if (d === 0) return `<span class="est">completo</span>`;
  if (d > 0) return `<span class="est est-enc">+${fmt(d)} a mais</span>`;
  return tot > 0 || q > 0 ? `<span class="est est-ENCOMENDAR">faltam ${fmt(-d)}</span>` : `<span class="muted">não chegou</span>`;
}
Rec.renderPedido = function(){
  const e = REC.e, fechada = !!e.recFechada;
  $("#mr-tit").textContent = `Pedido Nº ${e.numero} · ${e.forn}`;
  $("#mr-info").innerHTML = `Enviado ${dataPT((e.enviado || e.data || "").slice(0, 10))}${e.envPor ? ` por ${esc(e.envPor)}` : ""}` +
    `${e.prazo ? ` · prazo de entrega ${dataPT(e.prazo)}` : ""} · ${e.linhas.length} ${e.linhas.length === 1 ? "artigo" : "artigos"} · ${celRececao(e)}` +
    (fechada ? `<br><b>Receção fechada</b> por ${esc(e.recPor || "—")} em ${dataPT(e.recFechada.slice(0, 10))}: ${esc(e.recMotivo)}.` +
      `${D.gestor ? "" : " Se chegou mais mercadoria, fale com um gestor para a reabrir."}` : "");
  $("#mr-tab").innerHTML = `<tr><th>Código</th><th>Descrição</th><th class="n">Encomendado</th><th class="n">Já recebido</th><th class="n">Falta</th>
      <th class="n">Chegou agora</th><th></th><th>Fica</th></tr>` +
    REC.linhas.map((l, i) => { const falta = faltaDe(l); return `<tr class="${l.c === REC.ult ? "ativo" : ""} ${falta || l.fora ? "" : "ja-completo"} ${l.fora ? "rc-fora" : ""}">
      <td class="cod">${esc(l.c)}</td><td>${esc(l.d)}${l.u ? ` <span class="muted">· ${esc(l.u)}</span>` : ""}${l.fora ? ` <span class="est est-NEGATIVO">fora do pedido</span>` : ""}</td>
      <td class="n">${l.fora ? "" : fmt(l.enc)}</td><td class="n">${l.rec ? fmt(l.rec) : ""}</td><td class="n ${falta && !l.fora ? "falta" : ""}">${falta && !l.fora ? fmt(falta) : ""}</td>
      <td class="n"><input class="me-qt" data-recqt="${i}" inputmode="decimal" value="${esc(l.agora)}" placeholder="0" ${fechada ? "disabled" : ""} aria-label="Chegou agora de ${esc(l.c)}"></td>
      <td>${falta && !l.fora && !fechada ? `<button class="btn" data-rectudo="${i}">Tudo</button>` : ""}</td>
      <td id="mr-fica-${i}">${ficaRec(l)}</td></tr>`; }).join("");
  Rec.resumo();
};
/* Resumo e botões (sem redesenhar a tabela, para não tirar o cursor do campo) */
Rec.resumo = function(){
  const e = REC.e, fechada = !!e.recFechada;
  REC.linhas.forEach((l, i) => { const c = $("#mr-fica-" + i); if (c) c.innerHTML = ficaRec(l); });
  const agora = REC.linhas.filter(l => qtAgora(l) > 0), un = agora.reduce((t, l) => t + qtAgora(l), 0);
  const ped = REC.linhas.filter(l => !l.fora), fora = agora.filter(l => l.fora);
  const depois = ped.map(l => ({ l, d: l.rec + Math.max(0, qtAgora(l) || 0) - l.enc }));
  const faltam = depois.filter(x => x.d < -1e-9), amais = depois.filter(x => x.d > 1e-9), completos = depois.length - faltam.length - amais.length;
  $("#mr-resumo").innerHTML = !agora.length ? `<p class="muted">Pique as caixas que chegaram ou escreva as quantidades.</p>` :
    `<div><b>${agora.length}</b> ${agora.length === 1 ? "artigo" : "artigos"} a registar <span class="muted">(${fmt(un)} unidades)</span></div>
     <div><b>${completos}</b> ${completos === 1 ? "fica completo" : "ficam completos"}</div>
     <div class="${faltam.length ? "aviso" : ""}"><b>${faltam.length}</b> com falta${faltam.length ? `: <span class="muted">${esc(faltam.slice(0, 4).map(x => `${x.l.c} (−${fmt(-x.d)})`).join(", "))}${faltam.length > 4 ? "…" : ""}</span>` : ""}</div>
     <div class="${amais.length || fora.length ? "aviso" : ""}"><b>${amais.length + fora.length}</b> a mais${amais.length || fora.length ? `: <span class="muted">${esc([...amais.map(x => `${x.l.c} (+${fmt(x.d)})`), ...fora.map(l => `${l.c} (fora do pedido)`)].join(", "))}</span>` : ""}</div>`;
  $("#mr-registar").textContent = agora.length ? `Registar entrada (${agora.length} ${agora.length === 1 ? "artigo" : "artigos"})` : "Registar entrada";
  $("#mr-registar").disabled = fechada || !agora.length;
  $("#mr-tudo").hidden = fechada || !ped.some(l => faltaDe(l) > 0);
  $("#mr-fechar-ped").hidden = !D.gestor || fechada || estadoRececao(e) === "recebido";
  $("#mr-reabrir").hidden = !D.gestor || !fechada;
};

/* ---------- leitura da pistola no separador Receção ---------- */
Rec.lido = async function(a, cf){
  if (!REC) return Rec.lidoSemPedido(a, cf);
  if (REC.e.recFechada){ som("erro"); return toast("A receção deste pedido está fechada." + (D.gestor ? " Reabra-a para registar." : " Fale com um gestor."), true); }
  let i = REC.linhas.findIndex(l => l.c === a.c);
  if (i < 0){
    som("erro");
    if (!await pergunta(`${a.c} (${a.d}) não está no pedido Nº ${REC.e.numero}. Dar entrada na mesma, sem ligação ao pedido?`,
        { sim: "Dar entrada na mesma", nao: "Não" })) return;
    REC.linhas.push({ c: a.c, d: a.d, u: a.u || "", enc: 0, rec: 0, agora: "", fora: true }); i = REC.linhas.length - 1;
  }
  const l = REC.linhas[i];
  l.agora = qtTxt((qtAgora(l) || 0) + (cf ? cf.un : 1)); REC.ult = l.c; som("bip"); Rec.renderPedido();
  $(`[data-recqt="${i}"]`)?.closest("tr").scrollIntoView({ block: "nearest" });
};
/* Picou-se uma caixa sem pedido aberto: em que pedidos à espera está este artigo? */
Rec.lidoSemPedido = function(a, cf){
  const l = pedidosEnviados().filter(e => recAberta(e) && e.linhas.some(x => x.codigo === a.c));
  if (l.length === 1){ som("bip"); return Rec.abrir(l[0], { a, cf }); }
  if (l.length > 1){
    som("bip"); REC_ESCOLHA = { a, cf, cids: l.map(e => e.cid) }; $("#rc-num").value = "";
    Rec.aviso(""); return Rec.renderLista();
  }
  som("erro");
  Rec.aviso(`<b>${esc(a.c)}</b> (${esc(a.d)}) não está em nenhum pedido à espera de mercadoria. Escreva o nº do pedido que vem na guia, ` +
    `ou dê entrada sem pedido no Picar. <button class="btn" data-rcpicar="${esc(a.c)}">Dar entrada no Picar</button>`, true);
};

Rec.tudo = function(i){
  const ls = i === undefined ? REC.linhas : [REC.linhas[i]];
  ls.forEach(l => { const falta = faltaDe(l); if (falta > 0 && !l.fora) l.agora = qtTxt(falta); });
  Rec.renderPedido();
};
Rec.registar = async function(){
  $("#mr-erro").textContent = "";
  const e = REC.e, guia = $("#mr-guia").value.trim(), data = $("#mr-data").value || hoje();
  if (e.recFechada) return;
  const mau = REC.linhas.find(l => !(qtAgora(l) >= 0)); if (mau){ $("#mr-erro").textContent = "Quantidade inválida em " + mau.c; return; }
  const ls = REC.linhas.filter(l => qtAgora(l) > 0);
  if (!ls.length){ $("#mr-erro").textContent = "Indique o que chegou: pique as caixas ou escreva as quantidades."; return; }
  const amais = ls.filter(l => !l.fora && l.rec + qtAgora(l) > l.enc + 1e-9), fora = ls.filter(l => l.fora);
  if (!await pergunta(`Registar a entrada de ${ls.length} ${ls.length === 1 ? "artigo" : "artigos"} (${fmt(ls.reduce((t, l) => t + qtAgora(l), 0))} unidades) do pedido Nº ${e.numero}` +
      `${guia ? `, guia ${guia}` : " (sem guia de transporte)"}?` +
      (amais.length ? ` Atenção: chegou mais do que o encomendado em ${amais.map(l => l.c).join(", ")}.` : "") +
      (fora.length ? ` ${fora.map(l => l.c).join(", ")} ${fora.length === 1 ? "entra" : "entram"} sem ligação ao pedido.` : ""), { sim: "Registar entrada" })) return;
  await registarRececao(e, ls.map(l => ({ c: l.c, d: l.d, qt: qtAgora(l), fora: !!l.fora })), guia, data);
  som("ok");
  REC.linhas = REC.linhas.filter(l => !l.fora); REC.linhas.forEach(l => { l.agora = ""; }); Rec.recalcular();
  const faltam = REC.linhas.filter(l => faltaDe(l) > 0);
  const msg = `✓ Entrada registada: ${ls.length} ${ls.length === 1 ? "artigo" : "artigos"} do pedido Nº ${esc(e.numero)}${guia ? `, guia ${esc(guia)}` : ""}. ` +
    (faltam.length ? `Ficam a faltar ${faltam.length} ${faltam.length === 1 ? "artigo" : "artigos"} (${esc(faltam.slice(0, 4).map(l => `${l.c}: ${fmt(faltaDe(l))}`).join(", "))}${faltam.length > 4 ? "…" : ""}): o pedido continua à espera.`
      : "O pedido ficou completo.");
  if (faltam.length){
    // ainda falta mercadoria: o pedido fica aberto (com a mesma guia) para se continuar a picar sem voltar a procurá-lo
    $("#mr-ok").innerHTML = msg + " Pode continuar a picar o que chegou deste pedido, ou tocar em «Outro pedido».";
    $("#mr-ok").hidden = false; Rec.renderPedido();
  } else { REC = null; $("#rc-num").value = ""; Rec.aviso(msg); Rec.render(); }
  contarEncomendar();
  if (faltam.length && D.gestor && !await pergunta(`Ficam a faltar ${faltam.length} ${faltam.length === 1 ? "artigo" : "artigos"} do pedido Nº ${e.numero}. O fornecedor ainda os vai enviar?`,
      { sim: "Sim, fica em aberto", nao: "Não, fechar o pedido" })) await Rec.fecharPed(e);
};
/* Fechar a receção (o resto já não vem) · só gestores */
Rec.fecharPed = async function(e = REC.e){
  const motivo = await pergunta(`Fechar a receção do pedido Nº ${e.numero}? O que falta deixa de se esperar. Motivo:`,
    { valor: "O fornecedor já não envia o resto", sim: "Fechar pedido" });
  if (motivo === null) return;
  if (!motivo.trim()) return toast("Indique o motivo.", true);
  await fecharRececao(e, motivo.trim());
  som("ok"); toast(`Pedido Nº ${e.numero}: receção fechada`);
  if (REC && REC.e.cid === e.cid){ REC = null; $("#rc-num").value = ""; }
  if (vista === "rececao") Rec.render(); else renderPedidosVista();
};
Rec.reabrir = async function(){
  await fecharRececao(REC.e, null, true);
  toast(`Pedido Nº ${REC.e.numero}: receção reaberta`); Rec.renderPedido();
};

/* quantidades escritas à mão; Enter num campo passa ao seguinte; Enter no nº do pedido abre-o */
$("#v-rececao").addEventListener("input", ev => {
  if (ev.target.id === "rc-num"){ REC_ESCOLHA = null; return Rec.renderLista(); }
  const i = ev.target.dataset.recqt; if (i === undefined) return;
  REC.linhas[+i].agora = ev.target.value; REC.ult = REC.linhas[+i].c; Rec.resumo();
});
$("#v-rececao").addEventListener("keydown", ev => {
  if (ev.key !== "Enter" || ev.defaultPrevented) return;          // (a pistola já foi tratada)
  if (ev.target.id === "rc-num"){ ev.preventDefault(); return Rec.procurar(); }
  if (ev.target.dataset.recqt === undefined) return;
  ev.preventDefault(); const n = $(`[data-recqt="${+ev.target.dataset.recqt + 1}"]`); n ? (n.focus(), n.select()) : ev.target.blur();
});

/* Célula "Receção" (lista da Receção e Gestão → Pedidos) */
function celRececao(e){
  const st = estadoRececao(e); if (!st) return "";
  const n = e.linhas.filter(l => recebidoDe(e, l.codigo) >= +l.quantidade - 1e-9).length;
  return `<span class="est ${ESTADO_REC[st]}">${st}${st === "parcial" ? ` · ${n} de ${e.linhas.length}` : ""}</span>` +
    (st === "fechada" && e.recMotivo ? `<div class="muted">${esc(e.recMotivo)}</div>` : "");
}
