# Layout do armazém com os pilares (rascunho, dez. 2026)

Disposição das estantes **como ficou montada** no armazém, depois de medir os pilares e mudar a porta.
**Ainda não está na app**: a app continua a usar `js/layout-armazem.js` e `supabase/layout_armazem.sql`.

## Ficheiros
| Ficheiro | O que é |
|---|---|
| `layout-armazem.js` | o layout novo (mesmo formato do `js/layout-armazem.js` da app): pilares, porta de 1,80 m, paletes P1–P15, estantes das obras R1–R3 |
| `maquete-armazem.html` | maquete 3D (abre-se no browser) |
| `Armazem-SYTALMAD-disposicao-estantes.pdf` | PDF de 5 páginas: maquete, planta geral cotada, recantos, letras/medidas/material |
| `imagem-3d.js`, `gerar-pdf.js`, `pdf.js` | voltar a gerar o PDF (Node + Playwright): `node imagem-3d.js && node gerar-pdf.js && node pdf.js` |

A maquete tem os dados escritos à mão dentro do HTML: se o layout mudar, mudar nos dois sítios.

## O que falta para passar para a app
- Copiar `layout-armazem.js` para `js/`, correr `node ferramentas/layout_para_sql.js`, subir `VERSAO_DEMO` em `js/dados.js` e o dono correr o SQL no Supabase.
- O tipo `pilar` ainda não existe na app (mapa e `armazem_elementos`): desenhá-lo no mapa ou tirá-lo antes do SQL.
- O SQL não apaga elementos: os que deixam de existir (E4, F2, F3 e F4; F2–F4 passam a R1–R3) apagam-se no mapa, em Editar.
- Antes do SQL, ver que artigos já têm localização: A1, A6, B, C, E e F mudaram de sítio ou de medida.
- **R1–R3**: estantes das obras, **não são stock**: não deixar atribuir artigos a elas.
- **A1 e A2**: 3 níveis.
- **A3**: nível 1 normal; nível 2 com **65 tubos 100×100** (13 colunas × 5 linhas), cada tubo é uma localização própria.
  - Código (escolhido pelo dono): **A3.C7** = linha C, coluna 7. Linhas **A–E de cima para baixo**, colunas **1–13 da esquerda para a direita** (A3.A1 a A3.E13).
  - Guardar no campo `nivel` do artigo (texto livre; não é preciso mudar a base de dados).
  - Na app: escolher o tubo numa grelha 13 × 5; ao picar, mostrar a grelha com o tubo aceso; etiqueta com código de barras por tubo.
  - Na estante: régua 1–13 por cima, letras A–E à esquerda, fita de cor por linha (opcional).
- **P9–P15**: paletes pequenas 650×650 no recanto direito.
- Medidas totais ainda por confirmar (a soma dos troços dá 19,85 m na parede do fundo).
