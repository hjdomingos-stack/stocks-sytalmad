"use strict";
/* =====================================================================
   CAMADA DE DADOS (tudo o que lê ou grava dados passa por aqui)
   - Modo DEMO: tudo guardado no tablet (localStorage), com dados de demo.js.
   - Modo SUPABASE: a base de dados é o Supabase. O tablet guarda uma cópia
     (para continuar a funcionar sem rede) e uma fila de movimentos por enviar.

   Variáveis globais (cópia local):
     DB      { artigos, inativos, obras, fornecedores, encomendas, codigos, defEnc, kpi, orfaos, geradoEm }
             fornecedores: nome → { email, cc, nif, morada, localidade, telefone }
             encomendas: [{ cid, numero, estado, forn, email, data, enviado, prazo, ref, obs, linhas, dpdf, recFechada, recPor, recMotivo }]   defEnc: { destino } (morada de entrega do PDF)
             (estado "pendente" = número dado mas envio por confirmar; "enviado" = confirmado)
             porId/por: quem criou (id e nome ou email); envPor: quem confirmou o envio
             artigo: c código, d descrição, f fornecedor, loc id da estante, niv nível,
             u unidade, m mínimo, v valor €, s stock lido do servidor, je já encomendado,
             cm consumo/mês, qs/ns saídas (qt/nº), us última saída, rot rotação
     LAYOUT  { armazem: {largura, profundidade}, elementos: [...] } (mapa)
     MOVS    movimentos feitos NESTE tablet { id, modo, tipo, c, data, qt, ref, enviadoEm, ... }
     ART_PEND localizações mudadas sem rede, por enviar
     COD_PEND códigos do fornecedor associados/desligados ainda por enviar [{ op: "set"|"del", cb, c, un }]
     CODIGOS  códigos de barras dos fornecedores: chave(código) → { cb, c (artigo), un (unidades por leitura) }
              (vêm de DB.codigos; ver "Códigos do fornecedor" mais abaixo)
   Stock mostrado = stock do servidor + movimentos deste tablet ainda não incluídos (stockEstimado).
   Chaves no localStorage: sy_<modo>_db / _layout / _movs / _artpend / _codpend, sy_cfg, sy_opc, sy_ctx, sy_papel.
   ===================================================================== */
const D = {
  cfg: Object.assign({ url: "", chave: "", dispositivo: "tablet" }, window.CONFIG
    ? { url: CONFIG.SUPABASE_URL, chave: CONFIG.SUPABASE_ANON_KEY } : {}, LS.get("sy_cfg", {})),
  sb: null, sessao: null, modo: "demo", papel: "operador", nome: "",
  online: navigator.onLine, aEnviar: false, erroRede: null, ultimaSinc: null,
  aoMudar: () => {}
};
let DB, LAYOUT, MOVS, ART_PEND, COD_PEND = [];     // cópia local
let INDICE = new Map(), POR_ID = new Map(), CODIGOS = new Map();

const K = n => `sy_${D.modo}_${n}`;
function guardarLocal(){ LS.set(K("db"), DB); LS.set(K("layout"), LAYOUT); LS.set(K("movs"), MOVS); LS.set(K("artpend"), ART_PEND); LS.set(K("codpend"), COD_PEND); }
function guardarMovs(){ LS.set(K("movs"), MOVS); }

function indexar(){
  INDICE = new Map(); POR_ID = new Map();
  for (const a of DB.artigos){ const k = chave(a.c); if (!INDICE.has(k)) INDICE.set(k, []); INDICE.get(k).push(a); }
  for (const e of LAYOUT.elementos) POR_ID.set(e.id, e);
  CODIGOS = new Map((DB.codigos || []).map(x => [chave(x.cb), x]));
}
const artigoPorCodigo = c => DB.artigos.find(a => a.c === c) || (DB.inativos || []).find(a => a.c === c);
const VERSAO_DEMO = 4;   // subir quando os dados/layout da demonstração mudam (os tablets recarregam-nos)
Object.defineProperty(D, "gestor", { get: () => D.papel === "gestor" });
const elemento = id => POR_ID.get(id);

/* ---------------------------------------------------------------------
   Localizações especiais do layout (js/layout-armazem.js; colunas stock e
   tubos de armazem_elementos)
   - guardaStock(e): falso nas estantes das obras (R1–R3): não recebem artigos
     (a base de dados também recusa: trigger artigos_local_stock).
   - Tubos: a A3 tem, no nível 2, 5 linhas × 13 colunas de tubos. Cada tubo é
     uma localização: no artigo guarda-se nivel = "C7" (linha C, coluna 7) e
     mostra-se "A3.C7". Linhas A, B, C… de cima para baixo; colunas 1, 2, 3…
     da esquerda para a direita (como na régua colada na estante).
   --------------------------------------------------------------------- */
const LOCAL_TIPOS = ["estante", "palete", "zona"];                      // elementos onde podem estar artigos
const guardaStock = e => !!e && LOCAL_TIPOS.includes(e.tipo) && e.stock !== false;
const LETRAS_TUBO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/* lista dos tubos de um elemento: [{ cod: "C7", linha: 2, col: 6 }, …], por linhas */
function tubosDe(e){
  const t = e && e.tubos; if (!t) return [];
  const l = [];
  for (let i = 0; i < t.linhas; i++) for (let j = 0; j < t.colunas; j++) l.push({ cod: LETRAS_TUBO[i] + (j + 1), linha: i, col: j });
  return l;
}
/* o nível guardado no artigo é um tubo deste elemento? (ex.: "C7" na A3) */
function eTubo(e, niv){
  const t = e && e.tubos, m = t && /^([A-Z])(\d+)$/.exec(String(niv || "").toUpperCase());
  return !!m && LETRAS_TUBO.indexOf(m[1]) < t.linhas && +m[2] >= 1 && +m[2] <= t.colunas;
}
/* "nível 2", "tubo C7" ou "" (para listas) */
function textoNivel(e, niv){ return !niv ? "" : eTubo(e, niv) ? "tubo " + String(niv).toUpperCase() : "nível " + niv; }
/* código lido numa etiqueta de tubo ("A3.C7") → { el, tubo } ou null */
function tuboPorCodigo(k){
  const m = /^(.+)\.([A-Z]\d+)$/.exec(k); if (!m) return null;
  const el = LAYOUT.elementos.find(e => chave(e.codigo) === m[1] && e.tubos);
  return el && eTubo(el, m[2]) ? { el, tubo: m[2] } : null;
}

/* Stock = valor do Excel/servidor no momento da última leitura + movimentos deste tablet
   que ainda não estavam incluídos nessa leitura. */
function stockEstimado(a){
  let s = a.s || 0; const desde = DB.geradoEm || 0;
  for (const m of MOVS) if (m.c === a.c && !m.anulado && (!m.enviadoEm || m.enviadoEm > desde))
    s += m.modo === "ENTRADA" ? m.qt : -m.qt;
  return s;
}

/* ---------------------------------------------------------------------
   Arranque
   --------------------------------------------------------------------- */
