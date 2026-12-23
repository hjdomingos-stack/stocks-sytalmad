# Layout do armazém com os pilares (dez. 2026): PDF

Disposição das estantes **como ficou montada** no armazém, depois de medir os pilares e mudar a porta.
**Já está na app**: `js/layout-armazem.js` (fonte única) e `supabase/layout_armazem.sql`. Descrição: `docs/layout-armazem.md`.
Esta pasta só tem o PDF e o que é preciso para o voltar a gerar.

## Ficheiros
| Ficheiro | O que é |
|---|---|
| `Armazem-SYTALMAD-disposicao-estantes.pdf` | PDF de 5 páginas: maquete, planta geral cotada, recantos, letras/medidas/material |
| `layout-armazem.js` | o layout usado para desenhar o PDF (rascunho, com os pilares como tipo `pilar` e a marcação da zona R das obras) |
| `imagem-3d.js`, `gerar-pdf.js`, `pdf.js` | voltar a gerar o PDF (Node + Playwright): `node imagem-3d.js && node gerar-pdf.js && node pdf.js` |
| `maquete-3d.png` | imagem da maquete (`docs/maquete-armazem.html`) usada na 1.ª página |

Se o layout mudar: mudar `js/layout-armazem.js` (app), este `layout-armazem.js` (PDF) e a maquete, que tem os dados escritos à mão dentro do HTML.
Medidas totais ainda por confirmar (a soma dos troços dá 19,85 m na parede do fundo).
