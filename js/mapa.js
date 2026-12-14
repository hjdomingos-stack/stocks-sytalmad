"use strict";
/* =====================================================================
   Mapa 2D do armazém (medidas em metros)
   - Ver: arrastar para mover, pinça/roda para zoom, tocar num elemento
     para ver os artigos; picar um artigo mostra onde está.
   - Atribuir: escolhe-se uma estante/nível e picam-se os artigos.
   - Editar: acrescentar, mover, redimensionar, duplicar e apagar elementos.
   ===================================================================== */
const TIPOS_EL = {
  estante: { nome: "Estante", fill: "#cdd6e0", stroke: "#3b4a5c", w: 3, h: 1, niveis: 4 },
  palete:  { nome: "Palete",  fill: "#e9cf9e", stroke: "#8a5a1c", w: 1.2, h: 1 },
  zona:    { nome: "Zona",    fill: "rgba(245,196,0,.12)", stroke: "#c99a00", w: 6, h: 4, dash: true },
  parede:  { nome: "Parede",  fill: "#3a3e44", stroke: "#2b2f35", w: 6, h: .3 },
  porta:   { nome: "Porta",   fill: "#f6c3a3", stroke: "#c2410c", w: 3, h: .4 },
  texto:   { nome: "Texto",   fill: "none", stroke: "none", w: 4, h: .8 }
};
const SNAP = 0.25;
const snap = v => Math.round(v / SNAP) * SNAP;

