#!/usr/bin/env python3
"""Carga inicial: converte o STOCKS_SYTALMAD.xlsx em SQL para o Supabase.

O Excel é só o ponto de partida. Corre-se uma vez (pode repetir-se sem duplicar):
    python3 ferramentas/excel_para_supabase.py STOCKS_SYTALMAD.xlsx --sql seed.sql
e o seed.sql corre-se no Supabase (SQL Editor) depois do supabase/schema.sql.

Com --demo gera também os dados para o modo demonstração (js/demo-dados.js).
Esse ficheiro tem os dados reais: não vai para o repositório (.gitignore).

Regras (iguais às do Excel):
  - códigos com espaços a mais são limpos; códigos dos movimentos que só diferem
    em maiúsculas/minúsculas passam para o código do STOCK;
  - linhas sem quantidade (> 0) são ignoradas;
  - linha sem data: usa a data da linha anterior (o Excel conta-a no stock).
"""
import argparse, datetime as dt, json, sys
import openpyxl

def txt(v):
    return None if v is None or str(v).strip() == "" else str(v).strip()

def data_iso(v):
    if isinstance(v, dt.datetime): return v.date().isoformat()
    if isinstance(v, dt.date): return v.isoformat()
    return None

def ler(caminho):
    wb = openpyxl.load_workbook(caminho, read_only=True, data_only=True)
    artigos = []
    for r in wb["STOCK"].iter_rows(min_row=4, values_only=True):
        if txt(r[0]) is None or txt(r[1]) is None: continue
        artigos.append(dict(codigo=txt(r[0]), descricao=txt(r[1]), fornecedor=txt(r[2]), loc=txt(r[3]),
            qt_inicial=float(r[4] or 0), data_stock_inicial=data_iso(r[5]), stock_minimo=float(r[9] or 0),
            valor_unit=float(r[11] or 0), ja_encomendado=(txt(r[18]) or "").upper() == "SIM",
            unidade=txt(r[19]), observacoes=txt(r[20])))
    canon = {a["codigo"].upper(): a["codigo"] for a in artigos}
    movs, avisos = [], []
    for folha, tipo, validos in (("ENTRADA", "ENTRADA", ("NORMAL", "DEVOLUÇÃO")), ("SAIDA", "SAIDA", ("NORMAL", "ACERTO"))):
        ultima = None
        for i, r in enumerate(wb[folha].iter_rows(min_row=4, values_only=True), start=4):
            cod = txt(r[0])
            if cod is None: continue
            qt = r[3] if isinstance(r[3], (int, float)) else None
            data = data_iso(r[2])
            if not qt or qt <= 0:
                avisos.append(f"{folha} linha {i} ({cod}): sem quantidade, ignorada"); continue
            obs = txt(r[6])
            if data is None:
                if ultima is None: avisos.append(f"{folha} linha {i} ({cod}): sem data, ignorada"); continue
                data = ultima; obs = ((obs + " · ") if obs else "") + "data em falta no Excel"
                avisos.append(f"{folha} linha {i} ({cod}): sem data, usada {data}")
            ultima = data
            sub = (txt(r[7]) or "NORMAL").upper()
            if sub not in validos: sub = "NORMAL"
            ref = r[4]
            if isinstance(ref, float) and ref.is_integer(): ref = int(ref)
            movs.append(dict(client_id=f"xls:{tipo[0]}:{i}", tipo=tipo, subtipo=sub, codigo=canon.get(cod.upper(), cod),
                data=data, quantidade=qt, referencia=txt(ref), cod_documento=txt(r[5]), observacoes=obs))
    return artigos, movs, avisos

def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return repr(v)
    return "'" + str(v).replace("'", "''") + "'"

def gerar_sql(artigos, movs):
    out = ["-- Carga inicial gerada por ferramentas/excel_para_supabase.py", "begin;"]
    cols = ["codigo", "descricao", "fornecedor", "qt_inicial", "data_stock_inicial", "stock_minimo", "ja_encomendado", "unidade", "observacoes"]
    out.append(f"insert into public.artigos ({', '.join(cols)}) values")
    out.append(",\n".join("(" + ", ".join(q(a[c]) for c in cols) + ")" for a in artigos))
    out.append("on conflict (codigo) do update set " + ", ".join(f"{c} = excluded.{c}" for c in cols[1:]) + ";")
    out.append("insert into public.artigos_custos (codigo, valor_unit) values")
    out.append(",\n".join(f"({q(a['codigo'])}, {q(a['valor_unit'])})" for a in artigos))
    out.append("on conflict (codigo) do update set valor_unit = excluded.valor_unit;")
    mc = ["client_id", "tipo", "subtipo", "codigo", "data", "quantidade", "referencia", "cod_documento", "observacoes"]
    for i in range(0, len(movs), 1000):
        out.append(f"insert into public.movimentos ({', '.join(mc)}, origem) values")
        out.append(",\n".join("(" + ", ".join(q(m[c]) for c in mc) + ", 'excel')" for m in movs[i:i + 1000]))
        out.append("on conflict (client_id) do nothing;")
    out.append("commit;")
    return "\n".join(out) + "\n"