async function iniciarDados(){
  if (D.cfg.url && D.cfg.chave && window.supabase){
    try {
      D.sb = supabase.createClient(D.cfg.url, D.cfg.chave, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "sy_auth" } });
      const { data } = await D.sb.auth.getSession();
      D.sessao = data.session; D.uid = data.session?.user?.id || "";
      // D.uid: id do utilizador ligado. Não se apaga quando a sessão falha por momentos
      // (ex.: sem rede a renovar o login); para mudar de utilizador a app recarrega.
      D.sb.auth.onAuthStateChange((_ev, s) => { D.sessao = s; if (s?.user?.id) D.uid = s.user.id; });
    } catch (e){ console.error(e); D.sb = null; }
  }
  D.modo = D.sb && D.sessao ? "supabase" : "demo";
  DB = LS.get(K("db"), null); LAYOUT = LS.get(K("layout"), null);
  MOVS = LS.get(K("movs"), []); ART_PEND = LS.get(K("artpend"), {}); COD_PEND = LS.get(K("codpend"), []);
  if (D.modo === "demo" && (!DB || DB.versao !== VERSAO_DEMO || (window.DADOS_DEMO && DB.origem !== "demo-real"))){ const d = dadosDemo(); DB = d.db; LAYOUT = d.layout; MOVS = []; guardarLocal(); }
  DB = DB || { artigos: [], obras: [], geradoEm: 0 };
  D.papel = D.modo === "demo" ? LS.get("sy_demo_papel", "gestor") : LS.get("sy_papel", "operador");
  LAYOUT = LAYOUT || { armazem: { largura: 40, profundidade: 25 }, elementos: [] };
  indexar();
}
function repor_demo(){ const d = dadosDemo(); DB = d.db; LAYOUT = d.layout; MOVS = []; ART_PEND = {}; COD_PEND = []; guardarLocal(); indexar(); }

async function entrar(email, pass){
  if (!D.sb) throw new Error("Supabase não configurado");
  const { error } = await D.sb.auth.signInWithPassword({ email, password: pass });
  if (error) throw error;
}
async function sair(){ if (D.sb) await D.sb.auth.signOut(); LS.set("sy_papel", "operador"); }
async function lerPapel(){
  const { data, error } = await D.sb.from("perfis").select("papel,nome").eq("user_id", D.sessao.user.id).maybeSingle();
  if (error) throw error;
  D.papel = data?.papel || "operador"; D.nome = data?.nome || ""; LS.set("sy_papel", D.papel);
}

/* ---------------------------------------------------------------------
   Movimentos
   --------------------------------------------------------------------- */
function novoMovimento(m){
  m.id = uid(); m.ts = Date.now(); m.enviadoEm = null; m.erro = null;
  MOVS.push(m);
  const art = m.modo === "ENTRADA" && artigoPorCodigo(m.c);           // a encomenda chegou: sai da lista
  if (art && art.je && stockEstimado(art) >= art.m){ art.je = false; LS.set(K("db"), DB); }
  if (MOVS.length > 3000){ const enviados = MOVS.filter(x => x.enviadoEm); MOVS = MOVS.filter(x => !x.enviadoEm).concat(enviados.slice(-2000)).sort((a, b) => a.ts - b.ts); }
  guardarMovs(); agendarEnvio();
  return m;
}
async function anularMovimento(id){
  const m = MOVS.find(x => x.id === id); if (!m) return;
  if (D.modo === "supabase" && m.enviadoEm){
    const { data, error } = await D.sb.from("movimentos").delete().eq("client_id", m.id).select("id");
    if (error) throw error;
    if (!data.length) throw new Error("Já não é possível anular (só nos 30 min seguintes). Peça a um gestor para corrigir.");
  }
  MOVS = MOVS.filter(x => x.id !== id); guardarMovs();
  if (D.modo === "supabase" && m.enviadoEm) carregarServidor().catch(() => {});
}
const porEnviar = () => D.modo === "supabase" ? MOVS.filter(m => !m.enviadoEm) : [];
const linhaServidor = m => ({
  client_id: m.id, tipo: m.modo, subtipo: m.tipo, codigo: m.c, data: m.data, quantidade: m.qt,
  referencia: m.ref || null, observacoes: m.obs || null, origem: "tablet", dispositivo: D.cfg.dispositivo || null,
  ...(m.enc ? { encomenda: m.enc } : {})         // receção: nº do pedido a que a entrada corresponde
});

let _tEnvio;
function agendarEnvio(ms = 600){ if (D.modo !== "supabase") return; clearTimeout(_tEnvio); _tEnvio = setTimeout(sincronizar, ms); }

async function sincronizar(){
  if (D.modo !== "supabase" || D.aEnviar) return;
  D.aEnviar = true; D.aoMudar();
  try {
    const fila = MOVS.filter(m => !m.enviadoEm);
    if (fila.length){
      const { error } = await D.sb.from("movimentos").upsert(fila.map(linhaServidor), { onConflict: "client_id", ignoreDuplicates: true });
      if (error && !ehErroRede(error)){
        for (const m of fila){              // um a um, para isolar o que falha
          const r = await D.sb.from("movimentos").upsert([linhaServidor(m)], { onConflict: "client_id", ignoreDuplicates: true });
          if (r.error){ if (ehErroRede(r.error)) throw r.error; m.erro = r.error.message; }
          else { m.enviadoEm = Date.now(); m.erro = null; }
        }
      } else if (error) throw error;
      else { const t = Date.now(); fila.forEach(m => { m.enviadoEm = t; m.erro = null; }); }
      guardarMovs();
    }
    for (const [codigo, campos] of Object.entries(ART_PEND)){
      const { error } = await D.sb.from("artigos").update(campos).eq("codigo", codigo);
      if (error){ if (ehErroRede(error)) throw error; console.warn(error); }
      delete ART_PEND[codigo];
    }
    LS.set(K("artpend"), ART_PEND);
    await enviarCodigos();
    await lerPapel();
    await carregarServidor();
    D.online = true; D.erroRede = null; D.ultimaSinc = Date.now();
  } catch (e){
    console.warn("sincronizar", e); D.online = false; D.erroRede = e.message || String(e);
  } finally { D.aEnviar = false; D.aoMudar(); }
}
const ehErroRede = e => !e.code || /fetch|network|Failed|timeout/i.test(e.message || "");

async function todas(fq){
  const out = [];
  for (let i = 0; ; i += 1000){
    const { data, error } = await fq().range(i, i + 999);
    if (error) throw error;
    out.push(...data); if (data.length < 1000) return out;
  }
}
async function carregarServidor(){
  const t0 = Date.now();
  const [stock, elementos, defs, obras, forns, encs, cods] = await Promise.all([
    todas(() => D.sb.from("v_stock").select("codigo,descricao,fornecedor,localizacao_id,nivel,unidade,stock_minimo,valor_unit,stock_atual,estado,ativo," +
      "ja_encomendado,observacoes,qt_inicial,data_stock_inicial,n_saidas,saidas,consumo_mes,ultima_saida,ultima_entrada,rotacao").order("codigo")),
    todas(() => D.sb.from("armazem_elementos").select("*").order("codigo")),
    D.sb.from("definicoes").select("chave,valor").in("chave", ["armazem", "encomenda"]),
    D.sb.from("movimentos").select("referencia").eq("tipo", "SAIDA").not("referencia", "is", null).order("id", { ascending: false }).limit(400),
    D.sb.from("fornecedores").select("*"),          // "*": continua a funcionar antes de correr o schema.sql novo
    D.sb.from("encomendas").select("*").order("criado_em", { ascending: false }).limit(300),
    // se a tabela ainda não existir (schema.sql antigo), a app continua: fica com os códigos que já tinha
    todas(() => D.sb.from("codigos_fornecedor").select("codigo_barras,artigo,unidades").order("codigo_barras"))
      .catch(e => { console.warn("codigos_fornecedor", e); return null; })
  ]);
  if (forns.error) throw forns.error;
  if (encs.error) throw encs.error;
  if (defs.error) throw defs.error;
  const conv = a => {
    const p = ART_PEND[a.codigo] || {};
    return { c: a.codigo, d: a.descricao, f: a.fornecedor || "", loc: p.localizacao_id !== undefined ? p.localizacao_id : a.localizacao_id,
      niv: p.nivel !== undefined ? p.nivel : (a.nivel || ""), u: a.unidade || "", m: +a.stock_minimo || 0, v: +a.valor_unit || 0, s: +a.stock_atual || 0, e: a.estado,
      je: !!a.ja_encomendado, obs: a.observacoes || "", qi: +a.qt_inicial || 0, di: a.data_stock_inicial, ns: +a.n_saidas || 0, qs: +a.saidas || 0,
      cm: +a.consumo_mes || 0, us: a.ultima_saida, ue: a.ultima_entrada, rot: a.rotacao || "" };
  };
  const codigosAntes = DB.codigos || [];
  const def = k => (defs.data || []).find(d => d.chave === k)?.valor;
  DB = {
    artigos: stock.filter(a => a.ativo !== false).map(conv),
    inativos: stock.filter(a => a.ativo === false).map(conv),
    obras: [...new Set((obras.data || []).map(o => o.referencia))].slice(0, 40),
    fornecedores: Object.fromEntries(forns.data.map(f => [f.nome, { email: f.email || "", cc: f.cc || "", nif: f.nif || "",
      morada: f.morada || "", localidade: f.localidade || "", telefone: f.telefone || "" }])),
    encomendas: encs.data.map(encDoServidor),
    defEnc: def("encomenda") || {},
    codigos: cods ? cods.map(x => ({ cb: x.codigo_barras, c: x.artigo, un: +x.unidades || 1 })) : codigosAntes,
    geradoEm: t0, origem: "supabase"
  };
  COD_PEND.forEach(aplicarCodigo);        // o que ainda não foi enviado continua a valer neste tablet
  if (!LAYOUT._sujo) LAYOUT = { armazem: def("armazem") || { largura: 40, profundidade: 25 }, elementos };
  guardarLocal(); indexar();
}

