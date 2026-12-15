"use strict";
/* =====================================================================
   ENCOMENDAS (todos os perfis) e GESTÃO (só gestores)
   - Encomendas: artigos com stock abaixo do mínimo, por fornecedor; procurar
     qualquer artigo; marcar "encomendado"; pedido de encomenda numerado em
     PDF (js/pedido-pdf.js) enviado por email (Outlook). O pedido fica "por
     confirmar" até alguém o marcar como enviado (ou o anular).
   - Gestão → Artigos: criar / editar / desativar artigos (formulário m-artigo).
   - Gestão → Fornecedores: email, NIF, morada, telefone (pré-preenchem o email e o PDF).
   - Gestão → Pedidos: pedidos enviados e por confirmar (nº, fornecedor, artigos); voltar a gerar o PDF;
     estado da receção de cada pedido («Ver receção» abre-o no separador Receção, js/rececao.js).
   - Gestão → Análises: indicadores como a folha PAINEL do Excel.
   Os valores em € (a.v) só chegam aos gestores: no Supabase a tabela
   artigos_custos só é legível por gestores, por isso para operadores vem 0.
   ===================================================================== */
const G = { aba: "artigos", enc: "por", fil: "todos", ord: "c", desc: false, pedf: "todos" };   // pedf: Pedidos → todos | receber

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
  const q = $("#g-enc-busca").value.trim(), naLista = new Set(l.map(x => x.a));     // pesquisa (código ou descrição)
  const passa = q ? new Set(filtrar(q, l.map(x => x.a))) : null;
  $$("[data-genc]").forEach(b => b.classList.toggle("on", b.dataset.genc === G.enc));
  $("#g-enc-resumo").innerHTML = `<div><b>${por.length}</b> por encomendar</div><div><b>${ja.length}</b> já encomendados, à espera</div>` +
    (ges ? `<div><b>${euro(por.reduce((t, x) => t + x.valor, 0))}</b> valor estimado do que falta encomendar</div>` : "");
  const ver = (G.enc === "por" ? por : G.enc === "ja" ? ja : l).filter(x => !passa || passa.has(x.a));
  const grupos = new Map();
  for (const x of ver){ const f = x.a.f || "(sem fornecedor)"; if (!grupos.has(f)) grupos.set(f, []); grupos.get(f).push(x); }
  const ord = [...grupos].sort((A, B) => B[1].length - A[1].length || A[0].localeCompare(B[0], "pt"));
  $("#g-enc-lista").innerHTML = pedidosPorConfirmar() + (!ver.length ? `<div class="vazio-tab">${q ? "Nenhum artigo desta lista corresponde à pesquisa." : G.enc === "ja" ? "Nada marcado como encomendado." : "Nenhum artigo abaixo do stock mínimo."}</div>` :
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
      </table></div></div>`; }).join("")) + (q ? outrosArtigosEnc(q, naLista) : "");
  const semMin = DB.artigos.filter(a => !(a.m > 0)).length;
  $("#g-enc-nota").innerHTML = `Um artigo entra nesta lista quando o stock fica abaixo do mínimo e sai sozinho quando a entrada o repõe; nessa altura o "encomendado" também se desliga.
    ${semMin ? `${semMin} artigos não têm stock mínimo e nunca aparecem aqui${D.gestor ? ' (defina-o em Gestão → Artigos → "Sem mínimo")' : ""}.` : ""}`;
  contarEncomendar();
}
/* Pedidos com número cujo envio ainda ninguém confirmou (aparecem no topo das Encomendas, para todos) */
function pedidosPorConfirmar(){
  const l = (DB.encomendas || []).map((e, i) => ({ e, i })).filter(({ e }) => !pedEnviado(e));
  if (!l.length) return "";
  return `<div class="forn por-confirmar"><div class="forn-cab"><h2>Pedidos por confirmar</h2>
      <span class="muted">têm número mas ninguém confirmou que foram enviados; só contam depois de marcados como enviados (por quem os fez ou por um gestor)</span></div>
    <div class="scroll"><table><tr><th>Nº pedido</th><th>Data</th><th>Feito por</th><th>Fornecedor</th><th>Artigos</th><th></th></tr>
    ${l.map(({ e, i }) => `<tr><td class="cod">${esc(e.numero)}</td><td>${dataPT((e.data || "").slice(0, 10))}</td><td><b>${esc(e.por || "—")}</b></td><td>${esc(e.forn)}</td>
      <td>${e.linhas.length} · <span class="muted">${esc(e.linhas.slice(0, 3).map(x => `${x.codigo} (${fmt(x.quantidade)})`).join(", "))}${e.linhas.length > 3 ? "…" : ""}</span></td>
      <td class="ped-acoes">${botoesPedido(e, i)}</td></tr>`).join("")}
    </table></div></div>`;
}
/* Botões de um pedido: Ver e PDF; se está por confirmar, também "Enviado" e "Anular" (só para quem o fez
   ou um gestor; aos outros diz-se com quem falar) */
const botoesPedido = (e, i) => `<button class="btn" data-gpedver="${i}"><svg class="ic"><use href="#i-lupa"/></svg>Ver</button>
  <button class="btn" data-gped="${i}"><svg class="ic"><use href="#i-down"/></svg>PDF</button>` + (pedEnviado(e) ? "" : podeMexerPedido(e) ?
  `<button class="btn" data-pedanul="${esc(e.cid)}">Anular</button><button class="btn pri" data-pedok="${esc(e.cid)}">Enviado</button>` :
  `<span class="ped-quem">Fale com <b>${esc(e.por || "quem o fez")}</b> para o marcar como enviado ou anular</span>`);
/* Pesquisa no separador Encomendas: artigos que não estão abaixo do mínimo também se podem encomendar */
function outrosArtigosEnc(q, naLista){
  const r = filtrar(q).filter(a => !naLista.has(a)).slice(0, 30);
  if (!r.length) return "";
  return `<div class="forn"><div class="forn-cab"><h2>Outros artigos</h2><span class="muted">não estão abaixo do mínimo, mas pode encomendá-los</span></div>
    <div class="scroll"><table><tr><th>Código</th><th>Descrição</th><th>Fornecedor</th><th class="n">Stock</th><th class="n">Mínimo</th><th></th></tr>
    ${r.map(a => `<tr><td class="cod">${esc(a.c)}</td><td>${esc(a.d)}</td><td>${esc(a.f || "")}</td><td class="n">${fmt(stockEstimado(a))}</td>
      <td class="n">${a.m ? fmt(a.m) : ""}</td><td><button class="btn enc" data-encart="${esc(a.c)}"><svg class="ic"><use href="#i-email"/></svg>Encomendar</button></td></tr>`).join("")}
    </table></div></div>`;
}

/* ---------------------------------------------------------------------
   Encomendar por email: um pedido por fornecedor com todos os artigos e quantidades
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
  ENC = { forn, linhas, editado: false, pedido: null };
  const fd = (DB.fornecedores || {})[forn] || {};
  $("#me-tit").textContent = "Encomenda a " + forn;
  $("#me-email").value = fd.email || ""; $("#me-cc").value = fd.cc || LS.get("sy_enc_cc", "");
  // dados do PDF: fornecedor (guardados), prazo, referência, observações e morada de entrega (só o gestor muda)
  $("#me-nif").value = fd.nif || ""; $("#me-tel").value = fd.telefone || ""; $("#me-morada").value = fd.morada || ""; $("#me-local").value = fd.localidade || "";
  $("#me-prazo").value = ""; $("#me-ref").value = "Stock"; $("#me-obs").value = "";
  $("#me-destino").value = DB.defEnc?.destino || ""; $("#me-destino").readOnly = !D.gestor;
  $("#me-destino-l").textContent = "Morada de entrega («Entregar em» no PDF)" + (D.gestor ? " · fica guardada para todos" : " · só o gestor altera");
  $("#me-dados").open = !fd.morada || !DB.defEnc?.destino;
  $("#me-assin").value = LS.get("sy_enc_assin", "Com os melhores cumprimentos,\nSYTALMAD");
  $("#me-busca").value = ""; $("#me-res").innerHTML = ""; $("#me-erro").textContent = "";
  renderEncTab(); atualizarEmail(true); renderEstadoPedido();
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
  const n = ENC.pedido?.numero || SEM_NUMERO;
  $("#me-assunto").value = `Pedido de encomenda Nº ${n} · SYTALMAD`;
  $("#me-corpo").value = ["Bom dia,", "", `Enviamos em anexo o nosso pedido de encomenda Nº ${n} (${ls.length} ${ls.length === 1 ? "artigo" : "artigos"}).`,
    "Agradecemos a confirmação da encomenda e do prazo de entrega.", "", $("#me-assin").value].join("\n");
  ENC.editado = false;
}
const SEM_NUMERO = "(dado ao enviar)";
/* Põe o número do pedido no assunto e no texto (mesmo que tenham sido editados à mão);
   tirar = true faz o contrário (o pedido foi anulado) */
function poeNumero(numero, tirar){
  if (!ENC.editado) return atualizarEmail(true);
  for (const id of ["#me-assunto", "#me-corpo"]) $(id).value = tirar ? $(id).value.split(numero).join(SEM_NUMERO) : $(id).value.split(SEM_NUMERO).join(numero);
}
/* Barra no topo da janela quando já há um pedido com número por confirmar */
function renderEstadoPedido(){
  const p = ENC?.pedido, el = $("#me-ped");
  el.hidden = !(p && p.estado === "pendente");
  if (!el.hidden) el.innerHTML = `<span><b>Pedido Nº ${esc(p.numero)}</b> por confirmar: só fica registado depois de marcado como enviado.</span><span class="esp"></span>
    <button class="btn" id="me-anular">Não enviei · anular</button><button class="btn pri" id="me-enviado">Já enviei · marcar como enviado</button>`;
}
/* Marcar como enviado / anular (da janela, da lista "Por confirmar" ou de Gestão → Pedidos) */
async function marcarPedidoEnviado(e){
  // em caso de erro, a lista volta a desenhar-se com o pedido como está agora no servidor
  const r = await confirmarPedido(e).catch(err => { renderPedidosVista(); throw err; });
  if (r === "ja"){ toast(`O pedido Nº ${e.numero} já estava marcado como enviado${e.envPor ? ` (por ${e.envPor})` : ""}.`); renderPedidosVista(); return; }
  const arts = e.linhas.map(l => artigoPorCodigo(l.codigo)).filter(Boolean);
  if (arts.length) await marcarEncomendado(arts, true).catch(err => { console.warn(err); toast(err.message, true); });
  som("ok"); toast(`✓ Pedido Nº ${e.numero} a ${e.forn} registado como enviado`);
  renderPedidosVista();
}
async function anularPedidoPerg(e){
  if (!await pergunta(`Anular o pedido Nº ${e.numero} a ${e.forn}? Faça-o só se não o enviou ao fornecedor: o pedido é apagado e não fica registado.`,
      { sim: "Anular pedido", nao: "Voltar" })) return false;
  await anularPedido(e).catch(err => { renderPedidosVista(); throw err; });
  toast(`Pedido Nº ${e.numero} anulado`); renderPedidosVista();
  return true;
}
function renderPedidosVista(){
  if (vista === "encomendas") renderEncomendas();
  else if (vista === "gestao" && G.aba === "pedidos") renderGPedidos();
}
async function enviadoNaJanela(){
  const p = ENC.pedido; await marcarPedidoEnviado(p);
  $("#m-enc").classList.remove("on");
}
async function anularNaJanela(){
  const p = ENC.pedido;
  if (!await anularPedidoPerg(p)) return;
  ENC.pedido = null; ENC.pedidoAss = null; poeNumero(p.numero, true); renderEstadoPedido();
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
/* como: "outlook" (email com o PDF), "pdf" (só descarregar o PDF) ou "copiar" (texto do email)
   O pedido (com número) é criado na primeira vez; se nada mudar, voltar a carregar usa o mesmo número. */
async function enviarEncomenda(como){
  $("#me-erro").textContent = "";
  const botoes = ["#me-outlook", "#me-pdf"].map(s => $(s));
  try {
    const { ls, email, cc } = validarEnc();
    LS.set("sy_enc_assin", $("#me-assin").value); LS.set("sy_enc_cc", cc);
    await guardarFornecedor(ENC.forn, { email, cc, nif: $("#me-nif").value, morada: $("#me-morada").value, localidade: $("#me-local").value, telefone: $("#me-tel").value })
      .catch(e => { console.warn(e); toast(e.message, true); });
    const destino = $("#me-destino").value.trim();
    if (D.gestor && destino !== (DB.defEnc?.destino || "")) await guardarDefEnc({ ...(DB.defEnc || {}), destino }).catch(e => { console.warn(e); toast(e.message, true); });
    if (como === "copiar"){
      return await copiarTexto(`Para: ${email}${cc ? "\r\nCc: " + cc : ""}\r\nAssunto: ${$("#me-assunto").value}\r\n\r\n${$("#me-corpo").value.replace(/\n/g, "\r\n")}`);
    }
    if (como === "outlook" && !email) throw new Error("Indique o email do fornecedor.");
    botoes.forEach(b => { b.disabled = true; });
    const ped = await obterPedido(ls, email);
    poeNumero(ped.numero);
    const pdf = await gerarPdf(ped), nome = `Pedido_${ped.numero}.pdf`;
    let enviado;
    if (como === "pdf"){ baixarBlob(nome, pdf); enviado = true; }
    else enviado = await abrirEmail({ numero: ped.numero, email, cc, assunto: $("#me-assunto").value, corpo: $("#me-corpo").value, pdf, nome });
    renderEstadoPedido();
    if (!enviado){ toast(`O pedido Nº ${ped.numero} não foi enviado. Pode voltar a carregar em Enviar.`); return; }
    // o pedido só fica registado quando alguém confirma que o email saiu
    if (await pergunta(`Pedido Nº ${ped.numero}: ${como === "pdf" ? "envie o PDF ao fornecedor" : "envie o email no Outlook"} e depois confirme aqui. ` +
        `Só fica registado (e os ${ls.length} ${ls.length === 1 ? "artigo fica" : "artigos ficam"} como encomendados) depois de marcado como enviado.`,
        { sim: "Já enviei · marcar como enviado", nao: "Ainda não" })) await enviadoNaJanela();
    else toast(`Pedido Nº ${ped.numero} por confirmar. Quando o enviar, carregue em "Já enviei" (aqui ou em Encomendas → Por confirmar).`);
  } catch (err){ som("erro"); $("#me-erro").textContent = err.message || String(err); }
  finally { botoes.forEach(b => { b.disabled = false; }); }
}
/* Pré-visualizar o PDF tal como vai sair, sem criar o pedido (o número só é dado ao enviar/descarregar) */
async function preVisualizarEncomenda(){
  $("#me-erro").textContent = "";
  try {
    const { ls, email } = validarEnc();
    const extra = { prazo: $("#me-prazo").value, ref: $("#me-ref").value.trim(), obs: $("#me-obs").value.trim(), dpdf: dadosPdf() };
    const mesmo = ENC.pedido && ENC.pedidoAss === JSON.stringify([ls.map(l => [l.a.c, l.qt]), extra, email]);
    // se já há um pedido por confirmar nesta janela, a pré-visualização mostra o número dele (vai mantê-lo)
    const ped = mesmo ? ENC.pedido : { numero: ENC.pedido?.estado === "pendente" ? ENC.pedido.numero : "(a atribuir)", data: new Date().toISOString(), ...extra,
      linhas: ls.map(l => ({ codigo: l.a.c, descricao: l.a.d, unidade: l.a.u || "", quantidade: l.qt })) };
    await verPdf(await gerarPdf(ped), ped.numero !== "(a atribuir)" ? `Pedido Nº ${ped.numero}` : "Pré-visualização do pedido (o número é dado ao enviar)");
  } catch (err){ som("erro"); $("#me-erro").textContent = err.message || String(err); }
}
/* Cria o pedido (número, por confirmar) ou reaproveita o desta janela: se nada mudou usa-o tal como
   está; se mudou alguma coisa e ainda não foi enviado, muda-o mantendo o mesmo número. */
async function obterPedido(ls, email){
  const extra = { prazo: $("#me-prazo").value, ref: $("#me-ref").value.trim(), obs: $("#me-obs").value.trim(), dpdf: dadosPdf() };
  const ass = JSON.stringify([ls.map(l => [l.a.c, l.qt]), extra, email]);
  const p = ENC.pedido;
  if (p && p.estado === "pendente"){
    if (ENC.pedidoAss !== ass) await alterarPedido(p, email, ls, extra);
  } else ENC.pedido = await criarPedido(ENC.forn, email, ls, extra);
  ENC.pedidoAss = ass;
  return ENC.pedido;
}
/* Dados do fornecedor e morada de entrega tal como vão no PDF (guardam-se com o pedido) */
const dadosPdf = () => ({ destino: $("#me-destino").value.trim(),
  forn: { nif: $("#me-nif").value.trim(), morada: $("#me-morada").value.trim(), localidade: $("#me-local").value.trim(), telefone: $("#me-tel").value.trim() } });
function gerarPdf(ped){
  return pdfPedido({ numero: ped.numero, data: ped.data, prazo: ped.prazo, ref: ped.ref, obs: ped.obs, destino: $("#me-destino").value, linhas: ped.linhas,
    forn: { nome: ENC.forn === SEM_FORN ? "" : ENC.forn, morada: $("#me-morada").value.trim(), localidade: $("#me-local").value.trim(),
      telefone: $("#me-tel").value.trim(), email: $("#me-email").value.trim(), nif: $("#me-nif").value.trim() } });
}
/* ---------------------------------------------------------------------
   Abrir o email com o PDF anexado. Uma página web não pode escolher a app
   nem anexar ficheiros a um "mailto:", por isso:
   - tablet/telemóvel (Android, iPad): "Partilhar" do sistema com o PDF e o
     texto → escolhe-se o Outlook (o sistema mostra a lista de apps; se
     for sempre o Outlook, fica nos primeiros lugares). O email do fornecedor
     fica copiado, para colar em "Para".
   - computador (Windows): descarrega um ficheiro .eml (email por enviar,
     com destinatário, assunto, texto e o PDF anexado). Ao abri-lo, abre no
     programa de email do computador (o Outlook, se for o predefinido;
     senão o Windows pergunta com que app abrir), pronto a enviar.
   - sem nenhuma destas hipóteses: descarrega o PDF e abre um email simples.
   Devolve false se a pessoa cancelou.
   --------------------------------------------------------------------- */
const ehMovel = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
async function abrirEmail(m){
  const ficheiro = new File([m.pdf], m.nome, { type: "application/pdf" });
  if (ehMovel() && navigator.canShare?.({ files: [ficheiro] })){
    try { await navigator.clipboard.writeText(m.email); } catch {}
    toast(`Escolha o Outlook. O email do fornecedor (${m.email}) está copiado: cole-o em "Para".`);
    const partilhar = () => navigator.share({ files: [ficheiro], title: m.assunto, text: m.corpo });
    try { await partilhar(); }
    catch (e){
      if (e.name === "AbortError") return false;
      if (e.name !== "NotAllowedError") throw e;
      // o sistema só deixa partilhar logo a seguir a um toque: pede-se outro toque
      if (!await pergunta(`Pedido Nº ${m.numero} pronto. Toque em "Abrir email" e escolha o Outlook.`, { sim: "Abrir email" })) return false;
      try { await partilhar(); } catch (e2){ if (e2.name === "AbortError") return false; throw e2; }
    }
    return true;
  }
  if (!ehMovel()){
    baixarBlob(`Pedido_${m.numero}.eml`, new Blob([await emailEml(m)], { type: "message/rfc822" }));
    toast(`Abra o ficheiro Pedido_${m.numero}.eml que foi descarregado: abre no Outlook pronto a enviar, com o PDF anexado.`);
    return true;
  }
  const E = encodeURIComponent;
  baixarBlob(m.nome, m.pdf);
  location.href = `mailto:${m.email.split(/[;,]\s*/).map(E).join(",")}?${m.cc ? "cc=" + E(m.cc) + "&" : ""}subject=${E(m.assunto)}&body=${E(m.corpo)}`;
  toast("O PDF foi descarregado: anexe-o ao email.");
  return true;
}
/* Email por enviar (.eml, MIME). "X-Unsent: 1" faz o Outlook abri-lo como mensagem nova, editável. */
async function emailEml(m){
  const b64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
  const utf8 = t => b64(new TextEncoder().encode(t));
  const em76 = t => t.replace(/.{1,76}/g, "$&\r\n");
  const pdf64 = b64(new Uint8Array(await m.pdf.arrayBuffer()));
  const fr = "sytalmad-" + Date.now().toString(36);
  return [`To: ${m.email}`, ...(m.cc ? [`Cc: ${m.cc}`] : []), `Subject: =?UTF-8?B?${utf8(m.assunto)}?=`, "X-Unsent: 1", "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${fr}"`, "", `--${fr}`, 'Content-Type: text/plain; charset="utf-8"', "Content-Transfer-Encoding: base64", "",
    em76(utf8(m.corpo.replace(/\r?\n/g, "\r\n"))), `--${fr}`, `Content-Type: application/pdf; name="${m.nome}"`,
    `Content-Disposition: attachment; filename="${m.nome}"`, "Content-Transfer-Encoding: base64", "", em76(pdf64), `--${fr}--`, ""].join("\r\n");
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
  if (G.aba === "artigos") renderGArtigos();
  else if (G.aba === "fornecedores") renderGFornecedores();
  else if (G.aba === "pedidos"){
    renderGPedidos();
    // o que já chegou de cada pedido (receção) vem do servidor: lê-se ao abrir o separador
    lerRecebido().then(() => { $("#g-ped-aviso").hidden = true; if (vista === "gestao" && G.aba === "pedidos") renderGPedidos(); })
      .catch(e => { console.warn(e); $("#g-ped-aviso").hidden = false; $("#g-ped-aviso").textContent = e.message; });
  }
  else renderAnalises();
}

