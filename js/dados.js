"use strict";
/* =====================================================================
   Camada de dados
   - Modo DEMO: tudo guardado no tablet (dados fictícios ou Excel carregado).
   - Modo SUPABASE: a base de dados é o Supabase. O tablet guarda uma cópia
     (para continuar a funcionar sem rede) e uma fila de movimentos por enviar.
   ===================================================================== */
const D = {
  cfg: Object.assign({ url: "", chave: "", dispositivo: "tablet" }, window.CONFIG
    ? { url: CONFIG.SUPABASE_URL, chave: CONFIG.SUPABASE_ANON_KEY } : {}, LS.get("sy_cfg", {})),
  sb: null, sessao: null, modo: "demo",
  online: navigator.onLine, aEnviar: false, erroRede: null, ultimaSinc: null,
  aoMudar: () => {}
};
let DB, LAYOUT, MOVS, ART_PEND;     // cópia local
let INDICE = new Map(), POR_ID = new Map();

const K = n => `sy_${D.modo}_${n}`;
function guardarLocal(){ LS.set(K("db"), DB); LS.set(K("layout"), LAYOUT); LS.set(K("movs"), MOVS); LS.set(K("artpend"), ART_PEND); }
function guardarMovs(){ LS.set(K("movs"), MOVS); }

function indexar(){
  INDICE = new Map(); POR_ID = new Map();
  for (const a of DB.artigos){ const k = chave(a.c); if (!INDICE.has(k)) INDICE.set(k, []); INDICE.get(k).push(a); }
  for (const e of LAYOUT.elementos) POR_ID.set(e.id, e);
}
const artigoPorCodigo = c => DB.artigos.find(a => a.c === c);
const elemento = id => POR_ID.get(id);

/* Stock = valor do Excel/servidor no momento da última leitura + movimentos deste tablet
   que ainda não estavam incluídos nessa leitura. */
function stockEstimado(a){
  let s = a.s || 0; const desde = DB.geradoEm || 0;
  for (const m of MOVS) if (m.c === a.c && (!m.enviadoEm || m.enviadoEm > desde))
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
      D.sessao = data.session;
      D.sb.auth.onAuthStateChange((_ev, s) => { D.sessao = s; });
    } catch (e){ console.error(e); D.sb = null; }
  }
  D.modo = D.sb && D.sessao ? "supabase" : "demo";
  DB = LS.get(K("db"), null); LAYOUT = LS.get(K("layout"), null);
  MOVS = LS.get(K("movs"), []); ART_PEND = LS.get(K("artpend"), {});
  if (D.modo === "demo" && (!DB || (window.DADOS_DEMO && DB.origem !== "demo-real"))){ const d = dadosDemo(); DB = d.db; LAYOUT = d.layout; MOVS = []; guardarLocal(); }
  DB = DB || { artigos: [], obras: [], geradoEm: 0 };
  LAYOUT = LAYOUT || { armazem: { largura: 40, profundidade: 25 }, elementos: [] };
  indexar();
}
function repor_demo(){ const d = dadosDemo(); DB = d.db; LAYOUT = d.layout; MOVS = []; ART_PEND = {}; guardarLocal(); indexar(); }

async function entrar(email, pass){
  if (!D.sb) throw new Error("Supabase não configurado");
  const { error } = await D.sb.auth.signInWithPassword({ email, password: pass });
  if (error) throw error;
}
async function sair(){ if (D.sb) await D.sb.auth.signOut(); }

/* ---------------------------------------------------------------------
   Movimentos
   --------------------------------------------------------------------- */