/* ---------------------------------------------------------------------
   Localização dos artigos e layout
   --------------------------------------------------------------------- */
/* Atribuir / tirar a localização de um artigo: só gestores (a base de dados também recusa aos operadores) */
function definirLocalizacao(a, elId, nivel){
  if (!D.gestor) throw new Error("Só um gestor pode atribuir localizações.");
  if (elId && !guardaStock(elemento(elId))) throw new Error(`${elemento(elId)?.codigo || "Esta localização"} não guarda stock.`);
  a.loc = elId || null; a.niv = nivel || "";
  if (D.modo === "supabase"){ ART_PEND[a.c] = { localizacao_id: a.loc, nivel: a.niv || null }; agendarEnvio(300); }
  guardarLocal();
}
async function guardarLayout(){
  const els = LAYOUT.elementos.map(({ id, codigo, tipo, rotulo, x, y, largura, profundidade, rotacao, niveis, cor, stock, tubos }) =>
    ({ id, codigo, tipo, rotulo: rotulo || null, x, y, largura, profundidade, rotacao: rotacao || 0, niveis: niveis || null, cor: cor || null,
       stock: stock !== false, tubos: tubos || null }));
  const vistos = new Set(), dup = els.find(e => vistos.has(e.codigo) || !vistos.add(e.codigo));
  if (dup) throw new Error("Código repetido no mapa: " + dup.codigo);
  if (D.modo === "supabase"){
    const apagar = LAYOUT._apagados || [];
    if (apagar.length){ const r = await D.sb.from("armazem_elementos").delete().in("id", apagar); if (r.error) throw r.error; }
    // códigos trocados entre elementos violariam o "unique": passa primeiro por um código temporário
    const r0 = await D.sb.from("armazem_elementos").select("id,codigo"); if (r0.error) throw r0.error;
    const atuais = new Map(r0.data.map(e => [e.id, e.codigo]));
    const mudados = els.filter(e => atuais.has(e.id) && atuais.get(e.id) !== e.codigo);
    if (mudados.length){
      const r1 = await D.sb.from("armazem_elementos").upsert(mudados.map(e => ({ ...e, codigo: "~" + e.id })));
      if (r1.error) throw r1.error;
    }
    if (els.length){ const r = await D.sb.from("armazem_elementos").upsert(els); if (r.error) throw r.error; }
    const r2 = await D.sb.from("definicoes").upsert({ chave: "armazem", valor: LAYOUT.armazem }); if (r2.error) throw r2.error;
  }
  delete LAYOUT._sujo; delete LAYOUT._apagados;
  for (const a of DB.artigos) if (a.loc && !LAYOUT.elementos.some(e => e.id === a.loc)) { a.loc = null; a.niv = ""; }
  guardarLocal(); indexar();
}

/* ---------------------------------------------------------------------
   Códigos do fornecedor
   As caixas chegam com o código de barras do fornecedor (ex.: EAN), que não
   é o código do artigo. Na primeira leitura, o operador diz a que artigo
   corresponde e quantas unidades vale cada leitura (caixa de 50 → 50).
   Daí em diante, picar a caixa é o mesmo que picar o artigo.
   Grava-se primeiro no tablet (funciona sem rede) e envia-se em sincronizar().
   No Supabase: tabela codigos_fornecedor (todos associam; mudar/desligar só
   quem associou ou um gestor).
   --------------------------------------------------------------------- */
const codigosDoArtigo = c => (DB.codigos || []).filter(x => x.c === c);
function aplicarCodigo(op){      // aplica uma associação/desligação à cópia local
  DB.codigos = (DB.codigos || []).filter(x => chave(x.cb) !== chave(op.cb));
  if (op.op === "set") DB.codigos.push({ cb: op.cb, c: op.c, un: op.un });
}
/* Liga o código lido (txt) ao artigo a; un = unidades por leitura. Devolve a associação. */
function associarCodigo(txt, a, un){
  const cb = chave(txt);
  if (!cb) throw new Error("Código vazio.");
  if (cb.startsWith("#")) throw new Error("Os códigos começados por # são os comandos da pistola.");
  if (!/^[\x20-\x7E]+$/.test(cb)) throw new Error("O código só pode ter letras, números e símbolos simples.");
  const art = [...DB.artigos, ...(DB.inativos || [])].find(x => chave(x.c) === cb);
  if (art) throw new Error(`${cb} já é o código do artigo ${art.c}.`);
  if (!(un > 0) || un > 1e6) throw new Error("Indique quantas unidades vale cada leitura (1 se for uma unidade).");
  const op = { op: "set", cb, c: a.c, un };
  aplicarCodigo(op);
  if (D.modo === "supabase"){ COD_PEND.push(op); agendarEnvio(300); }
  guardarLocal(); indexar();
  return CODIGOS.get(cb);
}
async function desligarCodigo(cb){
  cb = chave(cb);
  if (D.modo === "supabase"){
    const porEnviar = COD_PEND.some(o => chave(o.cb) === cb);
    if (!porEnviar) precisaLigacao();
    const { data, error } = await D.sb.from("codigos_fornecedor").delete().eq("codigo_barras", cb).select("codigo_barras");
    if (error && !porEnviar) throw error;
    if (!error && !data.length && !porEnviar) throw new Error("Só quem associou este código, ou um gestor, o pode desligar.");
    COD_PEND = COD_PEND.filter(o => chave(o.cb) !== cb);
  }
  aplicarCodigo({ op: "del", cb }); guardarLocal(); indexar();
}
/* Envia a fila COD_PEND (chamado por sincronizar). Erro de rede: fica para a próxima. */
async function enviarCodigos(){
  while (COD_PEND.length){
    const op = COD_PEND[0];
    const r = op.op === "set"
      ? await D.sb.from("codigos_fornecedor").upsert({ codigo_barras: op.cb, artigo: op.c, unidades: op.un })
      : await D.sb.from("codigos_fornecedor").delete().eq("codigo_barras", op.cb);
    if (r.error){
      if (ehErroRede(r.error)) throw r.error;
      if (/PGRST205|42P01/.test(r.error.code)){ console.warn("Falta correr o schema.sql (tabela codigos_fornecedor)"); return; }   // fica guardado
      console.warn("codigos_fornecedor", r.error);
      toast(`O código ${op.cb} não ficou ligado a ${op.c}: ${r.error.message}`, true);
    }
    COD_PEND.shift(); LS.set(K("codpend"), COD_PEND);
  }
}

