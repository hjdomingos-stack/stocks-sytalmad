"use strict";
/* =====================================================================
   INTERFACE: ecrã Picar, pistola, etiquetas, exportar, definições,
   navegação entre separadores e arranque da app.

   Onde está cada coisa (ficheiros carregados por esta ordem no index.html):
     js/util.js        utilitários: $, LS (localStorage), chave(), números, sons, CSV, Code 128
     js/config.js      URL e chave do Supabase (vazios = modo demonstração)
     js/demo-dados.js  (opcional, fora do Git) dados reais para a demonstração
     js/demo.js        dados fictícios e layout de exemplo
     js/dados.js       camada de dados: Supabase, cópia local, fila offline, gravações
     js/mapa.js        mapa 2D do armazém
     js/movimentos.js  ecrã Movimentos: procurar, anular, corrigir (gestor)
     js/gestao.js      Encomendas (todos) e Gestão (artigos, análises; só gestores)
     js/rececao.js     separador Receção (só leitura): o que já chegou de cada pedido de encomenda (todos)
     js/inventario.js  Inventário: contagens (todos) e aprovação dos acertos (gestores)
     js/app.js         este ficheiro

   Estado principal deste ficheiro:
     CTX   contexto da picagem (modo ESCOLHER/ENTRADA/SAIDA, guia, obra, subtipo, ped = pedido das entradas)
     OPC   opções do tablet (Definições); OPC.codforn liga/desliga os códigos do fornecedor
     pend  artigo picado à espera de confirmação { art, qt, novo, cf }
           (cf = código do fornecedor com que foi picado, se foi o caso)
     ASSOC código desconhecido à espera de ser ligado a um artigo (janela m-assoc)
     vista separador visível ("picar", "mapa", "movs", ...)
   ===================================================================== */
/* Modo Escolher (picar e só depois escolher Entrada ou Saída): desligado por agora. No Picar está-se
   sempre em modo Entrada ou em modo Saída (escolhe-se em cima). Para o voltar a ter: pôr true. */
const MODO_ESCOLHER = false;
let CTX = Object.assign({ modo: "ENTRADA", refE: "", refS: "", tipoE: "NORMAL", tipoS: "NORMAL", ped: null }, LS.get("sy_ctx", {}));
if (!MODO_ESCOLHER && CTX.modo === "ESCOLHER") CTX.modo = "ENTRADA";   // tablets que estavam no modo Escolher
let OPC = Object.assign({ auto: true, som: true, codforn: true, rajada: 50 }, LS.get("sy_opc", {}));
let pend = null;            // artigo a ser picado: { art, qt, novo, cf } (novo = a próxima tecla substitui a quantidade)
let ASSOC = null;           // { txt } código lido que não existe: o operador escolhe o artigo
let vista = "picar", copiarLista = [];
const TIPOS = { ENTRADA: ["NORMAL", "DEVOLUÇÃO"], SAIDA: ["NORMAL", "ACERTO"] };
/* Entrada de DEVOLUÇÃO (ex.: restos de uma obra): em vez do campo Pedido aparece o campo Obra
   (opcional, CTX.obraD). O nº da obra fica nas observações do movimento («Devolução da obra …»),
   que se procuram em Movimentos e saem no CSV. Uma devolução nunca fica ligada a um pedido. */
const emDevolucao = () => CTX.modo === "ENTRADA" && CTX.tipoE === "DEVOLUÇÃO";
const obsObraDev = o => `Devolução da obra ${o}`;
const guardarCtx = () => LS.set("sy_ctx", CTX);
Som.ativo = OPC.som;

/* ---------------------------------------------------------------------
   Pistola Zebra em modo teclado (USB HID ou Bluetooth HID) com sufixo ENTER.
   A pistola "escreve" o código muito depressa e carrega em Enter. Por isso:
   - fora de campos de texto, tudo o que se escreve até ao Enter é uma leitura;
   - dentro de um campo só conta como leitura uma RAJADA: caracteres a menos
     de OPC.rajada ms uns dos outros (uma pessoa a escrever é mais lenta).
     Nesse caso o texto lido sai do campo e é tratado como leitura.
   - campos com o atributo data-leitura recebem o código lido (ex.: código de
     um artigo novo) em vez de o tratar como leitura.
   O teste em Definições → "Testar a pistola" usa ULT_LEITURA.
   --------------------------------------------------------------------- */
let buf = [], ultT = 0, ULT_LEITURA = null;
const emCampo = el => el && el.matches && el.matches("input:not([type=checkbox]):not([type=file]),textarea,select");
document.addEventListener("keydown", e => {
  if (!$("#login").hidden) return;
  const t = performance.now(), alvo = e.target, campo = emCampo(alvo);
  if (e.key === "Enter"){
    const txt = buf.map(b => b.ch).join("");
    const gaps = buf.slice(1).map((b, i) => b.t - buf[i].t);
    const rajada = buf.length >= 3 && gaps.every(g => g < OPC.rajada);
    ULT_LEITURA = { txt, n: buf.length, max: gaps.length ? Math.max(...gaps) : 0, media: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0, rajada, campo };
    clearTimeout(_tSemEnter);
    buf = []; mostrarBuf();
    if (campo){
      if (!rajada){ if (["c-guia", "c-obra", "c-ped"].includes(alvo.id)) alvo.blur(); return; }
      e.preventDefault();
      if (alvo.dataset.leitura !== undefined){ alvo.value = alvo.value.trim(); alvo.dispatchEvent(new Event("input", { bubbles: true })); return; }   // campo que recebe o código lido
      if (alvo.value.endsWith(txt)){ alvo.value = alvo.value.slice(0, -txt.length); alvo.dispatchEvent(new Event("input", { bubbles: true })); }
      alvo.blur();
    } else e.preventDefault();
    if ($(".modal.on") && !campo && !["#m-enc", "#m-assoc"].some(s => $(s).classList.contains("on"))) return;
    if (txt.trim()) lido(txt); else if (pend && !campo && vista === "picar" && CTX.modo !== "ESCOLHER") confirmar();
    return;
  }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey){
    if (campo && t - ultT > OPC.rajada + 30) buf = [];
    buf.push({ ch: e.key, t }); ultT = t;
    if (vista === "config"){ clearTimeout(_tSemEnter); _tSemEnter = setTimeout(semEnter, 600); }   // teste: a pistola não mandou Enter?
    if (!campo){ e.preventDefault(); mostrarBuf(); }
  } else if (!campo && e.key === "Backspace"){ e.preventDefault(); buf.pop(); mostrarBuf(); }
  else if (!campo && e.key === "Escape"){ buf = []; mostrarBuf(); fecharModais(); }
}, true);
document.addEventListener("focusout", e => { if (emCampo(e.target)) buf = []; });
let _tSemEnter;
function mostrarBuf(){ const el = $("#buf"); if (el) el.textContent = buf.map(b => b.ch).join(""); }

function lido(txt){
  if (vista === "config") return resultadoTeste(txt);          // em Definições, qualquer leitura é o teste da pistola
  const k = chave(txt);
  if ($("#m-assoc").classList.contains("on")) return lidoAssoc(k);
  if (k.startsWith("#")) return comando(k);
  const tb = !INDICE.has(k) && tuboPorCodigo(k);             // etiqueta de um tubo (ex.: A3.C7): mostra-o no mapa (ou atribui a esse tubo)
  if (tb){ if (vista !== "mapa") irPara("mapa"); return setTimeout(() => Mapa.lidoTubo(tb), vista === "mapa" ? 0 : 50); }
  const lista = INDICE.get(k);
  if (!lista){
    // Códigos do fornecedor (opção em Definições). Desligada: fica como antes, só as nossas etiquetas.
    const cf = OPC.codforn && CODIGOS.get(k), a = cf && DB.artigos.find(x => x.c === cf.c);
    if (a) return escolher(a, cf);                                     // código do fornecedor já conhecido
    if (vista === "gestao" && D.gestor){ som("bip"); return abrirArtigo(null, txt.trim()); }
    if (OPC.codforn && !$("#m-enc").classList.contains("on")) return abrirAssociar(txt.trim());   // código novo: a que artigo corresponde?
    som("erro"); toast("Código não encontrado: " + txt, true); return; }
  if (lista.length > 1) return abrirProcura(k);
  escolher(lista[0]);
}
/* cf (opcional) = código do fornecedor lido: cada leitura vale cf.un unidades */
function escolher(a, cf){
  if ($("#m-enc").classList.contains("on")) return adicionarEnc(a);    // a pistola acrescenta à encomenda aberta
  fecharModais();
  if (vista === "rececao") return Rec.lido(a);                         // receção (só leitura): mostra o pedido desse artigo
  if (vista === "mapa") return Mapa.lido(a);
  if (vista === "gestao" && G.aba === "pedidos"){ som("bip"); $("#g-ped-busca").value = a.c; return renderGPedidos(); }   // em que pedidos está?
  if (vista === "inventario") return Inv.lido(a, cf);                  // a contar: a leitura soma ao artigo
  if (vista === "gestao"){ som("bip"); return abrirArtigo(a); }
  if (vista === "encomendas"){ som("bip"); $("#g-enc-busca").value = a.c; return renderEncomendas(); }   // pistola na pesquisa das encomendas
  if (vista !== "picar") irPara("picar");
  selecionar(a, cf);
}
function comando(k){
  if (vista === "rececao" && k === "#CANCELAR"){ if (REC){ som("bip"); Rec.voltar(); } return; }   // na receção: voltar à lista
  if (k === "#ENTRADA" || k === "#SAIDA"){
    if (pend && CTX.modo === "ESCOLHER") return confirmar(false, k.slice(1));   // no modo ESCOLHER o código de comando escolhe a direção
    mudarModo(k.slice(1)); som("bip"); }
  else if (k === "#ESCOLHER"){
    if (!MODO_ESCOLHER){ som("erro"); toast("O modo Escolher está desligado: pique ENTRADA ou SAÍDA.", true); return; }
    mudarModo("ESCOLHER"); som("bip"); }
  else if (k === "#CONFIRMAR"){ if (pend) confirmar(); }
  else if (k === "#CANCELAR"){ pend = null; render(); som("bip"); }
  else { som("erro"); toast("Comando desconhecido: " + k, true); }
}

