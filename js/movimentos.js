"use strict";
/* =====================================================================
   Ecrã MOVIMENTOS: procurar, anular e corrigir entradas e saídas.

   Regras (as mesmas que a base de dados impõe no Supabase):
   - Quem registou pode ANULAR nos 30 min seguintes (o movimento é apagado;
     fica registado em movimentos_historico).
   - Depois disso só um GESTOR corrige (quantidade, data, artigo, tipo,
     guia/obra) ou anula. É sempre preciso um motivo. Um movimento anulado
     fica na lista, riscado, e deixa de contar para o stock.
   - Os movimentos do tablet ainda por enviar anulam-se sempre (ainda não
     estão na base de dados).
   ===================================================================== */
const MV = { f: "hoje", lista: [], sel: null };
const MIN_ANULAR = 30;                                    // minutos para o operador anular

/* pode anular sem ser gestor: ainda não enviado, ou registado neste tablet há menos de 30 min */
const podeAnular = m => !!m && !m.anulado && (!m.enviadoEm || Date.now() - m.ts < (MIN_ANULAR - 1) * 60 * 1000);
const minutosRestantes = m => Math.max(0, Math.ceil((MIN_ANULAR * 60 * 1000 - (Date.now() - m.ts)) / 60000));
const isoDia = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function intervaloMovs(){
  if (MV.f === "int") return { de: $("#mv-de").value || hoje(), ate: $("#mv-ate").value || hoje() };
  const d = new Date(); d.setDate(d.getDate() - ({ hoje: 0, 7: 6, 30: 29 }[MV.f] || 0));
  return { de: isoDia(d), ate: hoje() };
}

async function renderMovs(){
  $$("[data-f]").forEach(x => x.classList.toggle("on", x.dataset.f === MV.f));
  $("#mv-int").hidden = MV.f !== "int";
  $("#mv-ajuda").innerHTML = D.gestor
    ? "Toque em <b>Corrigir</b> para mudar quantidade, data, artigo ou obra, ou para anular. Fica tudo registado com o motivo."
    : `Pode anular os seus registos nos ${MIN_ANULAR} minutos seguintes. Depois disso, peça a um gestor para corrigir.`;
  let lista, aviso = null;
  if (MV.f === "fila") lista = porEnviar();
  else {
    $("#mv-info").textContent = "A carregar…";
    const r = await procurarMovimentos({ ...intervaloMovs(), q: $("#mv-busca").value, tipo: $("#mv-tipo").value });
    lista = r.lista; aviso = r.aviso;
  }
  // filtros que se aplicam também aos movimentos locais
  const q = chave($("#mv-busca").value), tipo = $("#mv-tipo").value;
  if (q) lista = lista.filter(m => chave(`${m.c} ${m.ref} ${m.obs || ""} ${artigoPorCodigo(m.c)?.d || ""}`).includes(q));
  if (tipo) lista = lista.filter(m => m.modo === tipo);
  if ($("#mv-corr").checked) lista = lista.filter(m => m.anulado || m.alteradoEm);
  lista = lista.slice().sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.ts || 0) - (a.ts || 0));
  MV.lista = lista;
  const ent = lista.filter(m => m.modo === "ENTRADA" && !m.anulado).length, sai = lista.filter(m => m.modo === "SAIDA" && !m.anulado).length;
  $("#mv-info").textContent = aviso || `${lista.length} movimentos · ${ent} entradas · ${sai} saídas`;
  $("#t-movs").innerHTML = !lista.length ? `<div class="vazio-tab">Sem movimentos.</div>` : `<table class="t-movs">
    <tr><th></th><th>Data</th><th>Código</th><th>Descrição</th><th class="n">Qtd</th><th>Guia / Obra</th><th>Tipo</th><th>Origem</th><th></th></tr>
    ${lista.slice(0, 1000).map((m, i) => linhaMov(m, i)).join("")}</table>
    ${lista.length > 1000 ? `<p class="muted nota">A mostrar 1000 de ${lista.length}. Reduza o intervalo ou use a procura.</p>` : ""}`;
}
function linhaMov(m, i){
  const a = artigoPorCodigo(m.c);
  const origem = m.local ? (D.modo === "supabase" ? "este tablet" : "") : m.origem === "excel" ? "carga inicial" : (m.disp || "outro tablet");
  const estado = m.anulado ? `<span class="est est-NEGATIVO" title="${esc(m.anuladoMotivo)}">anulado</span>`
    : m.alteradoEm ? `<span class="est est-enc" title="${esc(m.alteradoMotivo)}">corrigido</span>` : "";
  const acoes = [
    m.local && podeAnular(m) && !D.gestor ? `<button class="btn" data-anular="${m.id}" title="Ainda ${minutosRestantes(m)} min">Anular</button>` : "",
    m.local && !m.enviadoEm && D.gestor && !m.anulado ? `<button class="btn" data-anular="${m.id}">Anular</button>` : "",
    D.gestor && (m.sid || D.modo !== "supabase") ? `<button class="btn" data-mvcorr="${i}"><svg class="ic"><use href="#i-lapis"/></svg>Corrigir</button>` : ""
  ].join("");
  return `<tr class="${m.erro ? "erro" : ""} ${m.anulado ? "anulado" : ""}">
    <td><span class="t ${m.modo}">${m.modo === "ENTRADA" ? "ENT" : "SAÍ"}</span></td>
    <td>${dataPT(m.data)}</td><td class="cod">${esc(m.c)}</td>
    <td>${esc(m.d || a?.d || "")}${m.anulado ? `<div class="motivo">Anulado: ${esc(m.anuladoMotivo)}</div>` : m.alteradoEm ? `<div class="motivo">Corrigido: ${esc(m.alteradoMotivo)}</div>` : ""}</td>
    <td class="n">${fmt(m.qt)}</td><td>${esc(m.ref)}</td><td>${esc(m.tipo)}</td>
    <td><small class="muted">${esc(origem)}</small> ${m.local ? iconeSinc(m) : ""}${m.erro ? ` <small>${esc(m.erro)}</small>` : ""} ${estado}</td>
    <td class="acoes">${acoes}</td></tr>`;
}