/* ---------------------------------------------------------------------
   Exportação (plano B): movimentos desde uma data
   --------------------------------------------------------------------- */
async function movimentosDesde(desde, incluirExcel){
  const locais = MOVS.filter(m => m.data >= desde && !m.anulado).map(m => ({ ...m, origem: "tablet" }));
  if (D.modo !== "supabase") return { lista: locais, aviso: null };
  try {
    const rows = await todas(() => {
      let q = D.sb.from("movimentos").select("client_id,tipo,subtipo,codigo,data,quantidade,referencia,cod_documento,observacoes,origem,criado_em")
        .gte("data", desde).eq("anulado", false).order("data").order("id");
      if (!incluirExcel) q = q.neq("origem", "excel");
      return q;
    });
    const vistos = new Set(rows.map(r => r.client_id));
    const lista = rows.map(r => ({ id: r.client_id, modo: r.tipo, tipo: r.subtipo, c: r.codigo, data: r.data, qt: +r.quantidade, ref: r.referencia || "",
      doc: r.cod_documento || "", obs: r.observacoes || "", origem: r.origem, ts: Date.parse(r.criado_em) }))
      .concat(locais.filter(m => !vistos.has(m.id)));
    return { lista, aviso: null };
  } catch (e){
    return { lista: locais, aviso: "Sem ligação ao Supabase: exportados só os movimentos feitos neste tablet." };
  }
}

/* ---------------------------------------------------------------------
   Gestão (só gestores; no Supabase as regras de segurança confirmam o perfil)
   --------------------------------------------------------------------- */
function precisaLigacao(){ if (D.modo === "supabase" && !D.online) throw new Error("Sem ligação ao Supabase. Tente de novo quando houver rede."); }

/* dados: { c, d, f, u, m, v, qi, di, loc, niv, obs, je, ativo } */
async function guardarArtigo(x, novo){
  if (!D.gestor) throw new Error("Só um gestor pode criar ou alterar artigos.");
  precisaLigacao();
  if (D.modo === "supabase"){
    const linha = { descricao: x.d, fornecedor: x.f || null, unidade: x.u || null, stock_minimo: x.m || 0, observacoes: x.obs || null,
      ativo: x.ativo !== false, ja_encomendado: !!x.je, localizacao_id: x.loc || null, nivel: x.niv || null };
    const r = novo
      ? await D.sb.from("artigos").insert({ codigo: x.c, qt_inicial: x.qi || 0, data_stock_inicial: x.di || hoje(), ...linha })
      : await D.sb.from("artigos").update(linha).eq("codigo", x.c);
    if (r.error) throw new Error(r.error.code === "23505" ? "Já existe um artigo com o código " + x.c : r.error.message);
    const r2 = await D.sb.from("artigos_custos").upsert({ codigo: x.c, valor_unit: x.v || 0 });
    if (r2.error) throw r2.error;
    delete ART_PEND[x.c]; LS.set(K("artpend"), ART_PEND);
    await carregarServidor();
    return;
  }
  DB.inativos = DB.inativos || [];
  let a = artigoPorCodigo(x.c);
  if (novo){ a = { c: x.c, s: x.qi || 0, qi: x.qi || 0, di: x.di || hoje(), ns: 0, qs: 0, cm: 0, rot: (x.qi || 0) > 0 ? "SEM SAÍDAS" : "", e: "" }; DB.artigos.push(a); }
  Object.assign(a, { d: x.d, f: x.f || "", u: x.u || "", m: x.m || 0, v: x.v || 0, loc: x.loc || null, niv: x.niv || "", obs: x.obs || "", je: !!x.je });
  DB.artigos = DB.artigos.filter(y => y !== a); DB.inativos = DB.inativos.filter(y => y !== a);
  (x.ativo === false ? DB.inativos : DB.artigos).push(a);
  DB.artigos.sort((p, q) => p.c.localeCompare(q.c));
  guardarLocal(); indexar();
}
async function marcarEncomendado(lista, valor){
  precisaLigacao();
  if (D.modo === "supabase"){
    const { error } = await D.sb.from("artigos").update({ ja_encomendado: valor }).in("codigo", lista.map(a => a.c));
    if (error) throw error;
  }
  lista.forEach(a => { a.je = valor; }); guardarLocal();
}
/* Indicadores que precisam dos movimentos todos */
async function lerIndicadores(){
  if (D.modo !== "supabase") return { ...(DB.kpi || {}), orfaos: DB.orfaos || [] };
  const d = new Date(); d.setDate(d.getDate() - 90);
  const d90 = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const conta = (tipo, sub) => D.sb.from("movimentos").select("id", { count: "exact", head: true }).eq("tipo", tipo).eq("subtipo", sub).gte("data", d90);
  const [dev, ace, ult, orf] = await Promise.all([conta("ENTRADA", "DEVOLUÇÃO"), conta("SAIDA", "ACERTO"),
    D.sb.from("movimentos").select("data").eq("tipo", "SAIDA").order("data", { ascending: false }).limit(1).maybeSingle(),
    D.sb.from("v_movimentos_orfaos").select("codigo,tipo,data,quantidade,referencia").order("data", { ascending: false }).limit(500)]);
  for (const r of [dev, ace, ult, orf]) if (r.error) throw r.error;
  return { dev90: dev.count, ace90: ace.count, ult_saida: ult.data?.data,
    orfaos: orf.data.map(m => ({ c: m.codigo, modo: m.tipo, data: m.data, qt: +m.quantidade, ref: m.referencia || "" })) };
}

/* ---------------------------------------------------------------------
   Encomendas por email (operadores e gestores)
   --------------------------------------------------------------------- */
const CAMPOS_FORN = ["email", "cc", "nif", "morada", "localidade", "telefone"];
/* dados: { email, cc, nif, morada, localidade, telefone } (só grava se algo mudou) */
async function guardarFornecedor(nome, dados){
  DB.fornecedores = DB.fornecedores || {};
  const atual = DB.fornecedores[nome] || {}, novo = Object.fromEntries(CAMPOS_FORN.map(k => [k, (dados[k] || "").trim()]));
  if (CAMPOS_FORN.every(k => (atual[k] || "") === novo[k])) return;
  if (D.modo === "supabase"){
    const linha = { nome, atualizado_em: new Date().toISOString() }; CAMPOS_FORN.forEach(k => { linha[k] = novo[k] || null; });
    const { error } = await D.sb.from("fornecedores").upsert(linha);
    if (error) throw new Error(/column/.test(error.message) ? "Falta correr o schema.sql novo no Supabase (dados do fornecedor)." : error.message);
  }
  DB.fornecedores[nome] = novo; guardarLocal();
}
/* Morada de entrega que aparece no PDF (definicoes.encomenda; só gestores alteram) */
async function guardarDefEnc(valor){
  if (D.modo === "supabase"){
    const { error } = await D.sb.from("definicoes").upsert({ chave: "encomenda", valor });
    if (error) throw error;
  }
  DB.defEnc = valor; guardarLocal();
}
const encDoServidor = e => ({ cid: e.client_id, numero: e.numero || "", estado: e.estado || "enviado", forn: e.fornecedor, email: e.email,
  porId: e.criado_por || "", por: e.criado_por_nome || "", envPor: e.enviado_por_nome || "",
  data: e.criado_em, enviado: e.enviado_em || "", prazo: e.prazo || "", ref: e.referencia || "", obs: e.observacoes || "", linhas: e.linhas, dpdf: e.dados_pdf || null,
  // receção fechada (sem ter chegado tudo): quando, por quem e porquê
  recFechada: e.rececao_fechada_em || "", recPor: e.rececao_fechada_por_nome || "", recMotivo: e.rececao_motivo || "" });