/* ---------------------------------------------------------------------
   Picagem
   --------------------------------------------------------------------- */
function selecionar(a, cf){
  const un = cf ? cf.un : 1;            // caixa do fornecedor: soma as unidades da caixa
  if (pend && pend.art === a){ pend.qt = qtTxt(num(pend.qt || 0) + un); pend.novo = true; if (cf) pend.cf = cf; }
  else {
    if (pend && CTX.modo === "ESCOLHER"){ som("erro"); toast(`Primeiro escolha ENTRADA ou SAÍDA para ${pend.art.c}`, true); return; }
    // modo fixo: picar outro artigo regista o anterior; se não der (ex.: stock insuficiente), fica o anterior no ecrã
    if (pend && OPC.auto && num(pend.qt) > 0 && !confirmar(true)) return;
    pend = { art: a, qt: qtTxt(un), novo: true, cf };
  }
  som("bip"); render();
}
/* ---------- pedido das entradas (campo «Pedido» do Picar) ----------
   Chega mercadoria com guia: o operador escreve no campo o nº do pedido que vem
   na guia (basta o fim: 4 → A202612004). Enquanto estiver escolhido, cada entrada
   de um artigo do pedido fica ligada a ele (movimentos.encomenda) e conta na Receção;
   um artigo que não está no pedido entra como entrada normal, com nota.
   CTX.ped = { cid, dia }: sai sozinho quando o pedido fica completo ou fechado,
   no dia seguinte, ou com «Terminar». A guia de transporte é da entrega: limpa-se
   ao terminar, quando o pedido fica completo e ao escolher outro pedido.
   Encomenda feita fora da app (antes da app, por exemplo): o nº não existe aqui. A app
   pergunta se é para o usar como referência: CTX.pedExt = { num, dia } e as entradas
   ficam normais, com a nota «Pedido <nº> (encomenda fora da app)» (procura-se em Movimentos). Sem nº na guia: deixa-se vazio (entrada
   normal); se o artigo picado está num pedido à espera, o cartão sugere-o. */
let PED_ESCOLHA = null;   // o que se escreveu dá vários pedidos: { q, cids } para tocar no certo
// «Não é de nenhum pedido» vale só para o artigo que está no ecrã (pend.semPed): da próxima vez que
// for picado, os pedidos à espera voltam a aparecer (pode chegar outra caixa que seja de um deles).
function pedidoAtivo(){
  const p = CTX.ped; if (!p) return null;
  const e = (DB.encomendas || []).find(x => x.cid === p.cid);
  if (e && p.dia === hoje() && recAberta(e)) return e;
  CTX.ped = null; guardarCtx(); return null;
}
/* nº de uma encomenda feita fora da app, escolhido hoje como referência (ou null) */
function pedidoExterno(){
  const p = CTX.pedExt; if (!p) return null;
  if (p.dia === hoje()) return p.num;
  CTX.pedExt = null; guardarCtx(); return null;
}
const obsPedidoExterno = n => `Pedido ${n} (encomenda fora da app)`;
function usarPedido(e){
  PED_ESCOLHA = null; CTX.pedExt = null;
  if (CTX.ped?.cid !== e.cid) CTX.refE = "";          // outro pedido = outra guia
  CTX.ped = { cid: e.cid, dia: hoje() }; if (CTX.tipoE === "DEVOLUÇÃO") CTX.tipoE = "NORMAL"; guardarCtx();
  if (CTX.modo === "SAIDA") mudarModo("ENTRADA");
  som("bip"); render();
}
function largarPedido(){ CTX.ped = null; CTX.pedExt = null; CTX.refE = ""; PED_ESCOLHA = null; guardarCtx(); $("#c-ped").value = ""; render(); }
/* O que se escreveu no campo Pedido (Enter ou ao sair do campo) */
async function escreveuPedido(q){
  q = q.trim(); PED_ESCOLHA = null;
  const atual = pedidoAtivo();
  if ((atual && q === atual.numero) || (q && q === pedidoExterno())) return render();
  if (!q){ CTX.ped = null; CTX.pedExt = null; guardarCtx(); return render(); }
  const l = pedidosRececao(q, "espera");
  if (l.length === 1) return usarPedido(l[0]);
  CTX.ped = null; CTX.pedExt = null; guardarCtx();
  if (l.length > 1){ PED_ESCOLHA = { q, cids: l.map(e => e.cid) }; return render(); }
  const outro = pedidosRececao(q, "todos");
  if (outro.length){
    som("erro");
    toast(outro.length === 1 ? `O pedido Nº ${outro[0].numero} já não está à espera de mercadoria (${estadoRececao(outro[0])}).`
      : `Nenhum pedido à espera com «${q}».`, true);
    render(); $("#c-ped").value = q; return;
  }
  // não existe na app: encomenda feita fora da app? usa-se o nº como referência
  if (await pergunta(`Não há nenhum pedido «${q}» na app. Se a encomenda foi feita fora da app (por exemplo, antes de começar a usá-la), ` +
      `pode dar entrada com este nº como referência: as entradas ficam normais, com a nota «${obsPedidoExterno(q)}».`,
      { sim: "Usar como referência", nao: "Corrigir o nº" })){
    if (CTX.pedExt?.num !== q) CTX.refE = "";
    CTX.pedExt = { num: q, dia: hoje() }; guardarCtx();
    if (CTX.modo === "SAIDA") mudarModo("ENTRADA");
    som("bip"); return render();
  }
  render(); $("#c-ped").value = q; $("#c-ped").focus();
}
/* Barra por baixo dos campos: pedido escolhido, ou a escolha entre vários */
function renderPedBarra(){
  const semPed = CTX.modo === "SAIDA" || emDevolucao();   // saídas e devoluções não têm pedido
  const el = $("#ped-barra"), e = !semPed && pedidoAtivo();
  const ext = !semPed && !e && pedidoExterno();
  if (document.activeElement !== $("#c-ped")) $("#c-ped").value = e ? e.numero : ext || (PED_ESCOLHA ? PED_ESCOLHA.q : "");
  $("#w-ped").classList.toggle("on", !!e); $("#w-ped").classList.toggle("ext", !!ext);
  if (!semPed && PED_ESCOLHA){
    const l = PED_ESCOLHA.cids.map(c => DB.encomendas.find(x => x.cid === c)).filter(Boolean);
    el.hidden = false; el.className = "ped-barra escolha";
    el.innerHTML = `<span>Há ${l.length} pedidos à espera com «${esc(PED_ESCOLHA.q)}». Qual é o da guia?</span>` +
      l.map(x => `<button class="btn" data-usarped="${esc(x.cid)}"><b>${esc(x.numero)}</b> · ${esc(x.forn)}</button>`).join("");
    return;
  }
  if (ext){
    el.hidden = false; el.className = "ped-barra escolha";
    el.innerHTML = `<span class="pb-t">A dar entrada com o pedido <b>${esc(ext)}</b> · encomenda feita fora da app</span>
      <span class="muted">entradas normais, com o nº na nota</span><span class="esp"></span><button class="btn" id="b-ped-fim">Terminar</button>`;
    return;
  }
  if (!e){ el.hidden = true; return; }
  const comp = e.linhas.filter(l => recebidoDe(e, l.codigo) >= +l.quantidade - 1e-9).length;
  el.hidden = false; el.className = "ped-barra";
  el.innerHTML = `<span class="pb-t">A dar entrada para o pedido <b>Nº ${esc(e.numero)}</b> · ${esc(e.forn)}</span>
    <span class="muted">${comp} de ${e.linhas.length} ${e.linhas.length === 1 ? "artigo completo" : "artigos completos"}</span>
    <span class="esp"></span><button class="btn" data-rcver="${esc(e.cid)}">Ver pedido</button><button class="btn" id="b-ped-fim">Terminar</button>`;
}
/* Linha no cartão do artigo picado: quanto falta do pedido escolhido, ou sugestão de pedido */
function linhaPedido(a){
  if (CTX.modo === "SAIDA" || emDevolucao()) return "";
  const e = pedidoAtivo();
  if (e){
    const l = e.linhas.find(x => x.codigo === a.c);
    if (!l) return `<div class="alerta">Não está no pedido Nº ${esc(e.numero)}: entra como entrada normal, sem ligação ao pedido.</div>`;
    const rec = recebidoDe(e, a.c), falta = Math.max(0, +l.quantidade - rec);
    return `<div class="alerta ok">Pedido Nº ${esc(e.numero)}: encomendado ${fmt(+l.quantidade)} · já chegou ${fmt(rec)} · ` +
      (falta ? `falta <b>${fmt(falta)}</b>` : `<b>já chegou tudo</b> (o que entrar agora fica a mais)`) + `</div>`;
  }
  const ext = pedidoExterno();
  if (ext) return `<div class="alerta">Entrada com o pedido ${esc(ext)} (encomenda fora da app): fica com o nº na nota.</div>`;
  // sem pedido escolhido: em que pedidos à espera está este artigo? (o mais antigo primeiro: costuma chegar antes)
  if (pend?.semPed) return "";
  // só os pedidos em que ainda falta chegar este artigo (as entradas sem pedido não contam para nenhum)
  const env = x => x.enviado || x.data || "";
  const faltaDe = x => { const l = x.linhas.find(y => y.codigo === a.c); return l ? Math.max(0, +l.quantidade - recebidoDe(x, a.c)) : 0; };
  const ls = pedidosEnviados().filter(x => recAberta(x) && faltaDe(x) > 1e-9).sort((x, y) => env(x).localeCompare(env(y)));
  if (!ls.length) return "";
  const bt = x => { const falta = faltaDe(x);
    return `<button class="btn ped-op" data-usarped="${esc(x.cid)}"><span><b>${esc(x.numero)}</b> · ${esc(x.forn)}</span><small>enviado ${dataPT(env(x).slice(0, 10))} · falta ${fmt(falta)}</small></button>`; };
  return `<div class="alerta sug">${ls.length === 1 ? "Este artigo está num pedido à espera de mercadoria. É deste pedido?"
    : `Este artigo está em ${ls.length} pedidos à espera de mercadoria. De qual é (nº na guia)?`}
    <div class="ped-ops">${ls.slice(0, 4).map(bt).join("")}<button class="btn ped-op nenhum" data-semped="${esc(a.c)}"><span>Não é de nenhum pedido</span><small>entrada normal</small></button></div></div>`;
}
/* Regista o artigo do ecrã. Devolve true se registou. */
function confirmar(silencioso, direcao){
  if (!pend) return false;
  const dir = direcao || CTX.modo; if (dir === "ESCOLHER") return false;
  const qt = num(pend.qt);
  if (!(qt > 0)){ som("erro"); toast("Quantidade inválida", true); return false; }
  // uma saída nunca pode ser maior do que o stock (a base de dados também recusa)
  if (dir === "SAIDA" && saidaExcede(pend.art.c, qt)){
    som("erro"); toast(`Stock insuficiente: ${pend.art.c} tem ${fmt(stockEstimado(pend.art))}. A saída não pode ser maior do que o stock.`, true); return false;
  }
  const ent = dir === "ENTRADA", livre = CTX.modo === "ESCOLHER";
  // entrada com um pedido escolhido: fica ligada ao pedido se o artigo está nele; senão entrada normal com nota
  const dev = ent && !livre && CTX.tipoE === "DEVOLUÇÃO", obra = dev ? (CTX.obraD || "").trim() : "";
  const e = ent && !dev ? pedidoAtivo() : null, noPed = e && e.linhas.some(l => l.codigo === pend.art.c), ext = ent && !dev && !e && pedidoExterno();
  const m = novoMovimento({ modo: dir, c: pend.art.c, d: pend.art.d, data: $("#c-data").value || hoje(), qt,
    ref: ent ? CTX.refE : CTX.refS, tipo: livre ? "NORMAL" : ent ? CTX.tipoE : CTX.tipoS,
    obs: e ? obsPedido(e.numero, !noPed) : ext ? obsPedidoExterno(ext) : obra ? obsObraDev(obra) : "",
    ...(noPed ? { enc: e.numero } : {}), ...(ext ? { pext: ext } : {}), ...(obra ? { obra } : {}) });
  if (e && D.modo !== "supabase") lerRecebido();     // demonstração: o recebido sai das entradas do tablet
  if (!silencioso){ som("ok"); toast(`✓ ${ent ? "+" : "−"}${fmt(qt)}  ${m.c}${e ? noPed ? ` · pedido ${e.numero}` : ` · fora do pedido ${e.numero}` : ext ? ` · pedido ${ext} (fora da app)` : obra ? ` · devolução da obra ${obra}` : ""}`); }
  pend = null;
  if (noPed && estadoRececao(e) === "recebido"){   // chegou tudo: o pedido sai do campo
    CTX.ped = null; CTX.refE = ""; guardarCtx(); toast(`✓ Pedido Nº ${e.numero} completo: chegou tudo.`);
  }
  render();
  return true;
}
function teclaPad(k){
  if (!pend) return;
  if (k === "del"){ pend.qt = pend.novo ? "" : pend.qt.slice(0, -1); pend.novo = false; }
  else if (k === ","){ if (pend.novo) pend.qt = "0"; if (!pend.qt.includes(",")) pend.qt += ","; pend.novo = false; }
  else { pend.qt = (pend.novo || pend.qt === "0") ? k : pend.qt + k; pend.novo = false; }
  if (pend.qt.length > 9) pend.qt = pend.qt.slice(0, 9);
  render();
}
function somar(n){ if (!pend) return; pend.qt = qtTxt((pend.novo && pend.qt === "1" ? 0 : num(pend.qt || 0)) + n); pend.novo = true; render(); }
/* Muda o modo (Entrada/Saída). O tipo volta sempre a NORMAL: DEVOLUÇÃO e ACERTO escolhem-se de propósito,
   cada vez (também ao abrir a app e ao voltar ao Picar de outro separador, ver irPara). */
