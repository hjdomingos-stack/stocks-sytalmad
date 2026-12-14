"use strict";
/* =====================================================================
   RECEÇÃO CONTRA A ENCOMENDA (só gestores) · janela m-rec
   Abre-se em Gestão → Pedidos → "Receber", num pedido já enviado.
   - Cada artigo do pedido: encomendado, já recebido (receções anteriores),
     em falta e "chegou agora".
   - A pistola soma ao "chegou agora" do artigo picado (uma caixa do
     fornecedor soma as unidades da caixa). Também se escreve a quantidade
     ou se toca em "Tudo" (= o que falta).
   - A coluna "Fica" e o resumo mostram as diferenças antes de registar
     (falta, completo, a mais).
   - "Registar entrada": cria as entradas ligadas ao pedido, todas de uma vez
     (registarRececao em dados.js). Se ficar a faltar, pergunta se o resto
     ainda vem; se não vem, fecha a receção do pedido com motivo.
   No Supabase a regra "só gestores" está no trigger movimentos_encomenda_valida
   e na função fechar_rececao (schema.sql).
   ===================================================================== */
let REC = null;   // { e (pedido), ult (código picado por último), linhas: [{ c, d, u, enc, rec, agora (texto) }] }
const Rec = {};
const ESTADO_REC = { "por receber": "est-enc", parcial: "est-ENCOMENDAR", recebido: "", fechada: "est-A-ESGOTAR" };
const recAberta = e => ["por receber", "parcial"].includes(estadoRececao(e));