/* Pedidos antigos guardados no tablet não têm estado: eram todos enviados */
const pedEnviado = e => (e.estado || "enviado") === "enviado";
/* Quem pode marcar como enviado ou anular um pedido por confirmar: quem o criou ou um gestor (regra no Supabase).
   Vai pelo utilizador (id do login), não pelo tablet: quem fez o pedido pode marcá-lo em qualquer equipamento. */
const podeMexerPedido = e => D.gestor || D.modo !== "supabase" || (!!e.porId && e.porId === (D.sessao?.user?.id || D.uid));
/* Nome de quem está ligado (para os pedidos feitos na demonstração) */
const nomeLigado = () => D.nome || D.sessao?.user?.email || (D.gestor ? "Gestor" : "Operador");
const ERRO_SQL_PED = "Falta correr o schema.sql novo no Supabase (pedidos por confirmar).";
/* Colunas do pedido a partir das linhas [{ a, qt }] e de extra { prazo, ref, obs, dpdf } */
function colunasPedido(email, linhas, extra){
  return { email: email || null, linhas: linhas.map(l => ({ codigo: l.a.c, descricao: l.a.d, unidade: l.a.u || "", quantidade: l.qt })),
    prazo: extra.prazo || null, referencia: extra.ref || null, observacoes: extra.obs || null, dados_pdf: extra.dpdf || null };
}
/* Põe no registo local (reg) o que veio do servidor, mantendo o mesmo objeto (a janela aberta aponta para ele) */
/* Atualiza um pedido em memória: o objeto dado e qualquer outra cópia do mesmo pedido (mesmo client_id).
   A lista DB.encomendas é lida de novo a cada sincronização, e a janela da encomenda (ENC.pedido) pode
   ainda ter a cópia antiga: sem isto, um pedido marcado como enviado na janela continuava "por confirmar"
   na lista, e carregar lá em Enviado dava erro (no servidor já estava enviado). */
function atualizarReg(reg, novo){
  Object.assign(reg, novo);
  for (const e of DB.encomendas || []) if (e !== reg && reg.cid && e.cid === reg.cid) Object.assign(e, novo);
  guardarLocal(); return reg;
}
/* Tira um pedido (e as suas cópias) da lista do tablet: foi anulado */
function tirarPedidoLocal(reg){
  DB.encomendas = (DB.encomendas || []).filter(e => e !== reg && (!reg.cid || e.cid !== reg.cid)); reg.estado = "anulado"; guardarLocal();
}
/* O servidor não mexeu no pedido (0 linhas): vê como ele está lá agora, põe a cópia do tablet em dia
   e devolve-o; null = já não existe (alguém o anulou) */
async function pedidoNoServidor(reg){
  const { data, error } = await D.sb.from("encomendas").select("*").eq("client_id", reg.cid).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data){ tirarPedidoLocal(reg); return null; }
  return atualizarReg(reg, encDoServidor(data));
}
const soQuemFez = (reg, acao) => `Só quem fez o pedido Nº ${reg.numero}${reg.por ? ` (${reg.por})` : ""} ou um gestor o pode ${acao}.`;
/* Cria o pedido "por confirmar" e devolve-o com o número (gerado no Supabase; na demonstração, aqui).
   linhas: [{ a, qt }]   extra: { prazo, ref, obs, dpdf }
   Só conta como pedido depois de confirmarPedido(). Não marca os artigos como encomendados. */
async function criarPedido(forn, email, linhas, extra = {}){
  precisaLigacao();
  const col = colunasPedido(email, linhas, extra);
  let reg;
  if (D.modo === "supabase"){
    const { data, error } = await D.sb.from("encomendas").insert({ client_id: uid(), fornecedor: forn, estado: "pendente", ...col }).select("*").single();
    if (error) throw new Error(/column|estado/.test(error.message) ? ERRO_SQL_PED : error.message);
    reg = encDoServidor(data);
  } else {
    const d = new Date(), pref = `A${d.getFullYear()}${pad2(d.getMonth() + 1)}`;
    const n = Math.max(0, ...(DB.encomendas || []).filter(e => (e.numero || "").startsWith(pref)).map(e => +e.numero.slice(7) || 0)) + 1;
    reg = encDoServidor({ client_id: uid(), numero: pref + String(n).padStart(3, "0"), estado: "pendente", fornecedor: forn, criado_em: d.toISOString(),
      criado_por_nome: nomeLigado(), ...col });
  }
  DB.encomendas = [reg, ...(DB.encomendas || [])].slice(0, 300); guardarLocal();
  return reg;
}
/* Muda um pedido ainda por confirmar (linhas, email, prazo…), mantendo o número */
async function alterarPedido(reg, email, linhas, extra = {}){
  precisaLigacao();
  const col = colunasPedido(email, linhas, extra);
  if (D.modo !== "supabase") return atualizarReg(reg, encDoServidor({ client_id: reg.cid, numero: reg.numero, estado: "pendente", fornecedor: reg.forn, criado_em: reg.data,
    criado_por_nome: reg.por, ...col }));
  const { data, error } = await D.sb.from("encomendas").update(col).eq("client_id", reg.cid).select("*");
  if (error) throw new Error(error.message);
  if (!data.length){
    const agora = await pedidoNoServidor(reg);
    if (!agora) throw new Error(`O pedido Nº ${reg.numero} já tinha sido anulado.`);
    if (pedEnviado(agora)) throw new Error(`O pedido Nº ${reg.numero} já foi marcado como enviado${agora.envPor ? ` (por ${agora.envPor})` : ""}: já não se pode mudar.`);
    throw new Error(soQuemFez(agora, "mudar"));
  }
  return atualizarReg(reg, encDoServidor(data[0]));
}
/* Confirma que o pedido foi enviado ao fornecedor: a partir daqui conta e fica fechado.
   Devolve "ja" se no servidor já estava marcado como enviado (ex.: noutro ecrã ou equipamento). */
async function confirmarPedido(reg){
  precisaLigacao();
  if (D.modo !== "supabase") return atualizarReg(reg, { estado: "enviado", enviado: new Date().toISOString(), envPor: nomeLigado() });
  const { data, error } = await D.sb.from("encomendas").update({ estado: "enviado" }).eq("client_id", reg.cid).select("*");
  if (error) throw new Error(/column|estado/.test(error.message) ? ERRO_SQL_PED : error.message);
  if (!data.length){
    const agora = await pedidoNoServidor(reg);
    if (!agora) throw new Error(`O pedido Nº ${reg.numero} já tinha sido anulado.`);
    if (pedEnviado(agora)) return "ja";
    throw new Error(soQuemFez(agora, "marcar como enviado"));
  }
  return atualizarReg(reg, encDoServidor(data[0]));
}
/* Anula um pedido que não chegou a ser enviado: é apagado (não fica registado) */
async function anularPedido(reg){
  precisaLigacao();
  if (D.modo === "supabase"){
    const { data, error } = await D.sb.from("encomendas").delete().eq("client_id", reg.cid).eq("estado", "pendente").select("client_id");
    if (error) throw new Error(error.message);
    if (!data.length){
      const agora = await pedidoNoServidor(reg);
      if (!agora) return;   // já alguém o tinha anulado: fica tirado da lista
      if (pedEnviado(agora)) throw new Error(`O pedido Nº ${reg.numero} já foi marcado como enviado${agora.envPor ? ` (por ${agora.envPor})` : ""}: já não se pode anular.`);
      throw new Error(soQuemFez(agora, "anular"));
    }
  }
  tirarPedidoLocal(reg);
}
function ultimaEncomenda(codigo){
  for (const e of DB.encomendas || []){ if (!pedEnviado(e)) continue; const l = e.linhas.find(x => x.codigo === codigo); if (l) return { data: e.data, qt: l.quantidade, numero: e.numero }; }
  return null;
}