function mudarModo(m){
  CTX.modo = m; CTX.tipoE = CTX.tipoS = "NORMAL"; document.body.dataset.modo = m; guardarCtx();
  $$(".modo button").forEach(b => b.classList.toggle("on", b.dataset.modo === m));
  render();
}
const ILUSTRACAO = `<svg class="ilustr" viewBox="0 0 300 220" aria-hidden="true">
  <rect x="38" y="40" width="190" height="122" rx="8" fill="#fff" stroke="#17191c" stroke-width="3"/>
  <rect x="52" y="54" width="110" height="10" rx="2" fill="#cfcdc6"/><rect x="52" y="70" width="70" height="8" rx="2" fill="#e4e2dc"/>
  <g fill="#17191c">${[0,6,9,14,18,20,26,31,34,38,43,47,50,55,60,63,68,72,77,80,86,90,95,99,104,108,112,118,121,126,130,135,140,144,148,152].map((x, i) => `<rect x="${54 + x}" y="88" width="${i % 3 ? 2 : 4}" height="44"/>`).join("")}</g>
  <rect x="176" y="52" width="40" height="22" rx="3" fill="#f5c400" stroke="#17191c" stroke-width="2.5"/>
  <rect class="laser" x="44" y="108" width="178" height="3" fill="#e0261b" opacity=".85"/>
  <path d="M236 150l30-62c4-8 14-10 20-4l8 8c5 5 4 13-2 17l-40 36 6 34c1 6-4 11-10 11h-8c-5 0-9-4-9-9z" fill="#2b2f35"/>
  <path d="M243 140l25-50" stroke="#f5c400" stroke-width="4" stroke-linecap="round"/>
</svg>`;
/* localização do artigo em texto: "G1 · nível 2", ou "A3.C7" se estiver num tubo (dados.js, eTubo) */
function textoLocal(a){ const e = a.loc && elemento(a.loc); return !e ? "" : eTubo(e, a.niv) ? e.codigo + "." + a.niv.toUpperCase() : e.codigo + (a.niv ? " · nível " + a.niv : ""); }

/* ---------------------------------------------------------------------
   Render · picar
   --------------------------------------------------------------------- */
function render(){
  const ent = CTX.modo === "ENTRADA", livre = CTX.modo === "ESCOLHER";
  const dev = emDevolucao();
  $("#w-guia").hidden = CTX.modo === "SAIDA"; $("#w-ped").hidden = CTX.modo === "SAIDA" || dev; $("#w-obra").hidden = ent && !dev; $("#c-tipo").hidden = livre;
  $("#w-obra span").textContent = dev ? "Obra · devolução" : "Obra · saídas";
  renderPedBarra();
  if (document.activeElement !== $("#c-guia")) $("#c-guia").value = CTX.refE;
  if (document.activeElement !== $("#c-obra")) $("#c-obra").value = dev ? CTX.obraD || "" : CTX.refS;
  $("#c-tipo").innerHTML = livre ? "" : TIPOS[CTX.modo].map(t => `<button data-tipo="${t}" class="${(ent ? CTX.tipoE : CTX.tipoS) === t ? "on" : ""}">${t}</button>`).join("");

  const c = $("#cartao");
  if (!pend){
    c.innerHTML = `<div class="vazio"><div>
        <h2>Pique o código de barras</h2>
        <p>${livre ? "Indique a quantidade e escolha <b>Entrada</b> ou <b>Saída</b>." : `Cada leitura fica registada como <b>${ent ? "entrada" : "saída"}</b>.`} ${fmt(DB.artigos.length)} artigos na base de dados.</p>
        <div class="buf" id="buf"></div></div>${ILUSTRACAO}</div>`;
  } else {
    const a = pend.art, s = stockEstimado(a), q = num(pend.qt) || 0, depois = ent ? s + q : s - q, loc = textoLocal(a), temMapa = a.loc && elemento(a.loc);
    let cb = ""; try { cb = svgCodigo(chave(a.c)); } catch {}
    c.innerHTML = `<button class="fechar" id="b-cancelar" title="Cancelar" aria-label="Cancelar">✕</button>
      <div class="etiqueta ${temMapa ? "" : "sem-mapa"}"><div class="etq-corpo">
        <div class="etq-topo"><div class="art-cod">${esc(a.c)}</div></div>
        <div class="art-desc">${esc(a.d)}</div>
        <div class="art-cb">${cb}</div>
        <div class="art-meta">${loc ? `<span class="tag"><svg class="ic"><use href="#i-pin"/></svg>${esc(loc)}</span>` : `<span class="tag sem">Sem localização</span>`}
          ${pend.cf ? `<span class="cf">Cód. fornecedor <b>${esc(pend.cf.cb)}</b> · cada leitura = <b>${fmt(pend.cf.un)}</b> <button class="lnk" id="b-cf-errado">Artigo errado?</button></span>` : ""}
          ${a.f ? `<span>Fornecedor <b>${esc(a.f)}</b></span>` : ""}${a.u ? `<span>Unidade <b>${esc(a.u)}</b></span>` : ""}${a.m ? `<span>Mínimo <b>${fmt(a.m)}</b></span>` : ""}</div>
        <div class="numeros">
          <div><div class="l">Stock atual</div><div class="n">${fmt(s)}</div></div>
          ${livre ? "" : `<div class="seta">→</div><div><div class="l">Fica</div><div class="n" style="color:${depois < 0 ? "var(--erro)" : "inherit"}">${fmt(depois)}</div></div>`}
          <div class="qtd"><div class="l">Quantidade${livre ? "" : ent ? " a entrar" : " a sair"}</div><div class="n">${livre ? "" : ent ? "+" : "−"}${esc(pend.qt || "0")}</div></div>
        </div>
        ${linhaPedido(a)}
        ${livre && q > 0 && saidaExcede(a.c, q) ? `<div class="alerta">Só há ${fmt(s)} em stock: pode dar entrada, mas não saída de ${fmt(q)}.</div>` : ""}
        ${!ent && !livre && saidaExcede(a.c, q) ? `<div class="alerta erro">Stock insuficiente: só há ${fmt(s)}. A saída não pode ser maior do que o stock. Corrija a quantidade (ou falta registar uma entrada).</div>` : ""}
        ${!ent && !livre && a.m && depois < a.m && depois >= 0 ? `<div class="alerta">Fica abaixo do mínimo (${fmt(a.m)}) e passa a ENCOMENDAR.</div>` : ""}
        <div class="buf" id="buf"></div>
      </div>${temMapa ? `<div class="etq-mapa"><div class="l">Onde está</div>${Mapa.mini(a.loc)}
        ${eTubo(temMapa, a.niv) ? `<div class="l">Tubo ${esc(loc)} · nível ${esc(temMapa.tubos.nivel)}</div>${Mapa.grelhaTubos(temMapa, { aceso: a.niv.toUpperCase() })}` : ""}</div>` : ""}</div>`;
  }
  const semQt = !pend || !(num(pend.qt) > 0);
  $("#b-ok").disabled = $("#b-ent").disabled = $("#b-sai").disabled = semQt;
  if (pend && saidaExcede(pend.art.c, num(pend.qt) || 0)){ $("#b-sai").disabled = true; if (CTX.modo === "SAIDA") $("#b-ok").disabled = true; }
  if (pend){ const s = stockEstimado(pend.art), q = num(pend.qt) || 0;
    $("#b-ent-s").textContent = `stock fica ${fmt(s + q)}`; $("#b-sai-s").textContent = `stock fica ${fmt(s - q)}`; }
  else { $("#b-ent-s").textContent = $("#b-sai-s").textContent = ""; }
  $("#b-ok").textContent = ent ? "Confirmar entrada" : "Confirmar saída";

  const ult = MOVS.slice(-6).reverse();
  $("#ultimos").innerHTML = ult.length ? `<h3>Últimos registos neste tablet</h3>` + ult.map((m, i) => `
    <div class="linha"><span class="t ${m.modo}">${m.modo === "ENTRADA" ? "ENT" : "SAÍ"}</span>
      <span class="c">${esc(m.c)}</span><span class="d">${esc(m.d)}${m.ref ? " · " + esc(m.ref) : ""}${m.enc || m.pext ? " · pedido " + esc(m.enc || m.pext) : ""}${m.obra ? " · obra " + esc(m.obra) : ""}</span>
      <span class="q">${m.modo === "ENTRADA" ? "+" : "−"}${fmt(m.qt)}</span>${iconeSinc(m) || "<span></span>"}
      ${i === 0 && podeAnular(m) ? `<button data-anular="${m.id}">Anular</button>` : "<span></span>"}</div>`).join("") : "";
  renderEstado();
}
function iconeSinc(m){
  if (D.modo !== "supabase" || !m.id) return "";
  return m.erro ? `<span class="sinc-i erro" title="${esc(m.erro)}">erro</span>` : m.enviadoEm ? `<span class="sinc-i">✓ enviado</span>` : `<span class="sinc-i">por enviar</span>`;
}
function renderEstado(){
  const el = $("#estado"), fila = porEnviar().length;
  let cls = "", txt;
  if (D.modo === "demo"){ cls = "demo"; txt = "Demonstração"; }
  else if (D.aEnviar){ cls = "sinc"; txt = "A sincronizar…"; }
  else if (!D.online){ cls = "off"; txt = fila ? `Sem ligação · ${fila} por enviar` : "Sem ligação"; }
  else if (fila){ cls = "fila"; txt = `${fila} por enviar`; }
  else txt = "Online";
  el.className = "estado " + cls; el.innerHTML = `<span class="p"></span>${txt}`;
  el.title = D.erroRede ? "Erro: " + D.erroRede : D.ultimaSinc ? "Última sincronização: " + new Date(D.ultimaSinc).toLocaleTimeString("pt-PT") : "";
  $("#badge").hidden = !fila; $("#badge").textContent = fila;
  // quem está ligado e o perfil (ao lado do estado); o nome vem de perfis.nome, senão o email
  const u = $("#utilizador"), papel = D.gestor ? "Gestor" : "Operador";
  const quem = D.modo === "supabase" ? (D.nome || D.sessao?.user?.email || "") : "";    // na demonstração só o perfil
  u.className = "utilizador " + (D.gestor ? "gestor" : "operador");
  u.innerHTML = `<svg class="ic"><use href="#i-user"/></svg>${quem ? `<b>${esc(quem)}</b>` : ""}<i>${papel}</i>`;
  u.title = `${D.sessao?.user?.email || quem} · ${papel} (toque para ir às Definições, onde pode terminar a sessão)`;
}
D.aoMudar = () => { renderEstado(); aplicarPapel(); contarEncomendar(); if (vista === "picar") render(); };