/* ---------------------------------------------------------------------
   Janela "Corrigir movimento" (só gestores)
   --------------------------------------------------------------------- */
async function abrirCorrecao(m){
  if (!D.gestor) return toast("Só um gestor pode corrigir movimentos.", true);
  MV.sel = m;
  $("#mm-tit").textContent = m.anulado ? "Movimento anulado" : "Corrigir movimento";
  $("#mm-info").textContent = `Registado ${m.ts ? new Date(m.ts).toLocaleString("pt-PT") : dataPT(m.data)}${m.origem === "excel" ? " · carga inicial do Excel" : m.disp ? " · " + m.disp : ""}`;
  $("#mm-modo").value = m.modo; preencherSubtipos(m.tipo);
  $("#mm-c").value = m.c; $("#mm-data").value = m.data; $("#mm-qt").value = qtTxt(m.qt); $("#mm-ref").value = m.ref || ""; $("#mm-obs").value = m.obs || "";
  $("#mm-motivo").value = ""; $("#mm-erro").textContent = "";
  $("#l-codigos").innerHTML = DB.artigos.map(a => `<option value="${esc(a.c)}">${esc(a.d)}</option>`).join("");
  $("#mm-anular").textContent = m.anulado ? "Repor movimento" : "Anular movimento";
  $("#mm-guardar").hidden = !!m.anulado;
  mostrarDescMov();
  $("#m-mov").classList.add("on");
  $("#mm-hist").innerHTML = `<p class="muted">A carregar histórico…</p>`;
  try {
    const h = await historicoMovimento(m);
    const dif = x => !x.antes || !x.depois ? "" : [["qt", "qtd"], ["c", "artigo"], ["data", "data"], ["modo", "tipo"], ["tipo", "subtipo"], ["ref", "guia/obra"]]
      .filter(([k]) => String(x.antes[k]) !== String(x.depois[k])).map(([k, t]) => `${t} ${esc(x.antes[k])} → ${esc(x.depois[k])}`).join(" · ");
    $("#mm-hist").innerHTML = !h.length ? "" : `<h3>Histórico de alterações</h3>` + h.map(x =>
      `<div class="hist-l"><b>${{ CORRIGIR: "Corrigido", ANULAR: "Anulado", REPOR: "Reposto", APAGAR: "Apagado" }[x.acao] || x.acao}</b> ${new Date(x.em).toLocaleString("pt-PT")}
       <div>${esc(x.motivo || "")}</div><small class="muted">${dif(x)}</small></div>`).join("");
  } catch (e){ $("#mm-hist").innerHTML = `<p class="muted">Histórico indisponível (${esc(e.message)}).</p>`; }
}
/* Na correção também há ENTRADA de ACERTO (sobras das contagens de inventário); no Picar não */
const TIPOS_CORR = { ENTRADA: ["NORMAL", "DEVOLUÇÃO", "ACERTO"], SAIDA: ["NORMAL", "ACERTO"] };
function preencherSubtipos(atual){
  const l = TIPOS_CORR[$("#mm-modo").value];
  $("#mm-tipo").innerHTML = l.map(t => `<option ${t === atual ? "selected" : ""}>${t}</option>`).join("");
  $("#mm-ref-l").textContent = $("#mm-modo").value === "ENTRADA" ? "Guia de transporte" : "Obra";
}
function mostrarDescMov(){ const a = artigoPorCodigo($("#mm-c").value.trim()); $("#mm-desc").textContent = a ? a.d : "Código inexistente"; $("#mm-desc").classList.toggle("erro-txt", !a); }
async function guardarCorrecao(anular){
  const m = MV.sel, motivo = $("#mm-motivo").value.trim();
  $("#mm-erro").textContent = "";
  try {
    if (!motivo){ $("#mm-motivo").focus(); throw new Error("Indique o motivo."); }
    if (anular) await anularMovimentoGestor(m, motivo, !!m.anulado);
    else {
      const qt = num($("#mm-qt").value); if (!(qt > 0)) throw new Error("Quantidade inválida.");
      const c = $("#mm-c").value.trim(), a = artigoPorCodigo(c); if (!a) throw new Error("Código inexistente: " + c);
      await corrigirMovimento(m, { modo: $("#mm-modo").value, tipo: $("#mm-tipo").value, c: a.c, d: a.d, data: $("#mm-data").value || m.data, qt,
        ref: $("#mm-ref").value.trim(), obs: $("#mm-obs").value.trim() }, motivo);
    }
    $("#m-mov").classList.remove("on"); som("ok");
    toast(anular ? (m.anulado ? "✓ Movimento reposto" : "✓ Movimento anulado") : "✓ Movimento corrigido");
    renderMovs(); if (vista === "picar") render();
  } catch (err){ som("erro"); $("#mm-erro").textContent = err.message || String(err); }
}