const Mapa = {
  v: { x: 20, y: 20, k: 20 }, sel: null, editar: false, achado: null, atribuir: null, iniciado: false,
  ptr: new Map(), gesto: null,

  iniciar(){
    if (this.iniciado) return; this.iniciado = true;
    const svg = $("#mapa-svg");
    svg.addEventListener("pointerdown", e => this.down(e));
    svg.addEventListener("pointermove", e => this.move(e));
    svg.addEventListener("pointerup", e => this.up(e));
    svg.addEventListener("pointercancel", e => this.up(e));
    svg.addEventListener("wheel", e => { e.preventDefault(); const r = svg.getBoundingClientRect(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    new ResizeObserver(() => this.render()).observe(svg);
    this.ajustar();
  },
  mostrar(){ this.iniciar(); requestAnimationFrame(() => { if (!this._ajustado) this.ajustar(); this.render(); this.painel(); }); },

  /* ---------- vista ---------- */
  ajustar(){
    const svg = $("#mapa-svg"), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const { largura: L, profundidade: P } = LAYOUT.armazem;
    const k = Math.min(W / (L + 2), H / (P + 2));
    this.v = { k, x: (W - L * k) / 2, y: (H - P * k) / 2 }; this._ajustado = true; this.render();
  },
  zoom(f, cx, cy){
    const v = this.v, k = Math.max(3, Math.min(300, v.k * f)); f = k / v.k;
    v.x = cx - (cx - v.x) * f; v.y = cy - (cy - v.y) * f; v.k = k; this.render();
  },
  mundo(e){ const r = $("#mapa-svg").getBoundingClientRect(); return { x: (e.clientX - r.left - this.v.x) / this.v.k, y: (e.clientY - r.top - this.v.y) / this.v.k }; },
  focar(el){
    const svg = $("#mapa-svg"), W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    const k = Math.min(W / (+el.largura + 14), H / (+el.profundidade + 10), 60);
    this.v = { k, x: W / 2 - (el.x + el.largura / 2) * k, y: H / 2 - (el.y + el.profundidade / 2) * k };
  },

  /* ---------- desenho ---------- */
  contagem(){ const c = new Map(); for (const a of DB.artigos) if (a.loc) c.set(a.loc, (c.get(a.loc) || 0) + 1); return c; },
  elementosSVG(els, { destaque, sel, contagem, mini } = {}){
    let s = "";
    const ordem = ["zona", "parede", "porta", "palete", "estante", "texto"];
    // a estante do artigo picado (destaque) desenha-se por último, para o anel a piscar ficar por cima de tudo
    for (const e of els.slice().sort((a, b) => (a.id === destaque) - (b.id === destaque) || ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))){
      const t = TIPOS_EL[e.tipo] || TIPOS_EL.estante, w = +e.largura, h = +e.profundidade;
      const vert = h > w * 1.4, lado = Math.min(w, h), fs = Math.min(Math.max(lado * (vert ? .5 : .45), .25), e.tipo === "zona" ? 1 : .7);
      const cls = (e.id === destaque ? " achado" : "") + (e.id === sel ? " sel" : "");
      s += `<g class="el t-${e.tipo}${cls}" data-id="${e.id}" transform="translate(${e.x} ${e.y})">`;
      if (e.tipo !== "texto")
        s += `<rect width="${w}" height="${h}" fill="${e.cor || t.fill}" stroke="${t.stroke}" stroke-width="${mini ? .15 : .06}" ${t.dash ? 'stroke-dasharray=".3 .2"' : ""} rx=".05"/>`;
      if (e.id === destaque)      // anel vermelho que cresce e desaparece, em repetição (ver .anel em app.css)
        s += `<rect class="anel" x="-.2" y="-.2" width="${w + .4}" height="${h + .4}" rx=".15"/><rect class="anel a2" x="-.2" y="-.2" width="${w + .4}" height="${h + .4}" rx=".15"/>`;
      if (!mini && e.tipo !== "parede"){
        const txt = e.tipo === "texto" || e.tipo === "zona" ? (e.rotulo || e.codigo) : e.codigo;
        const tr = vert ? `transform="rotate(-90 ${w / 2} ${h / 2})"` : "";
        const y = e.tipo === "zona" && !vert ? Math.min(fs * 1.3, h / 2) : h / 2;   // zona deitada: rótulo em cima; em pé: ao meio, rodado
        s += `<text x="${w / 2}" y="${y}" font-size="${fs}" ${tr} class="${e.tipo === "texto" ? "tt" : ""}">${esc(txt)}</text>`;
        if (e.tipo === "estante" && e.rotulo && !vert && h > fs * 3)
          s += `<text x="${w / 2}" y="${h / 2 + fs * .95}" font-size="${fs * .55}" class="sub">${esc(e.rotulo)}</text>`;
        const n = contagem && contagem.get(e.id);
        if (n) s += `<g class="cnt" transform="translate(${w} 0)"><circle r=".32"/><text font-size=".32" y=".01">${n}</text></g>`;
      }
      s += `</g>`;
    }
    return s;
  },
  render(){
    const svg = $("#mapa-svg"); if (!svg || !svg.clientWidth) return;
    const { largura: L, profundidade: P } = LAYOUT.armazem, v = this.v;
    let grelha = "";
    for (let x = 0; x <= L; x++) grelha += `<line x1="${x}" y1="0" x2="${x}" y2="${P}" class="${x % 5 ? "g1" : "g5"}"/>`;
    for (let y = 0; y <= P; y++) grelha += `<line x1="0" y1="${y}" x2="${L}" y2="${y}" class="${y % 5 ? "g1" : "g5"}"/>`;
    let pegas = "";
    const s = this.editar && this.sel && elemento(this.sel);
    if (s){ const r = 18 / v.k; pegas = `<rect class="pega" data-pega="1" x="${+s.x + +s.largura - r / 2}" y="${+s.y + +s.profundidade - r / 2}" width="${r}" height="${r}"/>`; }
    svg.innerHTML = `<g transform="translate(${v.x} ${v.y}) scale(${v.k})">
      <rect class="chao" width="${L}" height="${P}"/>${grelha}
      ${this.elementosSVG(LAYOUT.elementos, { destaque: this.achado?.loc, sel: this.sel, contagem: this.contagem() })}
      ${pegas}
      <text class="escala" x="0" y="${P + .8}" font-size=".5">${L} × ${P} m · quadrícula 1 m</text></g>`;
    $("#mapa-wrap").classList.toggle("editar", this.editar);
  },
  mini(elId){
    const { largura: L, profundidade: P } = LAYOUT.armazem;
    return `<svg class="minimapa" viewBox="-0.5 -0.5 ${L + 1} ${P + 1}" preserveAspectRatio="xMidYMid meet">
      <rect class="chao" width="${L}" height="${P}"/>${this.elementosSVG(LAYOUT.elementos, { destaque: elId, mini: true })}</svg>`;
  },

  /* ---------- ponteiro ---------- */
  down(e){
    const svg = $("#mapa-svg"); svg.setPointerCapture(e.pointerId);
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.ptr.size === 2){ const [a, b] = [...this.ptr.values()]; this.gesto = { tipo: "pinca", d: Math.hypot(a.x - b.x, a.y - b.y), k: this.v.k }; return; }
    const g = e.target.closest("[data-id]"), pega = e.target.closest("[data-pega]"), p = this.mundo(e);
    if (this.editar && pega){ const el = elemento(this.sel); this.gesto = { tipo: "tam", el, x0: p.x, y0: p.y, w0: +el.largura, h0: +el.profundidade }; return; }
    if (this.editar && g){
      const el = elemento(g.dataset.id); this.sel = el.id;
      this.gesto = { tipo: "mover", el, x0: p.x, y0: p.y, ex: +el.x, ey: +el.y, mexeu: false }; this.render(); this.painel(); return;
    }
    this.gesto = { tipo: "pan", sx: e.clientX, sy: e.clientY, vx: this.v.x, vy: this.v.y, mexeu: false, id: g?.dataset.id };
  },
  move(e){
    if (!this.ptr.has(e.pointerId)) return;
    this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = this.gesto; if (!g) return;
    if (g.tipo === "pinca" && this.ptr.size === 2){
      const [a, b] = [...this.ptr.values()], r = $("#mapa-svg").getBoundingClientRect();
      this.zoom(g.k * Math.hypot(a.x - b.x, a.y - b.y) / g.d / this.v.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return;
    }
    const p = this.mundo(e);
    if (g.tipo === "pan"){
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 6) g.mexeu = true;
      this.v.x = g.vx + e.clientX - g.sx; this.v.y = g.vy + e.clientY - g.sy; this.render();
    } else if (g.tipo === "mover"){
      const nx = snap(g.ex + p.x - g.x0), ny = snap(g.ey + p.y - g.y0);
      if (nx !== +g.el.x || ny !== +g.el.y){ g.el.x = nx; g.el.y = ny; g.mexeu = true; this.render(); }
    } else if (g.tipo === "tam"){
      g.el.largura = Math.max(SNAP, snap(g.w0 + p.x - g.x0)); g.el.profundidade = Math.max(SNAP, snap(g.h0 + p.y - g.y0));
      g.mexeu = true; this.render();
    }
  },
  up(e){
    this.ptr.delete(e.pointerId);
    const g = this.gesto; if (!g || this.ptr.size) { if (!this.ptr.size) this.gesto = null; return; }
    this.gesto = null;
    if (g.tipo === "pan" && !g.mexeu){                        // toque simples
      this.sel = g.id || null; if (!g.id) this.achado = null;
      if (!g.id) this.atribuir = null;
      this.render(); this.painel();
    }
    if ((g.tipo === "mover" || g.tipo === "tam") && g.mexeu){ this.sujar(); this.painel(); }
  },

  /* ---------- leitura de artigos no mapa ---------- */
  lido(a){
    if (this.atribuir && D.gestor){                         // atribuir localizações: só gestores
      const el = elemento(this.atribuir.el), antes = textoLocal(a);  // se já estava noutro sítio, o aviso diz de onde saiu
      definirLocalizacao(a, el.id, this.atribuir.nivel);
      const agora = textoLocal(a);
      som("ok"); toast(`${a.c} → ${agora}${antes && antes !== agora ? ` (estava em ${antes})` : ""}`);
      this.atribuir.ultimos.unshift(a.c); this.render(); this.painel(); return;
    }
    this.achado = a; som("bip");
    const el = a.loc && elemento(a.loc);
    if (el){ this.sel = el.id; this.focar(el); } else { this.sel = null; toast(`${a.c} ainda não tem localização`, true); }
    this.render(); this.painel();
  },

  /* ---------- painel lateral ---------- */
  painel(){
    const p = $("#mapa-painel"); if (!p) return;
    $("#b-editar-mapa").classList.toggle("on", this.editar);
    $("#b-editar-mapa").textContent = this.editar ? "Terminar edição" : "Editar layout";
    $("#mapa-ferr").hidden = !this.editar;
    $("#b-guardar-mapa").hidden = !LAYOUT._sujo;
    const el = this.sel && elemento(this.sel);
    if (this.editar) return p.innerHTML = el ? this.formEl(el) : `<div class="dica">Acrescente elementos com os botões em cima. Toque num elemento para o mover (arrastar), mudar o tamanho (quadrado no canto) ou editar.</div>
      <div class="campo-f"><label>Tamanho do armazém (m)</label><div class="dois">
        <input type="number" step="0.5" min="5" data-arm="largura" value="${LAYOUT.armazem.largura}">
        <input type="number" step="0.5" min="5" data-arm="profundidade" value="${LAYOUT.armazem.profundidade}"></div></div>`;
    let h = `<input class="input w100" id="mapa-busca" placeholder="Procurar artigo ou picar…" autocomplete="off"><div id="mapa-res"></div>`;
    const a = this.achado;
    if (a){
      const ae = a.loc && elemento(a.loc);
      h += `<div class="achado-box"><div class="c">${esc(a.c)}</div><div>${esc(a.d)}</div>
        ${ae ? `<span class="tag"><svg class="ic"><use href="#i-pin"/></svg>${esc(ae.codigo)}${a.niv ? ` · nível ${esc(a.niv)}` : ""}</span>` : `<span class="tag sem">Sem localização</span>`}
        <div>Stock: <b>${fmt(stockEstimado(a))}</b></div></div>`;
    }
    if (el){
      const arts = DB.artigos.filter(x => x.loc === el.id).sort((x, y) => String(x.niv).localeCompare(String(y.niv), "pt", { numeric: true }) || x.c.localeCompare(y.c));
      const niveis = el.niveis ? Array.from({ length: el.niveis }, (_, i) => String(i + 1)) : [];
      h += `<div class="el-cab"><b>${esc(el.codigo)}</b> <span>${TIPOS_EL[el.tipo]?.nome || el.tipo}${el.rotulo ? " · " + esc(el.rotulo) : ""}</span></div>`;
      if (["estante", "palete", "zona"].includes(el.tipo)){
        if (this.atribuir && this.atribuir.el === el.id){
          h += `<div class="atribuir on">A atribuir a <b>${esc(el.codigo)}</b>
            ${niveis.length ? `· nível <select id="at-nivel">${niveis.map(n => `<option ${n === this.atribuir.nivel ? "selected" : ""}>${n}</option>`).join("")}</select>` : ""}
            <div>Pique os artigos que estão aqui.</div><button class="btn" id="b-at-fim">Terminar</button></div>`;
        } else if (D.gestor) h += `<button class="btn pri" id="b-at-ini">Atribuir artigos a esta localização</button>`;
      }
      const grupos = {};
      for (const x of arts) (grupos[x.niv || "—"] = grupos[x.niv || "—"] || []).push(x);
      h += Object.keys(grupos).length ? Object.entries(grupos).map(([n, l]) => `<div class="nivel">${n === "—" ? "Sem nível" : "Nível " + esc(n)}</div>` +
        l.map(x => `<div class="art-l ${x === a ? "on" : ""}"><span class="mono">${esc(x.c)}</span><span class="d">${esc(x.d)}</span><b>${fmt(stockEstimado(x))}</b>
          ${D.gestor ? `<button title="Tirar daqui" data-tirar="${esc(x.c)}">✕</button>` : ""}</div>`).join("")).join("")
        : `<div class="dica">Ainda sem artigos aqui.</div>`;
    } else if (!a){
      const sem = DB.artigos.filter(x => !x.loc).length;
      h += `<div class="dica">Toque numa estante para ver o que lá está, ou pique um artigo para ver onde está.</div>
        <div class="dica"><b>${sem}</b> de ${DB.artigos.length} artigos ainda sem localização.</div>`;
    }
    p.innerHTML = h;
  },
  formEl(el){
    const t = (k, lbl, tipo = "text", extra = "") => `<div class="campo-f"><label>${lbl}</label><input type="${tipo}" data-prop="${k}" value="${esc(el[k] ?? "")}" ${extra}></div>`;
    return `<div class="el-cab"><b>${esc(el.codigo)}</b></div>
      <div class="campo-f"><label>Tipo</label><select data-prop="tipo">${Object.entries(TIPOS_EL).map(([k, v]) => `<option value="${k}" ${k === el.tipo ? "selected" : ""}>${v.nome}</option>`).join("")}</select></div>
      ${t("codigo", "Código (aparece na localização)")}${t("rotulo", "Descrição")}
      <div class="campo-f"><label>Largura × profundidade (m)</label><div class="dois">
        <input type="number" step="0.05" min="0.1" data-prop="largura" value="${el.largura}"><input type="number" step="0.05" min="0.1" data-prop="profundidade" value="${el.profundidade}"></div></div>
      <div class="campo-f"><label>Posição x, y (m)</label><div class="dois">
        <input type="number" step="0.25" data-prop="x" value="${el.x}"><input type="number" step="0.25" data-prop="y" value="${el.y}"></div></div>
      ${el.tipo === "estante" ? t("niveis", "Nº de níveis / prateleiras", "number", 'min="1" max="20"') : ""}
      <div class="barra">
        <button class="btn" id="b-el-rodar">Rodar 90°</button>
        <button class="btn" id="b-el-dup">Duplicar</button>
        <button class="btn perigo" id="b-el-apagar">Apagar</button>
      </div>`;
  },
  sujar(){ LAYOUT._sujo = true; $("#b-guardar-mapa").hidden = false; },
  novo(tipo){
    const t = TIPOS_EL[tipo], v = this.v, svg = $("#mapa-svg");
    const cx = snap((svg.clientWidth / 2 - v.x) / v.k - t.w / 2), cy = snap((svg.clientHeight / 2 - v.y) / v.k - t.h / 2);
    const pref = { estante: "E", palete: "P", zona: "Z", parede: "PAREDE-", porta: "PORTA-", texto: "TXT-" }[tipo];
    const el = { id: uid(), codigo: this.proximoCodigo(pref + "1"), tipo, rotulo: tipo === "texto" ? "Texto" : "", x: cx, y: cy,
      largura: t.w, profundidade: t.h, rotacao: 0, niveis: t.niveis || null, cor: null };
    LAYOUT.elementos.push(el); indexar(); this.sel = el.id; this.sujar(); this.render(); this.painel();
  },
  proximoCodigo(c){
    const usados = new Set(LAYOUT.elementos.map(e => e.codigo));
    const m = c.match(/^(.*?)(\d+)$/), base = m ? m[1] : c + "-"; let n = m ? +m[2] : 1;
    while (usados.has(base + n)) n++;
    return base + n;
  },
  async acao(id){
    const el = elemento(this.sel);
    if (id === "b-el-rodar"){ [el.largura, el.profundidade] = [el.profundidade, el.largura]; }
    else if (id === "b-el-dup"){
      const c = { ...el, id: uid(), codigo: this.proximoCodigo(el.codigo) };
      if (+el.largura >= +el.profundidade) c.x = snap(+el.x + +el.largura + .5); else c.y = snap(+el.y + +el.profundidade + .5);
      LAYOUT.elementos.push(c); indexar(); this.sel = c.id;
    } else if (id === "b-el-apagar"){
      const n = DB.artigos.filter(a => a.loc === el.id).length;
      if (!await pergunta(`Apagar ${el.codigo}?${n ? ` ${n} artigos ficam sem localização.` : ""}`, { sim: "Apagar" })) return;
      LAYOUT.elementos = LAYOUT.elementos.filter(e => e !== el);
      (LAYOUT._apagados = LAYOUT._apagados || []).push(el.id); indexar(); this.sel = null;
    }
    this.sujar(); this.render(); this.painel();
  },
  prop(k, v){
    const el = elemento(this.sel); if (!el) return;
    if (["largura", "profundidade", "x", "y"].includes(k)){ v = num(v); if (!(v >= 0) || ((k === "largura" || k === "profundidade") && !(v > 0))) return; }
    if (k === "niveis") v = Math.max(1, Math.min(20, parseInt(v) || 1));
    if (k === "codigo"){ v = String(v).trim().toUpperCase(); if (!v) return;
      if (LAYOUT.elementos.some(e => e !== el && e.codigo === v)) return toast("Esse código já existe no mapa", true); }
    el[k] = v; this.sujar(); this.render();
    if (k === "tipo"){ this.painel(); }
  }
};