/* (o ecrã Movimentos está em js/movimentos.js) */

/* ---------------------------------------------------------------------
   Exportar (plano B)
   --------------------------------------------------------------------- */
function linhasStock(){
  const cab = ["CÓDIGO", "DESCRIÇÃO", "FORNECEDOR", "LOCALIZAÇÃO", "QT INICIAL (= stock atual)", "DATA STOCK INICIAL", "STOCK MÍNIMO", "VALOR UNIT. €", "INFO UNIDADE"];
  const linhas = DB.artigos.map(a => [a.c, a.d, a.f, textoLocal(a).replace(" · nível ", "-N"), qtTxt(stockEstimado(a)), dataPT(hoje()), a.m ? qtTxt(a.m) : "", a.v ? qtTxt(a.v) : "", a.u]);
  return [cab, ...linhas];
}
function exportarStock(){ baixarCSV(`stock_atual_${hoje()}.csv`, linhasStock()); }
async function movsExport(modo){
  const r = await movimentosDesde($("#x-desde").value || hoje(), $("#x-hist").checked);
  $("#x-aviso").hidden = !r.aviso; $("#x-aviso").textContent = r.aviso || "";
  return r.lista.filter(m => m.modo === modo).sort((a, b) => a.data.localeCompare(b.data) || (a.ts || 0) - (b.ts || 0));
}
async function exportarMovs(modo){
  const l = await movsExport(modo);
  if (!l.length) return toast("Não há " + (modo === "ENTRADA" ? "entradas" : "saídas") + " desde essa data", true);
  const ent = modo === "ENTRADA";
  const cab = ["CÓDIGO", "DESCRIÇÃO", "DATA", "QUANTIDADE", ent ? "G. TRANSPORTE" : "OBRA", ent ? "COD. ENTRADA" : "COD. SAÍDA", "OBSERVAÇÕES", "TIPO"];
  baixarCSV(`${ent ? "entradas" : "saidas"}_desde_${$("#x-desde").value}.csv`,
    [cab, ...l.map(m => [m.c, m.d || artigoPorCodigo(m.c)?.d || "", dataPT(m.data), qtTxt(m.qt), m.ref, m.doc || "", m.obs, m.tipo])]);
}
async function abrirCopiar(modo){
  copiarLista = await movsExport(modo);
  if (!copiarLista.length) return toast("Nada para copiar desde essa data", true);
  $("#cp-tit").textContent = `Copiar ${copiarLista.length} ${modo === "ENTRADA" ? "entradas" : "saídas"} para a folha ${modo}`;
  $("#m-copiar").classList.add("on");
}

/* ---------------------------------------------------------------------
   Definições e artigos
   --------------------------------------------------------------------- */
let verAvancado = false;   // gestor carregou em "Avançado" (campos do Supabase visíveis)
function renderConfig(){
  const sb = D.modo === "supabase";
  $("#i-ligacao").innerHTML = sb ? `Ligado ao Supabase como <b>${esc(D.sessao.user.email)}</b> · perfil <b>${D.gestor ? "gestor" : "operador"}</b>.`
    : D.cfg.url ? "Supabase configurado, mas sem sessão iniciada (modo demonstração)." : "Modo demonstração: tudo fica guardado só neste tablet.";
  $("#s-url").value = D.cfg.url || ""; $("#s-chave").value = D.cfg.chave || ""; $("#s-disp").value = D.cfg.dispositivo || "";
  $("#b-sair").hidden = !D.sessao;
  /* Campos do Supabase: com a app ligada, o operador não os vê (evita estragar a ligação
     sem querer) e o gestor só os vê ao carregar em "Avançado". Sem ligação (primeira vez,
     config.js vazio ou modo demonstração) aparecem a todos, senão ninguém ligava a app. */
  const verCampos = !sb || (D.gestor && verAvancado);
  $("#w-ligacao").hidden = !verCampos;
  $("#i-avancado").hidden = !(sb && verCampos);
  $("#b-avancado").hidden = !sb || !D.gestor;
  $("#b-avancado").textContent = verAvancado ? "Esconder avançado" : "Avançado";
  $("#b-s-guardar").textContent = verCampos ? "Guardar e ligar" : "Guardar";
  $("#i-dados").innerHTML = `<b>${DB.artigos.length}</b> artigos · ${LAYOUT.elementos.length} elementos no mapa · ` +
    (DB.origem === "supabase" ? `lido do Supabase às ${new Date(DB.geradoEm).toLocaleTimeString("pt-PT")}` : DB.origem === "excel" ? `do ficheiro ${esc(DB.ficheiro)}` : "dados fictícios de demonstração");
  $("#b-demo").hidden = sb; $("#w-papel").hidden = sb; $("#o-papel").value = D.papel;
  $("#o-auto").checked = OPC.auto; $("#o-som").checked = OPC.som; $("#o-codforn").checked = OPC.codforn;
  $("#l-obras").innerHTML = (DB.obras || []).map(o => `<option value="${esc(o)}">`).join("");
}
function filtrar(q, lista = DB.artigos){
  const t = chave(q).split(/\s+/).filter(Boolean);
  return lista.filter(a => { const h = chave(`${a.c} ${a.d} ${a.f} ${textoLocal(a)}`); return t.every(p => h.includes(p)); });
}
/* ---------------------------------------------------------------------
   Teste da pistola (Definições). O código de teste tem letras, números e
   os símbolos que mudam de sítio entre teclados de países diferentes.
   --------------------------------------------------------------------- */
