/* Gera supabase/layout_armazem.sql a partir de js/layout-armazem.js.
   Uso (na raiz do repositório):  node ferramentas/layout_para_sql.js
   O SQL é idempotente: pode correr-se várias vezes no SQL Editor do Supabase.
   - Cria/atualiza cada elemento pelo código (não mexe nas localizações dos artigos,
     que apontam para o id do elemento, que se mantém).
   - Não apaga elementos que existam a mais (faz-se no mapa da app, em Editar). */
const fs = require("fs"), path = require("path");
const raiz = path.join(__dirname, "..");
const codigo = fs.readFileSync(path.join(raiz, "js/layout-armazem.js"), "utf8");
const LAYOUT = new Function(codigo + "\nreturn LAYOUT_ARMAZEM;")();
const q = v => v === null || v === undefined || v === "" ? "null" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
const linhas = LAYOUT.elementos.map(e =>
  `  (${q(e.codigo)}, ${q(e.tipo)}, ${q(e.rotulo)}, ${e.x}, ${e.y}, ${e.largura}, ${e.profundidade}, 0, ${q(e.niveis)}, ${q(e.cor)})`);
const sql = `-- Layout do armazém (gerado por ferramentas/layout_para_sql.js a partir de js/layout-armazem.js; não editar à mão)
-- Correr no SQL Editor do Supabase depois do schema.sql. Pode correr-se várias vezes.
-- ${LAYOUT.elementos.filter(e => e.tipo === "estante").length} estantes, ${LAYOUT.elementos.filter(e => e.tipo === "palete").length} lugares de palete, zonas, porta e paredes.
begin;

insert into public.definicoes (chave, valor)
values ('armazem', '${JSON.stringify(LAYOUT.armazem)}')
on conflict (chave) do update set valor = excluded.valor;

insert into public.armazem_elementos (codigo, tipo, rotulo, x, y, largura, profundidade, rotacao, niveis, cor) values
${linhas.join(",\n")}
on conflict (codigo) do update set
  tipo = excluded.tipo, rotulo = excluded.rotulo, x = excluded.x, y = excluded.y,
  largura = excluded.largura, profundidade = excluded.profundidade, rotacao = excluded.rotacao,
  niveis = excluded.niveis, cor = excluded.cor, atualizado_em = now();

commit;
`;
fs.writeFileSync(path.join(raiz, "supabase/layout_armazem.sql"), sql);
console.log("supabase/layout_armazem.sql:", LAYOUT.elementos.length, "elementos");