function novoMovimento(m){
  m.id = uid(); m.ts = Date.now(); m.enviadoEm = null; m.erro = null;
  MOVS.push(m);
  if (MOVS.length > 3000){ const enviados = MOVS.filter(x => x.enviadoEm); MOVS = MOVS.filter(x => !x.enviadoEm).concat(enviados.slice(-2000)).sort((a, b) => a.ts - b.ts); }
  guardarMovs(); agendarEnvio();
  return m;
}
async function anularMovimento(id){
  const m = MOVS.find(x => x.id === id); if (!m) return;
  if (D.modo === "supabase" && m.enviadoEm){
    const { data, error } = await D.sb.from("movimentos").delete().eq("client_id", m.id).select("id");
    if (error) throw error;
    if (!data.length) throw new Error("Já não é possível anular (só nos 15 min seguintes). Faça um movimento contrário.");
  }
  MOVS = MOVS.filter(x => x.id !== id); guardarMovs();
  if (D.modo === "supabase" && m.enviadoEm) carregarServidor().catch(() => {});
}
const porEnviar = () => D.modo === "supabase" ? MOVS.filter(m => !m.enviadoEm) : [];
const linhaServidor = m => ({
  client_id: m.id, tipo: m.modo, subtipo: m.tipo, codigo: m.c, data: m.data, quantidade: m.qt,
  referencia: m.ref || null, observacoes: m.obs || null, origem: "tablet", dispositivo: D.cfg.dispositivo || null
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
  const [stock, elementos, defs, obras] = await Promise.all([
    todas(() => D.sb.from("v_stock").select("codigo,descricao,fornecedor,localizacao_id,nivel,unidade,stock_minimo,valor_unit,stock_atual,estado,ativo").order("codigo")),
    todas(() => D.sb.from("armazem_elementos").select("*").order("codigo")),
    D.sb.from("definicoes").select("valor").eq("chave", "armazem").maybeSingle(),
    D.sb.from("movimentos").select("referencia").eq("tipo", "SAIDA").not("referencia", "is", null).order("id", { ascending: false }).limit(400)
  ]);
  if (defs.error) throw defs.error;
  DB = {
    artigos: stock.filter(a => a.ativo !== false).map(a => {
      const p = ART_PEND[a.codigo] || {};
      return { c: a.codigo, d: a.descricao, f: a.fornecedor || "", loc: p.localizacao_id !== undefined ? p.localizacao_id : a.localizacao_id,
        niv: p.nivel !== undefined ? p.nivel : (a.nivel || ""), u: a.unidade || "", m: +a.stock_minimo || 0, v: +a.valor_unit || 0, s: +a.stock_atual || 0, e: a.estado };
    }),
    obras: [...new Set((obras.data || []).map(o => o.referencia))].slice(0, 40),
    geradoEm: t0, origem: "supabase"
  };
  if (!LAYOUT._sujo) LAYOUT = { armazem: defs.data?.valor || { largura: 40, profundidade: 25 }, elementos };
  guardarLocal(); indexar();
}

/* ---------------------------------------------------------------------
   Localização dos artigos e layout
   --------------------------------------------------------------------- */
function definirLocalizacao(a, elId, nivel){
  a.loc = elId || null; a.niv = nivel || "";
  if (D.modo === "supabase"){ ART_PEND[a.c] = { localizacao_id: a.loc, nivel: a.niv || null }; agendarEnvio(300); }
  guardarLocal();
}
async function guardarLayout(){
  const els = LAYOUT.elementos.map(({ id, codigo, tipo, rotulo, x, y, largura, profundidade, rotacao, niveis, cor }) =>
    ({ id, codigo, tipo, rotulo: rotulo || null, x, y, largura, profundidade, rotacao: rotacao || 0, niveis: niveis || null, cor: cor || null }));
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
   Exportação (plano B): movimentos desde uma data
   --------------------------------------------------------------------- */
async function movimentosDesde(desde, incluirExcel){
  const locais = MOVS.filter(m => m.data >= desde).map(m => ({ ...m, origem: "tablet" }));
  if (D.modo !== "supabase") return { lista: locais, aviso: null };
  try {
    const rows = await todas(() => {
      let q = D.sb.from("movimentos").select("client_id,tipo,subtipo,codigo,data,quantidade,referencia,cod_documento,observacoes,origem,criado_em").gte("data", desde).order("data").order("id");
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