const CODIGO_TESTE = "SY-Teste/1,5.9";
function renderTestePistola(){
  $("#pt-cb").innerHTML = svgCodigo(CODIGO_TESTE); $("#pt-txt").textContent = CODIGO_TESTE;
  $("#o-rajada").value = String(OPC.rajada);
}
function semEnter(){
  if (vista !== "config" || !buf.length || emCampo(document.activeElement)) return;
  const txt = buf.map(b => b.ch).join(""); buf = [];
  $("#pt-res").innerHTML = linhaTeste(false, "Não chegou o <b>Enter</b> no fim da leitura", `Chegou "${esc(txt)}" mas sem Enter. Configure o sufixo Enter na pistola (passo 2 em baixo).`);
  som("erro");
}
const linhaTeste = (ok, titulo, txt = "") => `<div class="pt-l ${ok ? "ok" : "mau"}"><b>${ok ? "✓" : "✕"} ${titulo}</b>${txt ? `<div>${txt}</div>` : ""}</div>`;
function resultadoTeste(txt){
  const L = ULT_LEITURA || { max: 0, media: 0, rajada: true };
  const igual = txt === CODIGO_TESTE, quase = !igual && chave(txt) === chave(CODIGO_TESTE);
  const art = !igual && !quase && INDICE.get(chave(txt));
  $("#pt-res").innerHTML =
    linhaTeste(true, "Enter no fim da leitura") +
    (igual ? linhaTeste(true, "Caracteres certos", "Letras, números e símbolos chegam como estão no código.")
      : quase ? linhaTeste(true, "Caracteres certos (maiúsculas trocadas)", `Chegou "${esc(txt)}". Não faz mal: a app ignora maiúsculas/minúsculas. Veja se o Caps Lock está ligado.`)
      : art ? linhaTeste(true, "Leitura de um artigo", `Leu o artigo ${esc(art[0].c)}. Para o teste completo pique o código de teste ao lado.`)
      : linhaTeste(false, "Caracteres trocados", `Esperado "${esc(CODIGO_TESTE)}", chegou "${esc(txt)}". Ponha o país do teclado da pistola igual ao do tablet (passo 3).`)) +
    linhaTeste(L.rajada || L.campo === false, `Velocidade: ${Math.round(L.media)} ms em média, ${Math.round(L.max)} ms no máximo`,
      L.max < OPC.rajada ? "Reconhecida como pistola, mesmo com um campo de texto selecionado."
        : `Mais lenta que o limite de ${OPC.rajada} ms: fora dos campos funciona, mas dentro de um campo pode ser confundida com teclado. Suba o limite em baixo.`);
  som(igual || quase || art ? "ok" : "erro");
}

/* ---------------------------------------------------------------------
   Etiquetas
   --------------------------------------------------------------------- */
const COMANDOS = [
  ["#ENTRADA", "ENTRADA", MODO_ESCOLHER ? "Com um artigo picado (modo Escolher): regista-o como entrada. Sem artigo: passa ao modo Entrada, e todas as leituras seguintes são entradas."
    : "Passa ao modo Entrada: todas as leituras seguintes são entradas."],
  ["#SAIDA", "SAÍDA", MODO_ESCOLHER ? "Com um artigo picado (modo Escolher): regista-o como saída. Sem artigo: passa ao modo Saída."
    : "Passa ao modo Saída: todas as leituras seguintes são saídas."],
  ["#ESCOLHER", "MODO ESCOLHER", "Volta ao modo normal: pica-se o artigo e escolhe-se entrada ou saída."],
  ["#CONFIRMAR", "CONFIRMAR", "Confirma o artigo picado (nos modos Entrada e Saída)."],
  ["#CANCELAR", "CANCELAR", "Larga o artigo picado sem registar nada. Na Receção, volta à lista dos pedidos."]];
let eAba = "artigos";
function mostrarEAba(a){
  eAba = a; $$("[data-eaba]").forEach(b => b.classList.toggle("on", b.dataset.eaba === a));
  $("#e-artigos").hidden = a !== "artigos"; $("#e-comandos").hidden = a !== "comandos"; $("#e-tubos").hidden = a !== "tubos";
  if (a === "comandos") $("#cmd-prev").innerHTML = htmlComandos();
  if (a === "tubos") renderEtqTubos();
}
/* Etiquetas dos tubos (A3: A3.A1 … A3.E13): uma por tubo, com o código de barras do tubo.
   Picar a etiqueta mostra o tubo no mapa; ao atribuir localizações, escolhe esse tubo. */
const elsComTubos = () => LAYOUT.elementos.filter(e => e.tubos).sort((x, y) => x.codigo.localeCompare(y.codigo, "pt", { numeric: true }));
const etqTubos = () => elsComTubos().flatMap(e => tubosDe(e).map(t => ({ e, t })));
const htmlEtqTubo = ({ e, t }) => `<div class="etq etq-tubo"><div class="ed">${esc(e.codigo)} · nível ${esc(e.tubos.nivel)} · linha ${t.cod[0]}, coluna ${t.cod.slice(1)}</div>${svgCodigo(e.codigo + "." + t.cod)}<div class="ec"><span class="el">${esc(e.codigo + "." + t.cod)}</span></div></div>`;
function renderEtqTubos(){
  const l = etqTubos();
  $("#t-total").textContent = l.length + (l.length === 1 ? " etiqueta" : " etiquetas");
  $("#t-prev").innerHTML = l.length ? l.map(htmlEtqTubo).join("") : `<div class="dica">Nenhuma estante do mapa tem tubos.</div>`;
}
function etiquetasFiltradas(){
  const f = $("#e-forn").value, l = $("#e-local").value;
  return filtrar($("#e-busca").value).filter(a => (!f || a.f === f) && (!l || (l === "-" ? !a.loc : a.loc === l)));
}
const corpoEtq = a => { const loc = textoLocal(a).replace(" · nível ", "-N");
  return `<div class="ed">${esc(a.d)}</div>${svgCodigo(chave(a.c))}<div class="ec"><span>${esc(chave(a.c))}</span>${loc ? `<span class="el">${esc(loc)}</span>` : ""}</div>`; };
const htmlEtq = a => `<div class="etq">${corpoEtq(a)}</div>`;
const htmlEtiquetas = () => etiquetasFiltradas().map(htmlEtq).join("");
function htmlComandos(){
  return `<div class="fc-cab"><b>SYTALMAD</b> · Códigos de comando para a pistola</div>
    <p class="fc-int">Picar um destes códigos faz o mesmo que o botão no ecrã do tablet.</p>
    ${COMANDOS.filter(([c]) => MODO_ESCOLHER || c !== "#ESCOLHER").map(([c, t, txt]) => `<div class="fc-l"><div class="fc-cb">${svgCodigo(c)}</div><div><div class="fc-t">${t}</div><p>${txt}</p></div></div>`).join("")}`;
}
function renderEtiquetas(){
  const forn = [...new Set(DB.artigos.map(a => a.f).filter(Boolean))].sort(), sf = $("#e-forn").value, sl = $("#e-local").value;
  $("#e-forn").innerHTML = `<option value="">Todos os fornecedores</option>` + forn.map(f => `<option ${f === sf ? "selected" : ""}>${esc(f)}</option>`).join("");
  const els = LAYOUT.elementos.filter(guardaStock).sort((a, b) => a.codigo.localeCompare(b.codigo, "pt", { numeric: true }));
  $("#e-local").innerHTML = `<option value="">Todas as localizações</option><option value="-" ${sl === "-" ? "selected" : ""}>Sem localização</option>` +
    els.map(e => `<option value="${e.id}" ${e.id === sl ? "selected" : ""}>${esc(e.codigo)}</option>`).join("");
  const l = etiquetasFiltradas();
  $("#e-total").textContent = l.length + (l.length === 1 ? " etiqueta" : " etiquetas");
  const ex = DB.artigos.find(a => a.loc) || DB.artigos[0];
  $(".etq.exemplo").innerHTML = ex ? corpoEtq(ex) : "";
  $("#e-prev").innerHTML = l.slice(0, 600).map(htmlEtq).join("");
  mostrarEAba(eAba);
}
function imprimir(modo){      // modo: "comandos" (folha A4), "tubos" (etiquetas dos tubos) ou nada (etiquetas dos artigos)
  const css = modo === "comandos" ? `@page{size:A4;margin:12mm}.folha-cmd{box-shadow:none;width:auto;padding:0}` : {
    a4: `@page{size:A4;margin:0}#impressao{display:grid!important;grid-template-columns:repeat(3,70mm);grid-auto-rows:37.125mm}
         .etq{border:0;border-radius:0;aspect-ratio:auto;padding:3mm 4mm;break-inside:avoid}`,
    z5025: `@page{size:50mm 25mm;margin:0}.etq{width:50mm;height:25mm;border:0;border-radius:0;aspect-ratio:auto;padding:1.5mm 2.5mm;break-after:page}
         .etq .ed{font-size:7pt}.etq .ec{font-size:8pt}`,
    z10050: `@page{size:100mm 50mm;margin:0}.etq{width:100mm;height:50mm;border:0;border-radius:0;aspect-ratio:auto;padding:4mm 5mm;break-after:page}
         .etq .ed{font-size:12pt;max-height:2.4em}.etq .ec{font-size:14pt}.etq svg{height:50%}`
  }[$(modo === "tubos" ? "#t-formato" : "#e-formato").value];
  if (!modo && !etiquetasFiltradas().length) return toast("Não há etiquetas para imprimir com estes filtros", true);
  if (modo === "tubos" && !etqTubos().length) return toast("Nenhuma estante do mapa tem tubos", true);
  let st = $("#css-pagina"); if (!st){ st = document.createElement("style"); st.id = "css-pagina"; document.head.append(st); }
  st.textContent = `@media print{${css}}`;
  $("#impressao").innerHTML = modo === "comandos" ? `<div class="folha-cmd">${htmlComandos()}</div>` : modo === "tubos" ? etqTubos().map(htmlEtqTubo).join("") : htmlEtiquetas();
  setTimeout(() => window.print(), 100);
}

/* ---------------------------------------------------------------------
   Código desconhecido → ligar a um artigo (códigos do fornecedor)
   Abre-se quando se pica um código que não existe (ex.: o EAN da caixa do
   fornecedor). O operador pica a etiqueta do artigo ou procura-o, e diz
   quantas unidades vale cada leitura. Ver associarCodigo() em dados.js.
   --------------------------------------------------------------------- */