/* ---------------------------------------------------------------------
   Receção contra a encomenda (separador Receção só de leitura; ecrã em js/rececao.js)
   As entradas dão-se no Picar com um pedido escolhido no campo «Pedido» (pedidoAtivo()
   em app.js): as dos artigos do pedido ficam ligadas a ele (movimentos.encomenda) e
   vão pela fila do tablet como as outras (funcionam sem rede). Um artigo que não está
   no pedido entra como entrada normal, com a nota «Chegou com o pedido … (fora do pedido)».
   RECEBIDO: nº do pedido → Map(código → quantidade já recebida), lido das entradas
   ligadas ao pedido no servidor. A isso somam-se as entradas deste tablet que o
   servidor ainda não tinha quando se leu (comparadas pelo client_id, para nunca
   contarem a dobrar). No modo demonstração, só os movimentos do tablet.
   --------------------------------------------------------------------- */
let RECEBIDO = new Map();
const RECEBIDO_IDS = new Map();      // nº do pedido → Set(client_id) das entradas que vieram do servidor
let RECEBIDO_ULT = new Map();        // nº do pedido → data (AAAA-MM-DD) da última entrada (para a lista dos recebidos)
const ERRO_SQL_REC = "Falta correr o schema.sql novo no Supabase (receção das encomendas).";
/* Lê o que já chegou. numeros: só destes pedidos (omitido = todos os pedidos enviados) */
async function lerRecebido(numeros){
  if (D.modo !== "supabase"){
    RECEBIDO = new Map(); RECEBIDO_ULT = new Map();
    for (const m of MOVS) if (m.enc && m.modo === "ENTRADA" && !m.anulado){
      const r = RECEBIDO.get(m.enc) || new Map(); r.set(m.c, (r.get(m.c) || 0) + m.qt); RECEBIDO.set(m.enc, r);
      if ((m.data || "") > (RECEBIDO_ULT.get(m.enc) || "")) RECEBIDO_ULT.set(m.enc, m.data);
    }
    return RECEBIDO;
  }
  numeros = numeros || (DB.encomendas || []).filter(e => pedEnviado(e) && e.numero).map(e => e.numero);
  if (!numeros.length) return RECEBIDO;
  let rows;
  try {
    rows = await todas(() => D.sb.from("movimentos").select("id,client_id,codigo,quantidade,encomenda,data")
      .in("encomenda", numeros).eq("tipo", "ENTRADA").eq("anulado", false).order("id"));
  } catch (error){ throw new Error(/encomenda/.test(error.message || "") ? ERRO_SQL_REC : error.message || String(error)); }
  numeros.forEach(n => { RECEBIDO.set(n, new Map()); RECEBIDO_IDS.set(n, new Set()); RECEBIDO_ULT.delete(n); });
  for (const x of rows){
    const r = RECEBIDO.get(x.encomenda); r.set(x.codigo, (r.get(x.codigo) || 0) + +x.quantidade); RECEBIDO_IDS.get(x.encomenda).add(x.client_id);
    if ((x.data || "") > (RECEBIDO_ULT.get(x.encomenda) || "")) RECEBIDO_ULT.set(x.encomenda, x.data);
  }
  return RECEBIDO;
}
/* Data da última entrada de um pedido (servidor + entradas deste tablet ainda não enviadas); "" se nada chegou */
function ultimaRececao(e){
  let d = RECEBIDO_ULT.get(e.numero) || "";
  for (const m of MOVS) if (m.enc === e.numero && m.modo === "ENTRADA" && !m.anulado && (m.data || "") > d) d = m.data;
  return d;
}
/* Quanto já chegou de um artigo de um pedido: servidor + entradas deste tablet que o servidor ainda não tinha */
function recebidoDe(e, codigo){
  let r = RECEBIDO.get(e.numero)?.get(codigo) || 0;
  if (D.modo !== "supabase") return r;
  const ids = RECEBIDO_IDS.get(e.numero);
  for (const m of MOVS) if (m.enc === e.numero && m.c === codigo && m.modo === "ENTRADA" && !m.anulado && !ids?.has(m.id)) r += m.qt;
  return r;
}
/* Estado da receção de um pedido enviado: "fechada" | "recebido" | "parcial" | "por receber" */
function estadoRececao(e){
  if (!pedEnviado(e) || !e.numero) return "";
  if (e.recFechada) return "fechada";
  const n = e.linhas.filter(l => recebidoDe(e, l.codigo) >= +l.quantidade - 1e-9).length;
  return n === e.linhas.length ? "recebido" : e.linhas.some(l => recebidoDe(e, l.codigo) > 0) ? "parcial" : "por receber";
}
/* Observação das entradas do Picar feitas com um pedido escolhido */
const obsPedido = (numero, fora) => fora ? `Chegou com o pedido ${numero} (fora do pedido)` : `Receção do pedido ${numero}`;
/* Entradas de um pedido, para a Receção: as ligadas a ele e as que chegaram com ele mas não estão no pedido
   (pela observação). Mais as deste tablet ainda por enviar. → [{ id, data, c, d, qt, ref, fora, local }] */
async function entradasDoPedido(e){
  const fora = obsPedido(e.numero, true), nome = c => artigoPorCodigo(c)?.d || "";
  const doTablet = m => m.modo === "ENTRADA" && !m.anulado && (m.enc === e.numero || m.obs === fora);
  const conv = (m, local) => ({ id: m.id, data: m.data, c: m.c, d: m.d || nome(m.c), qt: m.qt, ref: m.ref || "", fora: m.enc !== e.numero, local });
  let l = [];
  if (D.modo === "supabase"){
    const col = "client_id,codigo,data,quantidade,referencia,observacoes,encomenda";
    const [a, b] = await Promise.all([
      D.sb.from("movimentos").select(col).eq("encomenda", e.numero).eq("tipo", "ENTRADA").eq("anulado", false).order("id"),
      D.sb.from("movimentos").select(col).eq("observacoes", fora).eq("tipo", "ENTRADA").eq("anulado", false).order("id")]);
    if (a.error || b.error) throw new Error((a.error || b.error).message);
    l = [...a.data, ...b.data].map(r => conv({ id: r.client_id, modo: "ENTRADA", c: r.codigo, data: r.data, qt: +r.quantidade, ref: r.referencia, enc: r.encomenda }, false));
    const ids = new Set(l.map(x => x.id));
    for (const m of MOVS) if (doTablet(m) && !ids.has(m.id)) l.push(conv(m, true));
  } else for (const m of MOVS) if (doTablet(m)) l.push(conv(m, false));
  return l.sort((x, y) => (y.data || "").localeCompare(x.data || ""));
}
/* Fecha a receção de um pedido (o resto já não vem) ou reabre-a (reabrir = true). Só gestores. */
async function fecharRececao(e, motivo, reabrir = false){
  if (!D.gestor) throw new Error("Só um gestor faz a receção das encomendas.");
  precisaLigacao();
  if (!reabrir && !motivo) throw new Error("Indique o motivo.");
  if (D.modo === "supabase"){
    const { data, error } = await D.sb.rpc("fechar_rececao", { p_numero: e.numero, p_motivo: motivo || null, p_reabrir: reabrir });
    if (error) throw new Error(/PGRST202|42883/.test(error.code) ? ERRO_SQL_REC : error.message);
    return atualizarReg(e, encDoServidor(data));
  }
  return atualizarReg(e, reabrir ? { recFechada: "", recPor: "", recMotivo: "" } : { recFechada: new Date().toISOString(), recPor: nomeLigado(), recMotivo: motivo });
}

