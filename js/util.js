"use strict";
/* =====================================================================
   Utilitários partilhados por todos os ficheiros.
   - $ / $$      atalhos para querySelector / querySelectorAll
   - LS          localStorage com JSON (get com valor por omissão)
   - chave()     forma "normalizada" de um código: é o que vai no código de barras
   - num/fmt/... números à portuguesa (vírgula decimal)
   - Som/toast   avisos sonoros e mensagens no fundo do ecrã
   - baixarCSV   CSV com ";" e BOM (abre bem no Excel português); baixarBlob descarrega um ficheiro
   - code128()   gerador de códigos de barras Code 128 (B) em SVG
   ===================================================================== */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const LS = {
  get(k, d){ try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v){ localStorage.setItem(k, JSON.stringify(v)); },
  del(k){ localStorage.removeItem(k); }
};

/* Chave de leitura: sem acentos, sem espaços nas pontas, maiúsculas.
   É também o texto que vai no código de barras (Code 128 só aceita ASCII). */
const chave = s => String(s ?? "").replace(/[Øø]/g, "O").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();

const pad2 = n => String(n).padStart(2, "0");
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const dataPT = iso => iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : "";
const num = s => parseFloat(String(s).replace(/\s/g, "").replace(",", "."));
const fmt = n => (Math.round((+n || 0) * 1000) / 1000).toLocaleString("pt-PT");
const euro = n => (+n || 0).toLocaleString("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: (Math.abs(n) >= 1000 ? 0 : 2) });
const qtTxt = n => String(Math.round((+n || 0) * 1000) / 1000).replace(".", ",");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID()
  : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));

/* Sons e avisos */
let _ac, _tt;
const Som = { ativo: true };
function som(tipo){
  if (!Som.ativo) return;
  try {
    _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
    const notas = tipo === "erro" ? [[220, .25, "square"]] : tipo === "ok" ? [[880, .07, "sine"], [1320, .09, "sine"]] : [[1000, .06, "sine"]];
    let t = _ac.currentTime;
    for (const [f, d, w] of notas){
      const o = _ac.createOscillator(), g = _ac.createGain();
      o.type = w; o.frequency.value = f; g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(_ac.destination); o.start(t); o.stop(t + d); t += d;
    }
  } catch {}
}
function toast(txt, erro){
  const el = $("#toast"); el.textContent = txt; el.className = "toast on" + (erro ? " erro" : "");
  clearTimeout(_tt); _tt = setTimeout(() => el.classList.remove("on"), erro ? 4000 : 1800);
  const f = $("#flash"); f.className = "flash " + (erro ? "erro" : "ok");
  requestAnimationFrame(() => requestAnimationFrame(() => f.className = "flash"));
  if (erro && navigator.vibrate) navigator.vibrate([80, 60, 80]);
}

/* CSV (separador ; e BOM, para o Excel em português abrir bem) */
function baixarCSV(nome, linhas){
  const q = v => { v = String(v ?? ""); return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  baixarBlob(nome, new Blob(["﻿" + linhas.map(r => r.map(q).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
}
/* Descarregar um ficheiro (Blob) com o nome dado */
function baixarBlob(nome, blob){
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function copiarTexto(txt){
  try { await navigator.clipboard.writeText(txt); }
  catch { const t = document.createElement("textarea"); t.value = txt; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
  toast("Copiado ✓");
}

/* Code 128 (conjunto B) → SVG */
const C128 = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");
function code128(txt){
  const v = [104];
  for (const ch of txt){ const x = ch.charCodeAt(0) - 32; if (x < 0 || x > 95) throw new Error("Carácter inválido: " + ch); v.push(x); }
  let s = 104; for (let i = 1; i < v.length; i++) s += v[i] * i;
  v.push(s % 103, 106);
  return v.map(x => C128[x]).join("");
}
function svgCodigo(txt){
  const p = code128(txt), q = 10; let x = q, r = "";
  for (let i = 0; i < p.length; i++){ const w = +p[i]; if (i % 2 === 0) r += `M${x} 0h${w}v1h-${w}z`; x += w; }
  return `<svg viewBox="0 0 ${x + q} 1" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${r}" fill="#000"/></svg>`;
}