function abrirAssociar(txt){
  fecharModais(); som("bip");
  ASSOC = { txt };
  $("#as-cod").textContent = chave(txt); $("#as-un").value = "1"; $("#as-busca").value = ""; $("#as-erro").textContent = "";
  renderAssociar();
  $("#m-assoc").classList.add("on");
}
function renderAssociar(){
  const q = $("#as-busca").value.trim();
  $("#as-res").innerHTML = q ? filtrar(q).slice(0, 30).map(a => `<button class="res" data-acod="${esc(a.c)}"><b>${esc(a.c)}</b><span>${esc(a.d)}${a.f ? " · " + esc(a.f) : ""}</span>${a.loc ? `<i class="tag-p">${esc(textoLocal(a))}</i>` : ""}</button>`).join("")
    || `<div class="vazio-tab">Nada encontrado.</div>` : "";
}
/* leitura com a janela aberta: deve ser a etiqueta do artigo (ou outro código do fornecedor já conhecido) */
function lidoAssoc(k){
  if (k.startsWith("#")){ if (k === "#CANCELAR") fecharModais(); return; }
  const lista = INDICE.get(k), cf = CODIGOS.get(k);
  if (lista && lista.length === 1) return associarA(lista[0]);
  if (lista){ $("#as-busca").value = k; renderAssociar(); som("bip"); return; }
  const a = cf && DB.artigos.find(x => x.c === cf.c);
  if (a) return associarA(a);
  som("erro"); $("#as-erro").textContent = `${k} também não é conhecido. Pique a etiqueta do artigo ou procure-o.`;
}
function associarA(a){
  try {
    const cf = associarCodigo(ASSOC.txt, a, num($("#as-un").value));
    $("#m-assoc").classList.remove("on"); ASSOC = null;
    toast(`✓ ${cf.cb} ligado a ${a.c}${cf.un !== 1 ? ` (${fmt(cf.un)} por leitura)` : ""}`);
    escolher(a, cf);
  } catch (err){ som("erro"); $("#as-erro").textContent = err.message || String(err); }
}

/* ---------------------------------------------------------------------
   Procura manual
   --------------------------------------------------------------------- */
function abrirProcura(q = ""){
  $("#m-procurar").classList.add("on"); $("#m-busca").value = q; renderProcura();
  setTimeout(() => $("#m-busca").focus(), 50);
}
function renderProcura(){
  const l = filtrar($("#m-busca").value).slice(0, 60);
  $("#m-res").innerHTML = l.map(a => `<button class="res" data-cod="${esc(a.c)}"><b>${esc(a.c)}</b><span>${esc(a.d)} · stock ${fmt(stockEstimado(a))}</span>${a.loc ? `<i class="tag-p">${esc(textoLocal(a))}</i>` : ""}</button>`).join("")
    || `<div class="vazio-tab">Nada encontrado.</div>`;
}
function pergunta(txt, opt = {}){
  return new Promise(ok => {
    $("#dlg-txt").textContent = txt; const inp = $("#dlg-input");
    inp.hidden = opt.valor === undefined; inp.value = opt.valor ?? "";
    $("#dlg-sim").textContent = opt.sim || "OK"; $("#dlg-nao").textContent = opt.nao || "Cancelar"; $("#dlg-nao").hidden = !!opt.soOk;
    $("#m-dlg").classList.add("on"); if (!inp.hidden) setTimeout(() => inp.focus(), 50);
    const fim = r => { $("#m-dlg").classList.remove("on"); $("#dlg-sim").onclick = $("#dlg-nao").onclick = null; ok(r); };
    $("#dlg-sim").onclick = () => fim(opt.valor === undefined ? true : inp.value);
    $("#dlg-nao").onclick = () => fim(opt.valor === undefined ? false : null);
  });
}
/* Fecha as janelas abertas, menos as de manter (ids) */
function fecharModais(manter = []){ $$(".modal.on").forEach(m => { if (manter.includes(m.id)) return; if (m.id === "m-dlg") $("#dlg-nao").click(); else m.classList.remove("on"); }); }

/* ---------------------------------------------------------------------
   Navegação e eventos
   --------------------------------------------------------------------- */
function aplicarPapel(){
  document.body.classList.toggle("gestor", D.gestor);
  if (!D.gestor){ if (Mapa.editar){ Mapa.editar = false; if (vista === "mapa"){ Mapa.render(); Mapa.painel(); } } if (["gestao", "exportar"].includes(vista)) irPara("picar"); }
}
/* Título e subtítulo de cada separador (no topo do ecrã) */
const TITULOS = {
  picar: ["Picar", "Pique o código de barras do artigo"], rececao: ["Receção", "O que já chegou de cada pedido de encomenda"], mapa: ["Mapa", "Onde está cada artigo no armazém"],
  movs: ["Movimentos", "Entradas e saídas registadas"], inventario: ["Inventário", "Contar o que está nas prateleiras e acertar o stock"], etiquetas: ["Etiquetas", "Etiquetas dos artigos e folha de comandos"],
  encomendas: ["Encomendas", "Artigos abaixo do mínimo e pedidos aos fornecedores"], gestao: ["Gestão", "Artigos, fornecedores, pedidos e análises"],
  exportar: ["Exportar", "Plano B: continuar no Excel"], config: ["Definições", "Ligação, opções do tablet e teste da pistola"] };