/* ---------------------------------------------------------------------
   Movimentos: procura, correção e anulação pelo gestor (com histórico)
   No Supabase as regras (RLS + triggers) garantem que só gestores corrigem,
   que há motivo e que tudo fica em movimentos_historico.
   No modo demonstração aplica-se aos movimentos guardados no tablet.
   --------------------------------------------------------------------- */
const COLS_MOV = "id,client_id,tipo,subtipo,codigo,data,quantidade,referencia,cod_documento,observacoes,origem,dispositivo,criado_em,anulado,anulado_motivo,alterado_em,alterado_motivo";
const movDoServidor = r => ({ id: r.client_id, sid: r.id, modo: r.tipo, tipo: r.subtipo, c: r.codigo, data: r.data, qt: +r.quantidade, ref: r.referencia || "",
  doc: r.cod_documento || "", obs: r.observacoes || "", origem: r.origem, disp: r.dispositivo || "", ts: Date.parse(r.criado_em),
  anulado: r.anulado, anuladoMotivo: r.anulado_motivo || "", alteradoEm: r.alterado_em, alteradoMotivo: r.alterado_motivo || "",
  ...(r.encomenda ? { enc: r.encomenda } : {}) });

/* f = { de, ate, q, tipo }  →  { lista, aviso }  (os do tablet ainda por enviar entram sempre) */
async function procurarMovimentos(f){
  const dentro = m => m.data >= f.de && m.data <= f.ate && (!f.tipo || m.modo === f.tipo);
  const locais = MOVS.filter(dentro).map(m => ({ ...m, origem: "tablet", local: true }));
  if (D.modo !== "supabase") return { lista: locais, aviso: null };
  try {
    let q = D.sb.from("movimentos").select(COLS_MOV).gte("data", f.de).lte("data", f.ate).order("data", { ascending: false }).order("id", { ascending: false }).limit(2000);
    if (f.tipo) q = q.eq("tipo", f.tipo);
    const t = (f.q || "").replace(/[,()*"\\]/g, " ").trim();
    if (t){      // procura no código, na guia/obra e nas observações; a descrição procura-se nos artigos
      const cods = filtrar(t).slice(0, 80).map(a => '"' + a.c.replace(/"/g, "") + '"');
      q = q.or([`codigo.ilike.*${t}*`, `referencia.ilike.*${t}*`, `observacoes.ilike.*${t}*`, ...(cods.length ? [`codigo.in.(${cods.join(",")})`] : [])].join(","));
    }
    const { data, error } = await q; if (error) throw error;
    const vistos = new Set(data.map(r => r.client_id)), loc = new Map(MOVS.map(m => [m.id, m]));
    const lista = data.map(r => { const m = movDoServidor(r), l = loc.get(m.id); if (l){ m.local = true; m.enviadoEm = l.enviadoEm; m.erro = l.erro; } return m; })
      .concat(locais.filter(m => !vistos.has(m.id)));
    return { lista, aviso: data.length >= 2000 ? "Mostrados os 2000 mais recentes: reduza o intervalo de datas." : null };
  } catch (e){
    console.warn(e); return { lista: locais, aviso: "Sem ligação ao Supabase: só os movimentos deste tablet." };
  }
}
/* campos: { modo, tipo, c, data, qt, ref, obs } */
/* Uma saída nunca pode ser maior do que o stock (regra também no Supabase: movimentos_stock_suficiente).
   sem: movimento que está a ser corrigido (não conta para o stock disponível). */
function stockParaSaida(codigo, sem){
  const a = artigoPorCodigo(codigo); if (!a) return 0;
  let s = stockEstimado(a);
  if (sem && !sem.anulado && sem.c === codigo) s += sem.modo === "SAIDA" ? sem.qt : -sem.qt;
  return s;
}
const saidaExcede = (codigo, qt, sem) => qt > stockParaSaida(codigo, sem) + 1e-9;
function validarSaida(codigo, qt, sem){
  if (saidaExcede(codigo, qt, sem))
    throw new Error(`Stock insuficiente de ${codigo}: há ${fmt(stockParaSaida(codigo, sem))}, a saída é de ${fmt(qt)}. Uma saída não pode ser maior do que o stock.`);
}

async function corrigirMovimento(m, campos, motivo){
  if (!D.gestor) throw new Error("Só um gestor pode corrigir movimentos.");
  if (!motivo) throw new Error("Indique o motivo da correção.");
  if (!artigoPorCodigo(campos.c)) throw new Error("Código inexistente: " + campos.c);
  if (campos.modo === "SAIDA" && !m.anulado) validarSaida(campos.c, campos.qt, m);
  if (D.modo === "supabase"){
    precisaLigacao();
    if (!m.sid) throw new Error("Este movimento ainda não foi enviado: anule-o e registe de novo.");
    const { data, error } = await D.sb.from("movimentos").update({ tipo: campos.modo, subtipo: campos.tipo, codigo: campos.c, data: campos.data,
      quantidade: campos.qt, referencia: campos.ref || null, observacoes: campos.obs || null, alterado_motivo: motivo }).eq("id", m.sid).select("id");
    if (error) throw new Error(/motivo/.test(error.message) ? "Indique o motivo da correção." : error.message);
    if (!data.length) throw new Error("Sem permissão para corrigir (perfil de gestor?).");
    const l = MOVS.find(x => x.id === m.id); if (l){ Object.assign(l, campos); guardarMovs(); }
    await carregarServidor();
    return;
  }
  const l = MOVS.find(x => x.id === m.id); if (!l) throw new Error("Movimento não encontrado");
  (l.hist = l.hist || []).push({ acao: "CORRIGIR", antes: { ...l, hist: undefined }, motivo, em: new Date().toISOString() });
  Object.assign(l, campos, { alteradoEm: new Date().toISOString(), alteradoMotivo: motivo }); guardarMovs();
}
async function anularMovimentoGestor(m, motivo, repor = false){
  if (!D.gestor) throw new Error("Só um gestor pode anular movimentos.");
  if (!motivo) throw new Error("Indique o motivo.");
  if (repor && m.modo === "SAIDA") validarSaida(m.c, m.qt);      // voltar a contar uma saída anulada
  if (D.modo === "supabase"){
    precisaLigacao();
    if (!m.sid) throw new Error("Este movimento ainda não foi enviado: use Anular na lista.");
    const { data, error } = await D.sb.from("movimentos").update({ anulado: !repor, anulado_motivo: repor ? null : motivo, alterado_motivo: motivo }).eq("id", m.sid).select("id");
    if (error) throw error;
    if (!data.length) throw new Error("Sem permissão para anular (perfil de gestor?).");
    const l = MOVS.find(x => x.id === m.id); if (l){ l.anulado = !repor; guardarMovs(); }
    await carregarServidor();
    return;
  }
  const l = MOVS.find(x => x.id === m.id); if (!l) throw new Error("Movimento não encontrado");
  (l.hist = l.hist || []).push({ acao: repor ? "REPOR" : "ANULAR", motivo, em: new Date().toISOString() });
  Object.assign(l, { anulado: !repor, anuladoMotivo: repor ? "" : motivo, alteradoEm: new Date().toISOString(), alteradoMotivo: motivo }); guardarMovs();
}
async function historicoMovimento(m){
  if (D.modo !== "supabase") return (MOVS.find(x => x.id === m.id)?.hist || []).slice().reverse();
  if (!m.sid) return [];
  const { data, error } = await D.sb.from("movimentos_historico").select("acao,antes,depois,motivo,feito_em").eq("movimento_id", m.sid).order("id", { ascending: false });
  if (error) throw error;
  return data.map(h => ({ acao: h.acao, motivo: h.motivo, em: h.feito_em,
    antes: h.antes && movDoServidor(h.antes), depois: h.depois && movDoServidor(h.depois) }));
}

/* ---------------------------------------------------------------------
   Contagens de inventário (ecrã Inventário: js/inventario.js)
   Conta-se uma estante (ou artigos à escolha) e um gestor aprova os acertos.
   INV  contagem em curso NESTE tablet (fica guardada se a app fechar):
        { cid, zona (id do elemento do mapa ou ""), zonaCod, inicio, linhas: [{ c, qt, em }] }
        (em = quando o artigo foi contado: o stock do sistema compara-se a essa hora)
   DB.contagens  as já enviadas (as 100 mais recentes):
        [{ id, cid, numero, zona, estado, por, data, linhas: [{ c, contado, sistema, acertado }],
           fechadoPor, fechadoEm, motivo }]   estado: por_aprovar | aprovada | rejeitada
   No Supabase: tabela contagens; o stock do sistema é calculado lá (trigger
   contagens_criar) e a aprovação é a função fechar_contagem (só gestores),
   que cria os movimentos de ACERTO.
   --------------------------------------------------------------------- */
let INV;          // undefined = ainda não lido do tablet; null = nenhuma contagem em curso
function lerINV(){ if (INV === undefined) INV = LS.get(K("inv"), null); return INV; }
function guardarINV(){ LS.set(K("inv"), INV); }
const contDoServidor = c => ({ id: c.id, cid: c.client_id, numero: c.numero, zona: c.zona || "", estado: c.estado, por: c.criado_por_nome || "",
  data: c.criado_em, inicio: c.iniciado_em, fechadoPor: c.fechado_por_nome || "", fechadoEm: c.fechado_em || "", motivo: c.motivo || "",
  linhas: (c.linhas || []).map(l => ({ c: l.codigo, contado: +l.contado, sistema: +l.sistema, acertado: !!l.acertado })) });
const ERRO_SQL_INV = "Falta correr o schema.sql novo no Supabase (contagens de inventário).";

async function lerContagens(){
  if (D.modo !== "supabase") return DB.contagens || [];
  const { data, error } = await D.sb.from("contagens").select("*").order("criado_em", { ascending: false }).limit(100);
  if (error) throw new Error(/PGRST205|42P01/.test(error.code) ? ERRO_SQL_INV : error.message);
  DB.contagens = data.map(contDoServidor); LS.set(K("db"), DB);
  return DB.contagens;
}
/* Envia a contagem em curso para aprovação. Antes, envia os movimentos deste tablet que ainda
   estejam por enviar (senão o stock do sistema ainda não os inclui e apareciam diferenças falsas). */
async function enviarContagem(inv){
  precisaLigacao();
  if (!inv.linhas.length) throw new Error("Ainda não contou nenhum artigo.");
  let reg;
  if (D.modo === "supabase"){
    if (porEnviar().length) await sincronizar();
    if (porEnviar().length) throw new Error("Há movimentos deste tablet por enviar. Envie-os primeiro (toque no estado da ligação, no topo).");
    const linha = { client_id: inv.cid, zona: inv.zonaCod || null, iniciado_em: new Date(inv.inicio).toISOString(),
      linhas: inv.linhas.map(l => ({ codigo: l.c, contado: l.qt, contado_em: new Date(l.em).toISOString() })) };
    let { data, error } = await D.sb.from("contagens").insert(linha).select("*").single();
    if (error && error.code === "23505" && /client_id/.test(error.message)){    // já tinha chegado (resposta perdida): lê-a
      ({ data, error } = await D.sb.from("contagens").select("*").eq("client_id", inv.cid).single());
    }
    if (error) throw new Error(/PGRST205|42P01/.test(error.code) ? ERRO_SQL_INV : error.message);
    reg = contDoServidor(data);
  } else {
    // demonstração: stock "do sistema" à hora de cada contagem = stock agora menos os movimentos feitos depois
    const d = new Date(), pref = `I${d.getFullYear()}${pad2(d.getMonth() + 1)}`;
    const n = Math.max(0, ...(DB.contagens || []).filter(c => c.numero.startsWith(pref)).map(c => +c.numero.slice(7) || 0)) + 1;
    const sistema = l => { const a = artigoPorCodigo(l.c); let s = a ? stockEstimado(a) : 0;
      for (const m of MOVS) if (m.c === l.c && !m.anulado && m.ts > l.em) s -= m.modo === "ENTRADA" ? m.qt : -m.qt; return s; };
    reg = { id: Date.now(), cid: inv.cid, numero: pref + String(n).padStart(3, "0"), zona: inv.zonaCod || "", estado: "por_aprovar", por: nomeLigado(),
      data: d.toISOString(), inicio: new Date(inv.inicio).toISOString(), fechadoPor: "", fechadoEm: "", motivo: "",
      linhas: inv.linhas.map(l => ({ c: l.c, contado: l.qt, sistema: sistema(l), acertado: false })) };
  }
  DB.contagens = [reg, ...(DB.contagens || []).filter(c => c.cid !== reg.cid)].slice(0, 100);
  INV = null; guardarINV(); LS.set(K("db"), DB);
  return reg;
}
/* Aprova (acerta os artigos em codigos) ou rejeita (com motivo) uma contagem por aprovar. Só gestores. */
async function fecharContagem(cont, aprovar, codigos, motivo){
  if (!D.gestor) throw new Error("Só um gestor aprova contagens de inventário.");
  precisaLigacao();
  if (!aprovar && !motivo) throw new Error("Indique o motivo da rejeição.");
  let reg;
  if (D.modo === "supabase"){
    const { data, error } = await D.sb.rpc("fechar_contagem", { p_id: cont.id, p_aprovar: aprovar, p_codigos: codigos, p_motivo: motivo || null });
    if (error) throw new Error(/PGRST202|42883/.test(error.code) ? ERRO_SQL_INV : error.message);
    reg = contDoServidor(data);
    DB.contagens = (DB.contagens || []).map(c => c.id === reg.id ? reg : c);
    await carregarServidor();             // o stock mudou (e carregarServidor refaz o DB: repõe as contagens)
    DB.contagens = (DB.contagens || []).map(c => c.id === reg.id ? reg : c);
  } else {
    reg = cont;
    for (const l of reg.linhas){
      const dif = l.contado - l.sistema;
      if (!aprovar || !dif || !codigos.includes(l.c)) continue;
      const a = artigoPorCodigo(l.c);
      novoMovimento({ modo: dif > 0 ? "ENTRADA" : "SAIDA", c: l.c, d: a?.d || "", data: hoje(), qt: Math.abs(dif), ref: "Inventário " + reg.numero,
        tipo: "ACERTO", obs: `Contado ${fmt(l.contado)}, sistema ${fmt(l.sistema)}` });
      l.acertado = true;
    }
    Object.assign(reg, { estado: aprovar ? "aprovada" : "rejeitada", fechadoPor: nomeLigado(), fechadoEm: new Date().toISOString(), motivo: motivo || "" });
  }
  LS.set(K("db"), DB);
  return reg;
}