/* ---------------------------------------------------------------------
   Gestão · Fornecedores
   A lista junta os nomes que aparecem no campo Fornecedor dos artigos com os
   que já têm ficha (tabela fornecedores). A ficha pré-preenche a encomenda.
   --------------------------------------------------------------------- */
function listaFornecedores(){
  const n = new Map();
  for (const a of DB.artigos) if (a.f) n.set(a.f, (n.get(a.f) || 0) + 1);
  for (const nome of Object.keys(DB.fornecedores || {})) if (!n.has(nome)) n.set(nome, 0);
  return [...n].map(([nome, artigos]) => ({ nome, artigos, ...((DB.fornecedores || {})[nome] || {}) }))
    .sort((x, y) => x.nome.localeCompare(y.nome, "pt"));
}
function renderGFornecedores(){
  const q = chave($("#g-forn-busca").value.trim()), todos = listaFornecedores();
  const l = q ? todos.filter(f => chave([f.nome, f.email, f.nif, f.localidade].join(" ")).includes(q)) : todos;
  const semDados = todos.filter(f => !f.email || !f.morada).length;
  $("#g-forn-info").textContent = `${todos.length} fornecedores${semDados ? ` · ${semDados} com dados por preencher` : ""}`;
  $("#g-forn-tab").innerHTML = !l.length ? `<div class="vazio-tab">Nenhum fornecedor.</div>` :
    `<table class="t-art"><tr><th>Fornecedor</th><th>Email</th><th>NIF</th><th>Telefone</th><th>Morada</th><th class="n">Artigos</th><th></th></tr>
    ${l.map(f => `<tr data-gforn="${esc(f.nome)}"><td><b>${esc(f.nome)}</b></td><td>${esc(f.email || "")}</td><td>${esc(f.nif || "")}</td><td>${esc(f.telefone || "")}</td>
      <td class="muted">${esc([f.morada, f.localidade].filter(Boolean).join(", "))}</td><td class="n">${f.artigos}</td>
      <td>${!f.email || !f.morada ? `<span class="est est-ENCOMENDAR">por preencher</span>` : ""}</td></tr>`).join("")}</table>`;
}
let fornEdit = null;      // nome do fornecedor aberto (null = novo)
function abrirFornecedor(nome){
  fornEdit = nome; const f = nome ? listaFornecedores().find(x => x.nome === nome) || { nome } : {};
  $("#mf-tit").textContent = nome ? "Fornecedor " + nome : "Novo fornecedor";
  $("#mf-nome").value = nome || ""; $("#mf-nome").readOnly = !!nome;
  $("#mf-aviso").textContent = nome ? "O nome não se muda aqui: é o que está nos artigos (mude-o em Gestão → Artigos)." : "";
  const v = (id, x) => { $(id).value = x || ""; };
  v("#mf-email", f.email); v("#mf-cc", f.cc); v("#mf-nif", f.nif); v("#mf-tel", f.telefone); v("#mf-morada", f.morada); v("#mf-local", f.localidade);
  $("#mf-info").textContent = nome ? `${f.artigos || 0} artigos com este fornecedor.` : "";
  $("#mf-erro").textContent = "";
  $("#m-forn").classList.add("on");
  setTimeout(() => (nome ? $("#mf-email") : $("#mf-nome")).focus(), 50);
}
async function guardarFormForn(){
  $("#mf-erro").textContent = "";
  try {
    const nome = $("#mf-nome").value.trim();
    if (!nome) throw new Error("Indique o nome do fornecedor.");
    if (!fornEdit && listaFornecedores().some(f => chave(f.nome) === chave(nome))) throw new Error("Já existe um fornecedor com este nome.");
    const ok = e => !e || e.split(/[;,]\s*/).every(x => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    const dados = { email: $("#mf-email").value, cc: $("#mf-cc").value, nif: $("#mf-nif").value, telefone: $("#mf-tel").value,
      morada: $("#mf-morada").value, localidade: $("#mf-local").value };
    if (!ok(dados.email.trim()) || !ok(dados.cc.trim())) throw new Error("Email inválido.");
    precisaLigacao();
    $("#mf-guardar").disabled = true;
    await guardarFornecedor(nome, dados);
    $("#m-forn").classList.remove("on"); som("ok"); toast("✓ Fornecedor guardado: " + nome);
    renderGFornecedores();
  } catch (err){ som("erro"); $("#mf-erro").textContent = err.message || String(err); }
  finally { $("#mf-guardar").disabled = false; }
}

/* ---------------------------------------------------------------------
   Gestão · Pedidos de encomenda (os últimos 300; o número vem da base de dados)
   --------------------------------------------------------------------- */
function renderGPedidos(){
  const q = chave($("#g-ped-busca").value.trim()), todos = DB.encomendas || [];
  $$("[data-gpedf]").forEach(b => b.classList.toggle("on", b.dataset.gpedf === G.pedf));
  const l = todos.map((e, i) => ({ e, i })).filter(({ e }) => (!q || chave([e.numero, e.forn, ...e.linhas.map(x => x.codigo + " " + x.descricao)].join(" ")).includes(q))
    && (G.pedf !== "receber" || recAberta(e)));
  const nPend = todos.filter(e => !pedEnviado(e)).length, nRec = todos.filter(recAberta).length;
  $("#g-ped-info").textContent = `${todos.length - nPend} pedidos enviados · ${nRec} por receber${nPend ? ` · ${nPend} por confirmar` : ""}`;
  $("#g-ped-tab").innerHTML = !l.length ? `<div class="vazio-tab">${q ? "Nenhum pedido corresponde à pesquisa." : G.pedf === "receber" ? "Nenhum pedido à espera de mercadoria." : "Ainda não há pedidos."}</div>` :
    `<table class="t-art"><tr><th>Nº pedido</th><th>Estado</th><th>Fornecedor</th><th>Artigos</th><th>Prazo</th><th>Receção</th><th></th></tr>
    ${l.map(({ e, i }) => `<tr><td class="cod">${esc(e.numero || "—")}</td>
      <td>${pedEnviado(e) ? `Enviado ${dataPT((e.enviado || e.data || "").slice(0, 10))}${e.envPor ? ` <span class="muted">por ${esc(e.envPor)}</span>` : ""}`
        : `<span class="est est-ENCOMENDAR">por confirmar</span> <span class="muted">${dataPT((e.data || "").slice(0, 10))}</span>`}
        ${e.por ? `<div class="muted">feito por ${esc(e.por)}</div>` : ""}</td>
      <td>${esc(e.forn)}${e.email ? `<div class="muted">${esc(e.email)}</div>` : ""}</td>
      <td>${e.linhas.length} · <span class="muted">${esc(e.linhas.slice(0, 3).map(x => `${x.codigo} (${fmt(x.quantidade)})`).join(", "))}${e.linhas.length > 3 ? "…" : ""}</span></td>
      <td>${dataPT(e.prazo)}</td>
      <td class="ped-rec">${celRececao(e)}${estadoRececao(e) ? `<button class="btn" data-gprec="${i}">Ver receção</button>` : ""}</td>
      <td class="ped-acoes">${e.numero ? botoesPedido(e, i) : ""}</td></tr>`).join("")}</table>`;
}
/* Volta a gerar o PDF de um pedido já criado. Usa os dados do fornecedor e a morada de entrega
   guardados com o pedido (como saíram no PDF); nos pedidos antigos, sem essa cópia, usa os atuais.
   ver = true: mostra-o na app em vez de o descarregar. */
async function pdfDoPedido(e, ver){
  const f = (DB.fornecedores || {})[e.forn] || {}, c = e.dpdf || {};
  const blob = await pdfPedido({ numero: e.numero, data: e.data, prazo: e.prazo, ref: e.ref, obs: e.obs, destino: c.destino ?? (DB.defEnc?.destino || ""), linhas: e.linhas,
    forn: { ...(c.forn || f), nome: e.forn === SEM_FORN ? "" : e.forn, email: e.email || f.email } });
  if (ver) return verPdf(blob, `Pedido Nº ${e.numero}${pedEnviado(e) ? "" : " (por confirmar)"}`);
  baixarBlob(`Pedido_${e.numero}.pdf`, blob);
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