def resumo(artigos, movs, hoje=None):
    """Os mesmos números da vista v_stock (para o modo demonstração)."""
    hoje = hoje or dt.date.today()
    ds = [m["data"] for m in movs if m["tipo"] == "SAIDA"]
    d0, d1 = (dt.date.fromisoformat(min(ds)), dt.date.fromisoformat(max(ds))) if ds else (hoje, hoje)
    meses = max((d1 - d0).days / 30.44, 0)
    ag = {}
    for m in movs:
        g = ag.setdefault(m["codigo"], dict(ent=0, sai=0, dev=0, ns=0, us=None, ue=None))
        if m["tipo"] == "ENTRADA":
            g["ent"] += m["quantidade"]; g["ue"] = max(g["ue"] or m["data"], m["data"])
            if m["subtipo"] == "DEVOLUÇÃO": g["dev"] += m["quantidade"]
        else:
            g["sai"] += m["quantidade"]; g["ns"] += 1; g["us"] = max(g["us"] or m["data"], m["data"])
    lim = (hoje - dt.timedelta(days=90)).isoformat()
    kpi = dict(ult_saida=d1.isoformat(),
               dev90=sum(1 for m in movs if m["tipo"] == "ENTRADA" and m["subtipo"] == "DEVOLUÇÃO" and m["data"] >= lim),
               ace90=sum(1 for m in movs if m["tipo"] == "SAIDA" and m["subtipo"] == "ACERTO" and m["data"] >= lim))
    return ag, meses, d1, kpi

def gerar_demo(artigos, movs):
    ag, meses, d1, kpi = resumo(artigos, movs)
    vazio = dict(ent=0, sai=0, dev=0, ns=0, us=None, ue=None)
    arts = []
    for a in artigos:
        g = ag.get(a["codigo"], vazio); s = round(a["qt_inicial"] + g["ent"] - g["sai"], 3)
        rot = "" if s <= 0 else "SEM SAÍDAS" if g["ns"] == 0 else "PARADO >6M" if (d1 - dt.date.fromisoformat(g["us"])).days > 180 else "ATIVO"
        arts.append(dict(c=a["codigo"], d=a["descricao"], f=a["fornecedor"] or "", loc=None, niv="", u=a["unidade"] or "",
                         m=a["stock_minimo"], v=a["valor_unit"], s=s, e="", je=a["ja_encomendado"], obs=a["observacoes"] or "",
                         qi=a["qt_inicial"], di=a["data_stock_inicial"], ns=g["ns"], qs=round(g["sai"], 3),
                         cm=round(max(0, g["sai"] - g["dev"]) / meses, 2) if meses else 0, us=g["us"], ue=g["ue"], rot=rot))
    obras = []
    for m in reversed(movs):
        if m["tipo"] == "SAIDA" and m["referencia"] and m["referencia"] not in obras: obras.append(m["referencia"])
        if len(obras) >= 40: break
    codigos = {a["codigo"] for a in artigos}
    orfaos = [dict(c=m["codigo"], modo=m["tipo"], data=m["data"], qt=m["quantidade"], ref=m["referencia"] or "") for m in movs if m["codigo"] not in codigos]
    return "window.DADOS_DEMO = " + json.dumps(dict(artigos=arts, obras=obras, kpi=kpi, orfaos=orfaos), ensure_ascii=False) + ";\n"

def partes(sql, n):
    """Divide o SQL em n ficheiros (o SQL Editor do Supabase não aceita ficheiros muito grandes)."""
    corpo = sql.split("\n", 2)[2].rsplit("commit;", 1)[0]            # sem "-- ..." / "begin;" / "commit;"
    blocos = [b + ";" for b in corpo.split(";\n") if b.strip()]
    tam = sum(map(len, blocos)) / n; out, cur = [], []
    for b in blocos:
        cur.append(b)
        if sum(map(len, cur)) >= tam and len(out) < n - 1: out.append(cur); cur = []
    out.append(cur)
    return [f"-- Carga inicial, parte {i} de {len(out)} (correr pela ordem)\nbegin;\n" + "\n".join(p) + "\ncommit;\n" for i, p in enumerate(out, 1)]

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("excel"); ap.add_argument("--sql"); ap.add_argument("--demo")
    ap.add_argument("--partes", type=int, default=1, help="dividir o SQL em N ficheiros (seed_1_de_N.sql …)")
    a = ap.parse_args()
    artigos, movs, avisos = ler(a.excel)
    for w in avisos: print("aviso:", w, file=sys.stderr)
    print(f"{len(artigos)} artigos, {sum(m['tipo'] == 'ENTRADA' for m in movs)} entradas, {sum(m['tipo'] == 'SAIDA' for m in movs)} saídas", file=sys.stderr)
    if a.sql:
        sql = gerar_sql(artigos, movs)
        if a.partes > 1:
            base = a.sql[:-4] if a.sql.endswith(".sql") else a.sql
            for i, t in enumerate(partes(sql, a.partes), 1): open(f"{base}_{i}_de_{a.partes}.sql", "w", encoding="utf-8").write(t)
        else: open(a.sql, "w", encoding="utf-8").write(sql)
    if a.demo: open(a.demo, "w", encoding="utf-8").write(gerar_demo(artigos, movs))