async function irPara(v){
  if (["gestao", "exportar"].includes(v) && !D.gestor) return toast("Só para gestores", true);
  if (vista === "mapa" && v !== "mapa"){
    if (LAYOUT._sujo && !await pergunta("O layout tem alterações por guardar. Sair mesmo assim? Ficam neste tablet até carregar em Guardar.", { sim: "Sair" })) return;
    Mapa.atribuir = null;
  }
  if (v === "rececao" && vista !== "rececao") REC_FILTRO = "espera";   // ao entrar na Receção: separador «À espera»
  if (v === "picar" && vista !== "picar"){ CTX.tipoE = CTX.tipoS = "NORMAL"; guardarCtx(); }   // ao voltar ao Picar: tipo NORMAL
  vista = v; document.body.dataset.vista = v;
  $$("nav button").forEach(b => b.classList.toggle("on", b.dataset.vista === v));
  const t = TITULOS[v] || ["", ""]; $("#tit-vista").textContent = t[0]; $("#sub-vista").textContent = t[1];
  $$(".vista").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  if (v === "picar") render();
  if (v === "movs") renderMovs();
  if (v === "inventario") Inv.render();
  if (v === "rececao") Rec.render();
  if (v === "etiquetas") renderEtiquetas();
  if (v === "encomendas") renderEncomendas();
  if (v === "gestao") renderGestao();
  if (v === "config"){ renderConfig(); renderTestePistola(); }
  if (v === "mapa") Mapa.mostrar();
  if (v === "exportar" && !$("#x-desde").value){ const d = new Date(); $("#x-desde").value = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`; }
}

document.addEventListener("click", async e => {
  const b = e.target.closest("button,[data-fechar],[data-gart],[data-gforn],[data-invsel],[data-rcped]"); if (!b) return;
  const d = b.dataset;
  if (!b.closest(".modal, #mapa-painel")) b.blur();
  try {
    if (d.vista) irPara(d.vista);
    else if (d.modo) mudarModo(d.modo);
    else if (d.k) teclaPad(d.k);
    else if (d.add) somar(+d.add);
    else if (d.tipo){ CTX.modo === "ENTRADA" ? CTX.tipoE = d.tipo : CTX.tipoS = d.tipo; guardarCtx(); render(); }
    else if (d.anular){ await anularMovimento(d.anular); render(); if (vista === "movs") renderMovs(); toast("Registo anulado"); }
    else if (d.cod){ const a = artigoPorCodigo(d.cod); if (a){ if (b.closest("#mapa-res")){ $("#mapa-busca").value = ""; Mapa.lido(a); } else escolher(a); } }
    else if (d.f){ MV.f = d.f; if (d.f === "int" && !$("#mv-de").value){ $("#mv-de").value = intervaloMovs().de; $("#mv-ate").value = hoje(); } renderMovs(); }
    else if (d.mvcorr) abrirCorrecao(MV.lista[+d.mvcorr]);
    else if (d.xmov) exportarMovs(d.xmov);
    else if (d.xcop) abrirCopiar(d.xcop);
    else if (d.vermapa){ const a = artigoPorCodigo(d.vermapa); irPara("mapa"); setTimeout(() => Mapa.lido(a), 50); }
    else if (d.novo) Mapa.novo(d.novo);
    else if (d.tubo !== undefined && b.closest("#mapa-painel")){       // grelha dos tubos no mapa: escolher o tubo (atribuir) ou ver o que lá está
      if (Mapa.atribuir) Mapa.atribuir.nivel = d.tubo || Mapa.atribuir.nivel; else Mapa.tuboSel = d.tubo && d.tubo !== Mapa.tuboSel ? d.tubo : null;
      Mapa.painel();
    }
    else if (d.tirar){            // tirar um artigo da estante (só gestores; definirLocalizacao verifica): pergunta antes, para um toque sem querer não apagar nada
      const a = artigoPorCodigo(d.tirar), onde = a && textoLocal(a);
      if (a && await pergunta(`Tirar ${a.c} (${a.d}) de ${onde}? O artigo fica sem localização no mapa.`, { sim: "Sim, tirar daqui", nao: "Não" })){
        definirLocalizacao(a, null, ""); Mapa.render(); Mapa.painel(); som("ok"); toast(`${a.c} tirado de ${onde}`);
      }
    }
    else if (d.fechar !== undefined){
      // fechar a encomenda com um pedido por confirmar: fica na lista "Por confirmar" das Encomendas
      if ($("#m-enc").classList.contains("on") && ENC?.pedido?.estado === "pendente")
        toast(`O pedido Nº ${ENC.pedido.numero} ficou por confirmar (Encomendas → Pedidos por confirmar).`);
      // fecha só a janela do botão (ex.: cancelar a m-assoc deixa a receção aberta por baixo)
      const m = b.closest(".modal"); if (m && m.id !== "m-dlg") m.classList.remove("on"); else fecharModais();
    }
    else if (d.eaba) mostrarEAba(d.eaba);
    // inventário (js/inventario.js)
    else if (d.ik !== undefined) Inv.tecla(d.ik);
    else if (d.iadd) Inv.somar(+d.iadd);
    else if (d.invsel) Inv.selecionar(d.invsel);
    else if (d.invrm) Inv.tirar(d.invrm);
    else if (d.invzero) Inv.zero(d.invzero);
    else if (d.invver) Inv.abrir(+d.invver);
    else if (d.genc){ G.enc = d.genc; renderEncomendas(); }
    else if (d.gaba){ G.aba = d.gaba; renderGestao(); }
    else if (d.gfil){ G.fil = d.gfil; renderGArtigos(); }
    else if (d.gord){ if (G.ord === d.gord) G.desc = !G.desc; else { G.ord = d.gord; G.desc = COLS_ART.find(c => c[0] === d.gord)?.[2] === 1; } renderGArtigos(); }
    else if (d.gart){ const a = artigoPorCodigo(d.gart); if (a) abrirArtigo(a); }
    else if (d.criar) abrirArtigo(null, d.criar);
    else if (d.gforn) abrirFornecedor(d.gforn);
    else if (d.gped) await pdfDoPedido(DB.encomendas[+d.gped]);
    else if (d.gpedver) await pdfDoPedido(DB.encomendas[+d.gpedver], true);
    else if (d.gprec) await Rec.abrir(DB.encomendas[+d.gprec]);          // Gestão → Pedidos → Ver receção: abre no separador Receção
    else if (d.gpedf){ G.pedf = d.gpedf; renderGPedidos(); }
    // receção (js/rececao.js)
    else if (d.semped){ if (pend) pend.semPed = true; render(); }
    else if (d.usarped){ const p = DB.encomendas.find(x => x.cid === d.usarped); if (p) usarPedido(p); }
    else if (d.rcdar){ const p = DB.encomendas.find(x => x.cid === d.rcdar); if (p){ REC = null; await irPara("picar"); usarPedido(p); } }
    else if (d.rcver){ const p = DB.encomendas.find(x => x.cid === d.rcver); if (p) await Rec.abrir(p); }
    else if (d.rcf){ REC_FILTRO = d.rcf; Rec.renderLista(); }
    else if (d.rcped){ const p = DB.encomendas.find(x => x.cid === d.rcped); if (p){ const lt = REC_ESCOLHA; await Rec.abrir(p, lt && { a: lt.a }); } }
    else if (d.rcpicar){ const a = artigoPorCodigo(d.rcpicar); Rec.aviso(""); await irPara("picar"); if (a) selecionar(a); }
    else if (d.pedok){ const p = DB.encomendas.find(x => x.cid === d.pedok);
      if (p && await pergunta(`Confirma que o pedido Nº ${p.numero} foi enviado a ${p.forn}?`, { sim: "Sim, foi enviado" })) await marcarPedidoEnviado(p); }
    else if (d.pedanul){ const p = DB.encomendas.find(x => x.cid === d.pedanul); if (p) await anularPedidoPerg(p); }
    else if (d.je){ const a = artigoPorCodigo(d.je); await marcarEncomendado([a], !a.je); renderEncomendas(); toast(a.je ? `✓ ${a.c} marcado como encomendado` : `${a.c} volta a "por encomendar"`); }
    else if (d.encmarca){ const l = listaEncomendar().filter(x => !x.a.je && (x.a.f || "(sem fornecedor)") === d.encmarca).map(x => x.a);
      if (await pergunta(`Marcar ${l.length} ${l.length === 1 ? "artigo" : "artigos"} de ${d.encmarca} como encomendados?`, { sim: "Marcar" })){ await marcarEncomendado(l, true); renderEncomendas(); toast("✓ Marcados como encomendados"); } }
    else if (d.encforn) abrirEncomenda(d.encforn);
    else if (d.encart){ const a = artigoPorCodigo(d.encart); abrirEncomenda(a.f || SEM_FORN, a); }
    else if (d.meadd) adicionarEnc(artigoPorCodigo(d.meadd));
    else if (d.acod) associarA(artigoPorCodigo(d.acod));
    else if (d.rmcod){ if (await pergunta(`Desligar o código ${d.rmcod}? Na próxima leitura a app volta a perguntar a que artigo corresponde.`, { sim: "Desligar" })){ await desligarCodigo(d.rmcod); renderCodsArtigo(); } }
    else switch (b.id){
      case "b-ok": confirmar(); break;
      case "b-ent": confirmar(false, "ENTRADA"); break;
      case "b-sai": confirmar(false, "SAIDA"); break;
      case "b-cancelar": pend = null; render(); break;
      case "b-atualizar": await atualizarApp(); break;
      case "me-ver": await preVisualizarEncomenda(); break;
      case "me-enviado": await enviadoNaJanela(); break;
      case "me-anular": await anularNaJanela(); break;
      case "pv-fechar": $("#m-pdf").classList.remove("on"); break;
      case "b-cf-errado": if (pend?.cf && await pergunta(`O código ${pend.cf.cb} está ligado a ${pend.art.c} · ${pend.art.d}. Desligar e escolher outro artigo? A quantidade picada não é registada.`, { sim: "Desligar" })){
        const txt = pend.cf.cb; await desligarCodigo(txt); pend = null; render(); abrirAssociar(txt); } break;
      case "as-novo": { const txt = ASSOC.txt; fecharModais(); abrirArtigo(null, txt); break; }
      case "ma-cb-add": await acrescentarCodArtigo(); break;
      case "b-procurar": abrirProcura(); break;
      case "rc-voltar": await Rec.voltar(); break;
      case "rc-esc-cancelar": REC_ESCOLHA = null; Rec.renderLista(); break;
      case "rc-dar": { const p = REC.e; REC = null; await irPara("picar"); usarPedido(p); break; }
      case "b-ped-fim": largarPedido(); break;
      case "mr-fechar-ped": await Rec.fecharPed(); break;
      case "mr-reabrir": await Rec.reabrir(); break;
      case "inv-comecar": Inv.comecar(); break;
      case "inv-cancelar": await Inv.cancelar(); break;
      case "inv-terminar": await Inv.terminar(); break;
      case "mi-aprovar": await Inv.aprovar(); break;
      case "mi-rejeitar": await Inv.rejeitar(); break;
      case "b-ecra": document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); break;
      case "estado": if (D.modo === "supabase") sincronizar(); break;
      case "x-stock": exportarStock(); break;
      case "x-stock-cop": copiarTexto(linhasStock().map(r => r.join("\t")).join("\r\n")); break;
      case "cp-1": copiarTexto(copiarLista.map(m => m.c).join("\r\n")); break;
      case "cp-2": copiarTexto(copiarLista.map(m => [dataPT(m.data), qtTxt(m.qt), m.ref, m.doc || "", m.obs, m.tipo].join("\t")).join("\r\n")); break;
      case "b-imprimir": imprimir(); break;
      case "b-imprimir-cmd": imprimir("comandos"); break;
      case "b-imprimir-tubos": imprimir("tubos"); break;
      case "g-novo": abrirArtigo(null); break;
      case "g-forn-novo": abrirFornecedor(null); break;
      case "mf-guardar": await guardarFormForn(); break;
      case "mm-guardar": guardarCorrecao(false); break;
      case "mm-anular": guardarCorrecao(true); break;
      case "me-outlook": enviarEncomenda("outlook"); break;
      case "me-pdf": enviarEncomenda("pdf"); break;
      case "me-copiar": enviarEncomenda("copiar"); break;
      case "ma-guardar": guardarFormArtigo(); break;
      case "g-enc-csv": exportarEncomendas(); break;
      case "g-art-csv": exportarArtigos(); break;
      case "b-demo": if (await pergunta("Apagar os movimentos deste tablet e repor a demonstração?", { sim: "Repor" })){ repor_demo(); pend = null; renderConfig(); render(); } break;
      case "b-s-guardar": {
        D.cfg = { url: $("#s-url").value.trim().replace(/\/+$/, ""), chave: $("#s-chave").value.trim(), dispositivo: $("#s-disp").value.trim() || "tablet" };
        /* No tablet só se guarda o URL/key se forem diferentes dos do js/config.js. Assim, se um
           dia o config.js mudar (outro projeto), os tablets seguem-no sem ninguém lá mexer. */
        const guardar = { dispositivo: D.cfg.dispositivo }, cfgOrig = window.CONFIG || {};
        if (D.cfg.url !== (cfgOrig.SUPABASE_URL || "") || D.cfg.chave !== (cfgOrig.SUPABASE_ANON_KEY || "")){ guardar.url = D.cfg.url; guardar.chave = D.cfg.chave; }
        LS.set("sy_cfg", guardar); sessionStorage.removeItem("sy_demo"); location.reload(); break;
      }
      case "b-avancado": verAvancado = !verAvancado; renderConfig(); break;
      case "b-sair": if (porEnviar().length && !await pergunta("Há movimentos por enviar. Terminar sessão mesmo assim?", { sim: "Terminar" })) break;
        await sair(); location.reload(); break;
      case "b-lg-demo": sessionStorage.setItem("sy_demo", "1"); $("#login").hidden = true; break;
      // mapa
      case "b-editar-mapa": Mapa.editar = !Mapa.editar; Mapa.atribuir = null; Mapa.render(); Mapa.painel(); break;
      case "b-guardar-mapa": await guardarLayout(); Mapa.painel(); som("ok"); toast("✓ Layout guardado"); break;
      case "b-zoom-mais": { const s = $("#mapa-svg"); Mapa.zoom(1.3, s.clientWidth / 2, s.clientHeight / 2); break; }
      case "b-zoom-menos": { const s = $("#mapa-svg"); Mapa.zoom(1 / 1.3, s.clientWidth / 2, s.clientHeight / 2); break; }
      case "b-ajustar": Mapa.ajustar(); break;
      case "b-at-ini": if (!D.gestor) break; { const el = elemento(Mapa.sel); if (!guardaStock(el)) break;
        Mapa.atribuir = { el: el.id, nivel: el.niveis ? "1" : "", ultimos: [] }; Mapa.achado = null; Mapa.tuboSel = null; Mapa.painel(); break; }
      case "b-at-fim": Mapa.atribuir = null; Mapa.painel(); break;
      case "b-el-rodar": case "b-el-dup": case "b-el-apagar": Mapa.acao(b.id); break;
    }
  } catch (err){ console.error(err); som("erro"); toast(err.message || String(err), true); }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "at-nivel" && Mapa.atribuir){ Mapa.atribuir.nivel = t.value === "tubos" ? "A1" : t.value; Mapa.painel(); }   // nível dos tubos: começa no A1, escolhe-se na grelha
  else if (t.dataset.prop) Mapa.prop(t.dataset.prop, t.type === "checkbox" ? t.checked : t.value);
  else if (t.dataset.arm){ const v = num(t.value); if (v >= 5){ LAYOUT.armazem[t.dataset.arm] = v; Mapa.sujar(); Mapa.render(); } }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "mapa-busca"){
    const q = t.value.trim();
    $("#mapa-res").innerHTML = q ? filtrar(q).slice(0, 12).map(a => `<button class="res" data-cod="${esc(a.c)}"><b>${esc(a.c)}</b><span>${esc(a.d)}</span>${a.loc ? `<i class="tag-p">${esc(textoLocal(a))}</i>` : ""}</button>`).join("") : "";
  } else if (t.dataset.prop === "codigo" || t.dataset.prop === "rotulo") Mapa.prop(t.dataset.prop, t.value);
});
$("#c-guia").addEventListener("input", e => { CTX.refE = e.target.value; guardarCtx(); });
$("#c-ped").addEventListener("change", e => escreveuPedido(e.target.value));      // Enter ou sair do campo
$("#c-obra").addEventListener("input", e => { if (emDevolucao()) CTX.obraD = e.target.value; else CTX.refS = e.target.value; guardarCtx(); });
$("#m-busca").addEventListener("input", renderProcura);
$("#as-busca").addEventListener("input", renderAssociar);
$("#as-busca").addEventListener("keydown", e => { if (e.key === "Enter"){ const r = $("#as-res .res"); if (r) r.click(); } });
$("#m-busca").addEventListener("keydown", e => { if (e.key === "Enter"){ const r = $("#m-res .res"); if (r) r.click(); } });
let _tBusca;   // a procura de movimentos vai ao servidor: espera que se pare de escrever
$("#mv-busca").addEventListener("input", () => { clearTimeout(_tBusca); _tBusca = setTimeout(renderMovs, 350); });
["#mv-tipo", "#mv-corr", "#mv-de", "#mv-ate"].forEach(s => $(s).addEventListener("change", () => renderMovs()));
$("#mm-modo").addEventListener("change", () => preencherSubtipos());
$("#mm-c").addEventListener("input", mostrarDescMov);
$("#f-mov").addEventListener("submit", e => { e.preventDefault(); guardarCorrecao(false); });
$("#g-busca").addEventListener("input", () => renderGArtigos());
$("#g-enc-busca").addEventListener("input", () => renderEncomendas());
$("#g-forn-busca").addEventListener("input", () => renderGFornecedores());
$("#g-ped-busca").addEventListener("input", () => renderGPedidos());
$("#f-forn").addEventListener("submit", e => { e.preventDefault(); guardarFormForn(); });
$("#f-forn").addEventListener("input", () => { $("#mf-erro").textContent = ""; });
$("#m-enc").addEventListener("input", e => {
  const t = e.target, d = t.dataset;
  if (d.meqt !== undefined){ ENC.linhas[+d.meqt].qt = t.value; if (num(t.value) > 0 && !ENC.linhas[+d.meqt].sel){ ENC.linhas[+d.meqt].sel = true; t.closest("tr").classList.remove("fora"); t.closest("tr").querySelector("[data-mesel]").checked = true; } atualizarEmail(); }
  else if (d.mesel !== undefined){ ENC.linhas[+d.mesel].sel = t.checked; t.closest("tr").classList.toggle("fora", !t.checked); atualizarEmail(); }
  else if (t.id === "me-busca") procurarParaEnc();
  else if (t.id === "me-corpo" || t.id === "me-assunto") ENC.editado = true;
  else if (t.id === "me-assin") atualizarEmail();
});
$("#m-enc").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset.meqt !== undefined){ e.preventDefault(); const n = $(`[data-meqt="${+e.target.dataset.meqt + 1}"]`); n ? (n.focus(), n.select()) : $("#me-outlook").focus(); } });
$("#o-papel").addEventListener("change", e => { D.papel = e.target.value; LS.set("sy_demo_papel", D.papel); aplicarPapel(); renderConfig(); });
$("#f-artigo").addEventListener("submit", e => { e.preventDefault(); guardarFormArtigo(); });
["#e-busca", "#e-forn", "#e-local"].forEach(s => $(s).addEventListener("input", renderEtiquetas));
$("#o-rajada").addEventListener("change", e => { OPC.rajada = +e.target.value; LS.set("sy_opc", OPC); });
["auto", "som", "codforn"].forEach(k => $("#o-" + k).addEventListener("change", e => { OPC[k] = e.target.checked; LS.set("sy_opc", OPC); Som.ativo = OPC.som; render(); }));
$("#f-login").addEventListener("submit", async e => {
  e.preventDefault(); $("#lg-erro").textContent = "";
  try { await entrar($("#lg-email").value.trim(), $("#lg-pass").value); location.reload(); }
  catch (err){ $("#lg-erro").textContent = /invalid/i.test(err.message) ? "Email ou palavra-passe errados." : err.message; }
});

/* ---------------------------------------------------------------------
   Versão nova da app (depois de um merge para o main, a Netlify publica)
   O tablet fica com a app aberta o dia todo, por isso de vez em quando
   pergunta ao servidor se os ficheiros da app mudaram (index.html, js, css;
   não os de vendor/). Se mudou, aparece a barra "Há uma versão nova" com o
   botão Atualizar (recarrega a página; os movimentos por enviar estão
   guardados no tablet e não se perdem).
   Para não dar falsos avisos:
   - primeiro compara os cabeçalhos ETag/Last-Modified (rápido). A Netlify
     às vezes muda-os sem haver versão nova (outro servidor, versão
     comprimida, W/…), por isso, quando mudam, confirma-se pelo conteúdo
     dos ficheiros: só há aviso se o conteúdo mudou mesmo;
   - se algum pedido falhar (rede, erro do servidor), essa verificação não
     conta (antes um erro passageiro parecia uma versão nova).
   --------------------------------------------------------------------- */
let VERSAO_APP = null;          // { cab: assinatura pelos cabeçalhos, cont: assinatura pelo conteúdo }
const ficheirosApp = () => [location.href.split(/[?#]/)[0],
  ...$$("script[src], link[rel=stylesheet]").map(e => e.src || e.href)
    .filter(u => u.startsWith(location.origin) && !/\/vendor\//.test(u))];     // só os da app (não as letras do Google nem vendor/)
// pedido a um ficheiro da app: 404 = ficheiro que não existe no site (ex.: js/demo-dados.js) e conta como "-";
// qualquer outro erro lança exceção e a verificação desta vez não conta
async function pedirFicheiro(u, metodo){
  const r = await fetch(u, { method: metodo, cache: "no-store" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${u}: ${r.status}`);
  return r;
}
// ETag sem o que muda sem haver versão nova: W/, aspas e sufixos de compressão (-df, -ssl, -gzip…)
const limparEtag = h => h.replace(/^W\//, "").replace(/"/g, "").replace(/(-(ssl|df|gzip|br))+$/, "");
async function assinaturaCabecalhos(){
  const partes = await Promise.all(ficheirosApp().map(async u => {
    const r = await pedirFicheiro(u, "HEAD");
    if (!r) return "-";
    const et = r.headers.get("etag");
    return et ? limparEtag(et) : (r.headers.get("last-modified") || "?");
  }));
  return partes.join("|");
}
async function assinaturaConteudo(){
  const partes = await Promise.all(ficheirosApp().map(async u => {
    const r = await pedirFicheiro(u, "GET");
    if (!r) return "-";
    const t = await r.text();
    let x = 0; for (let i = 0; i < t.length; i++) x = (x * 31 + t.charCodeAt(i)) | 0;
    return t.length + ":" + x;
  }));
  return partes.join("|");
}
async function verificarVersao(){
  if (location.protocol === "file:" || !navigator.onLine || !$("#nova-versao").hidden) return;
  try {
    const cab = await assinaturaCabecalhos();
    if (VERSAO_APP === null){ VERSAO_APP = { cab, cont: await assinaturaConteudo() }; return; }   // 1.ª vez: guarda a versão aberta
    if (cab === VERSAO_APP.cab) return;                                // nada mudou
    const cont = await assinaturaConteudo();
    if (cont === VERSAO_APP.cont){ VERSAO_APP.cab = cab; return; }     // só os cabeçalhos mudaram: não é versão nova
    $("#nova-versao").hidden = false; som("bip");
  } catch (e){ console.warn("verificar versão", e); }                 // falhou: tenta-se na próxima vez
}
async function atualizarApp(){
  if (pend && !await pergunta(`O artigo ${pend.art.c} está picado e ainda não foi registado. Atualizar mesmo assim?`, { sim: "Atualizar" })) return;
  if (LAYOUT._sujo && !await pergunta("O layout do mapa tem alterações por guardar (ficam neste tablet). Atualizar mesmo assim?", { sim: "Atualizar" })) return;
  location.reload();
}
setTimeout(verificarVersao, 5000);
setInterval(verificarVersao, 3 * 60 * 1000);                 // de 3 em 3 minutos
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verificarVersao(); });

/* manter o ecrã ligado; sincronizar quando volta a rede */
async function acordado(){ try { await navigator.wakeLock?.request("screen"); } catch {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible"){ acordado(); agendarEnvio(100); } });
document.addEventListener("pointerdown", () => acordado(), { once: true });
window.addEventListener("online", () => agendarEnvio(100));
window.addEventListener("offline", () => { D.online = false; renderEstado(); });

/* ---------------------------------------------------------------------
   Arranque
   --------------------------------------------------------------------- */
(async () => {
  await iniciarDados();
  $("#c-data").value = hoje();
  $('.modo [data-modo="ESCOLHER"]').hidden = !MODO_ESCOLHER;
  mudarModo(CTX.modo);
  aplicarPapel(); contarEncomendar();
  renderConfig();
  if (D.sb && !D.sessao && !sessionStorage.getItem("sy_demo")) $("#login").hidden = false;
  // Link "Continuar em modo demonstração" no login: só com ?demo no endereço (ex.: …/?demo)
  $("#b-lg-demo").hidden = !new URLSearchParams(location.search).has("demo");
  if (D.modo === "supabase"){ await sincronizar(); setInterval(() => sincronizar(), 30000); renderConfig(); render(); }
})();