Rec.abrir = async function(e){
  if (!D.gestor) return toast("Só um gestor faz a receção das encomendas.", true);
  await lerRecebido(D.modo === "supabase" ? [e.numero] : undefined);
  REC = { e, ult: null, linhas: e.linhas.map(l => ({ c: l.codigo, d: l.descricao, u: l.unidade || "", enc: +l.quantidade, rec: recebidoDe(e, l.codigo), agora: "" })) };
  $("#mr-tit").textContent = `Receção do pedido Nº ${e.numero} · ${e.forn}`;
  $("#mr-guia").value = ""; $("#mr-data").value = hoje(); $("#mr-erro").textContent = "";
  Rec.render();
  $("#m-rec").classList.add("on");
};
const qtAgora = l => { const q = num(l.agora); return l.agora.trim() === "" ? 0 : q; };
/* Como fica o artigo depois desta receção */
function ficaRec(l){
  const q = qtAgora(l), tot = l.rec + (q > 0 ? q : 0), d = Math.round((tot - l.enc) * 1000) / 1000;
  if (!(q >= 0)) return `<span class="est est-NEGATIVO">quantidade inválida</span>`;
  if (d === 0) return `<span class="est">completo</span>`;
  if (d > 0) return `<span class="est est-enc">+${fmt(d)} a mais</span>`;
  return tot > 0 || q > 0 ? `<span class="est est-ENCOMENDAR">faltam ${fmt(-d)}</span>` : `<span class="muted">não chegou</span>`;
}
Rec.render = function(){
  const e = REC.e, fechada = !!e.recFechada;
  $("#mr-info").innerHTML = `Enviado ${dataPT((e.enviado || e.data || "").slice(0, 10))}${e.envPor ? ` por ${esc(e.envPor)}` : ""}` +
    `${e.prazo ? ` · prazo de entrega ${dataPT(e.prazo)}` : ""} · ${e.linhas.length} ${e.linhas.length === 1 ? "artigo" : "artigos"}.` +
    (fechada ? ` <b>Receção fechada</b> por ${esc(e.recPor || "—")} em ${dataPT(e.recFechada.slice(0, 10))}: ${esc(e.recMotivo)}.` : "");
  $("#mr-tab").innerHTML = `<tr><th>Código</th><th>Descrição</th><th class="n">Encomendado</th><th class="n">Já recebido</th><th class="n">Falta</th>
      <th class="n">Chegou agora</th><th></th><th>Fica</th></tr>` +
    REC.linhas.map((l, i) => { const falta = Math.max(0, Math.round((l.enc - l.rec) * 1000) / 1000); return `<tr class="${l.c === REC.ult ? "ativo" : ""} ${falta ? "" : "ja-completo"}">
      <td class="cod">${esc(l.c)}</td><td>${esc(l.d)}${l.u ? ` <span class="muted">· ${esc(l.u)}</span>` : ""}</td>
      <td class="n">${fmt(l.enc)}</td><td class="n">${l.rec ? fmt(l.rec) : ""}</td><td class="n ${falta ? "falta" : ""}">${falta ? fmt(falta) : ""}</td>
      <td class="n"><input class="me-qt" data-recqt="${i}" inputmode="decimal" value="${esc(l.agora)}" placeholder="0" ${fechada ? "disabled" : ""} aria-label="Chegou agora de ${esc(l.c)}"></td>
      <td>${falta && !fechada ? `<button class="btn" data-rectudo="${i}">Tudo</button>` : ""}</td>
      <td id="mr-fica-${i}">${ficaRec(l)}</td></tr>`; }).join("");
  Rec.resumo();
};
/* Resumo e botões (sem redesenhar a tabela, para não tirar o cursor do campo) */
Rec.resumo = function(){
  const e = REC.e, fechada = !!e.recFechada;
  REC.linhas.forEach((l, i) => { const c = $("#mr-fica-" + i); if (c) c.innerHTML = ficaRec(l); });
  const agora = REC.linhas.filter(l => qtAgora(l) > 0), un = agora.reduce((t, l) => t + qtAgora(l), 0);
  const depois = REC.linhas.map(l => ({ l, d: l.rec + Math.max(0, qtAgora(l) || 0) - l.enc }));
  const faltam = depois.filter(x => x.d < -1e-9), amais = depois.filter(x => x.d > 1e-9), completos = depois.length - faltam.length - amais.length;
  $("#mr-resumo").innerHTML = !agora.length ? `<p class="muted">Ainda não indicou nada a registar.</p>` :
    `<div><b>${agora.length}</b> ${agora.length === 1 ? "artigo" : "artigos"} a registar <span class="muted">(${fmt(un)} unidades)</span></div>
     <div><b>${completos}</b> ${completos === 1 ? "fica completo" : "ficam completos"}</div>
     <div class="${faltam.length ? "aviso" : ""}"><b>${faltam.length}</b> com falta${faltam.length ? `: <span class="muted">${esc(faltam.slice(0, 4).map(x => `${x.l.c} (−${fmt(-x.d)})`).join(", "))}${faltam.length > 4 ? "…" : ""}</span>` : ""}</div>
     <div class="${amais.length ? "aviso" : ""}"><b>${amais.length}</b> a mais${amais.length ? `: <span class="muted">${esc(amais.map(x => `${x.l.c} (+${fmt(x.d)})`).join(", "))}</span>` : ""}</div>`;
  $("#mr-registar").textContent = agora.length ? `Registar entrada (${agora.length} ${agora.length === 1 ? "artigo" : "artigos"})` : "Registar entrada";
  $("#mr-registar").disabled = fechada || !agora.length;
  $("#mr-tudo").hidden = $("#mr-fechar-ped").hidden = fechada || estadoRececao(e) === "recebido";
  $("#mr-reabrir").hidden = !fechada;
};
/* Leitura da pistola com a janela aberta */
Rec.lido = function(a, cf){
  const i = REC.linhas.findIndex(l => l.c === a.c);
  if (i < 0){ som("erro"); return toast(`${a.c} não está no pedido Nº ${REC.e.numero}.`, true); }
  if (REC.e.recFechada){ som("erro"); return toast("A receção deste pedido está fechada. Reabra-a para registar.", true); }
  const l = REC.linhas[i];
  l.agora = qtTxt((qtAgora(l) || 0) + (cf ? cf.un : 1)); REC.ult = l.c; som("bip"); Rec.render();
  $(`[data-recqt="${i}"]`)?.closest("tr").scrollIntoView({ block: "nearest" });
};
Rec.tudo = function(i){
  const ls = i === undefined ? REC.linhas : [REC.linhas[i]];
  ls.forEach(l => { const falta = Math.round((l.enc - l.rec) * 1000) / 1000; if (falta > 0) l.agora = qtTxt(falta); });
  Rec.render();
};
Rec.registar = async function(){
  $("#mr-erro").textContent = "";
  const e = REC.e, guia = $("#mr-guia").value.trim(), data = $("#mr-data").value || hoje();
  const mau = REC.linhas.find(l => !(qtAgora(l) >= 0)); if (mau){ $("#mr-erro").textContent = "Quantidade inválida em " + mau.c; return; }
  const ls = REC.linhas.filter(l => qtAgora(l) > 0);
  if (!ls.length){ $("#mr-erro").textContent = "Indique o que chegou: pique as caixas ou escreva as quantidades."; return; }
  const amais = ls.filter(l => l.rec + qtAgora(l) > l.enc + 1e-9);
  if (!await pergunta(`Registar a entrada de ${ls.length} ${ls.length === 1 ? "artigo" : "artigos"} (${fmt(ls.reduce((t, l) => t + qtAgora(l), 0))} unidades) do pedido Nº ${e.numero}` +
      `${guia ? `, guia ${guia}` : " (sem guia de transporte)"}?` +
      (amais.length ? ` Atenção: chegou mais do que o encomendado em ${amais.map(l => l.c).join(", ")}.` : ""), { sim: "Registar entrada" })) return;
  $("#mr-registar").disabled = true;
  try {
    await registarRececao(e, ls.map(l => ({ c: l.c, d: l.d, qt: qtAgora(l) })), guia, data);
  } catch (err){ som("erro"); $("#mr-erro").textContent = err.message || String(err); $("#mr-registar").disabled = false; return; }
  som("ok"); toast(`✓ Entrada registada: ${ls.length} ${ls.length === 1 ? "artigo" : "artigos"} do pedido Nº ${e.numero}`);
  const ped = (DB.encomendas || []).find(x => x.cid === e.cid) || e;      // o carregarServidor() refez a lista
  const faltam = ped.linhas.filter(l => recebidoDe(ped, l.codigo) < +l.quantidade - 1e-9);
  $("#m-rec").classList.remove("on");
  if (faltam.length && !await pergunta(`Ficam a faltar ${faltam.length} ${faltam.length === 1 ? "artigo" : "artigos"} do pedido Nº ${ped.numero} ` +
      `(${faltam.slice(0, 4).map(l => `${l.codigo}: ${fmt(+l.quantidade - recebidoDe(ped, l.codigo))}`).join(", ")}${faltam.length > 4 ? "…" : ""}). O fornecedor ainda os vai enviar?`,
      { sim: "Sim, fica em aberto", nao: "Não, fechar o pedido" })) await Rec.fecharPed(ped);
  contarEncomendar(); renderPedidosVista();
};
/* Fechar a receção (o resto já não vem) */
Rec.fecharPed = async function(e = REC.e){
  const motivo = await pergunta(`Fechar a receção do pedido Nº ${e.numero}? O que falta deixa de se esperar. Motivo:`,
    { valor: "O fornecedor já não envia o resto", sim: "Fechar pedido" });
  if (motivo === null) return;
  if (!motivo.trim()) return toast("Indique o motivo.", true);
  await fecharRececao(e, motivo.trim());
  $("#m-rec").classList.remove("on"); som("ok"); toast(`Pedido Nº ${e.numero}: receção fechada`);
  renderPedidosVista();
};
Rec.reabrir = async function(){
  await fecharRececao(REC.e, null, true);
  toast(`Pedido Nº ${REC.e.numero}: receção reaberta`); Rec.render(); renderPedidosVista();
};
$("#m-rec").addEventListener("input", ev => {
  const i = ev.target.dataset.recqt; if (i === undefined) return;
  REC.linhas[+i].agora = ev.target.value; REC.ult = REC.linhas[+i].c; Rec.resumo();
});
$("#m-rec").addEventListener("keydown", ev => {      // Enter num campo passa ao seguinte
  if (ev.key !== "Enter" || ev.defaultPrevented || ev.target.dataset.recqt === undefined) return;   // (a pistola já foi tratada)
  ev.preventDefault(); const n = $(`[data-recqt="${+ev.target.dataset.recqt + 1}"]`); n ? (n.focus(), n.select()) : ev.target.blur();
});

/* Célula "Receção" da lista Gestão → Pedidos */
function celRececao(e){
  const st = estadoRececao(e); if (!st) return "";
  const n = e.linhas.filter(l => recebidoDe(e, l.codigo) >= +l.quantidade - 1e-9).length;
  return `<span class="est ${ESTADO_REC[st]}">${st}${st === "parcial" ? ` · ${n} de ${e.linhas.length}` : ""}</span>` +
    (st === "fechada" ? `<div class="muted">${esc(e.recMotivo)}</div>` : "");
}
