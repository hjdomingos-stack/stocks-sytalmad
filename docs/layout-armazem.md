# Layout do armazém

Layout de dezembro de 2026, **como ficou montado**: refeito depois de medir os pilares e mudar a porta.
Maquete 3D: [`maquete-armazem.html`](maquete-armazem.html) (abrir no navegador). PDF com a planta cotada,
os recantos e as letras/medidas/material: [`layout-pilares/`](layout-pilares/README.md).

- **Dados do layout (fonte única):** `js/layout-armazem.js`. É usado no modo demonstração e gera
  `supabase/layout_armazem.sql` com `node ferramentas/layout_para_sql.js`.
- **Na base de dados:** correr `supabase/layout_armazem.sql` no SQL Editor (depois do `schema.sql`).
  Pode correr-se várias vezes; atualiza os elementos pelo código e apaga os da lista `removidos`
  (os artigos que lá estavam ficam sem localização).
- Depois de carregado, o layout também se pode mexer no **Mapa → Editar layout** (gestor). Se se mudar
  na app, o `js/layout-armazem.js` deixa de estar igual: atualizar o ficheiro se se quiser manter a fonte certa.

## Planta

- Corpo de **20 × 5 m** (em cima) e dois **recantos de 5 × 5 m** em baixo, um em cada canto. Entre os recantos
  é exterior.
- **Porta de 1,80 m** (duas folhas) na parede da frente, de x = 6,90 a 8,70 m (1,40 m do pilar da esquina).
- Coordenadas em metros: x da esquerda (parede I) para a direita (parede B); y da parede do fundo (A, y = 0) para a frente.
- **Pilares** (no mapa: elementos PILAR-1 a PILAR-12, tipo Parede): 4 na parede do fundo e nos cantos, um em cada
  parede lateral, na esquina do recanto esquerdo (500×500), junto à porta (500 × 400) e na esquina e nos cantos
  do fundo do recanto direito. As estantes ficam entre pilares ou encostadas a eles.

## O que está onde

| Zona | Códigos | Para quê |
|---|---|---|
| Paredes do corpo, entre pilares | A1–A6 | Caixas grandes. A1 e A2 com **3 níveis**; A3 com 2 níveis e, no nível 2, **65 tubos** |
| Parede do fundo, ao centro | P1–P8 (1200×1200) | Paletes; a palete que chega fica num lugar livre até ser conferida |
| Parede da frente, à direita da porta | B1–B3 | B1 caixas grandes; B2 e B3 peças |
| Recanto direito | C, D, E, F1 | Material médio (0,6 m de fundo); F1 na parede direita, antes do pilar |
| Recanto direito, parede direita | P9–P15 (650×650) | Paletes pequenas, do pilar até ao canto do fundo |
| Recanto esquerdo | G, H, I | Peças pequenas |
| Recanto esquerdo, parede esquerda | **R1–R3** | Material das **obras**: **não é stock** (não se lhes atribuem artigos) |
| Ao lado da porta | POSTO | Posto do armazenista: secretária 1200×600, tablet, pistola, impressora |

Corredor principal **2,60 m**. Regra de arrumação: o que sai mais vai para as primeiras estantes de cada fila,
junto ao corredor principal, nos níveis do meio. Pesados em baixo; pouco usados ao fundo dos recantos.

## Tubos da A3

O nível 2 da A3 tem **65 tubos de 100×100**: 13 colunas × 5 linhas. Cada tubo é uma localização própria:

- Código **A3.C7** = estante A3, linha **C**, coluna **7**. Linhas **A–E de cima para baixo**, colunas **1–13 da
  esquerda para a direita** (A3.A1 a A3.E13). Na estante: régua 1–13 por cima e letras A–E à esquerda.
- No artigo guarda-se o nível `C7` (coluna `nivel`); a app mostra `A3.C7`.
- **Etiquetas → Tubos da A3** imprime uma etiqueta com código de barras por tubo. Picar a etiqueta de um tubo
  mostra-o no mapa; ao atribuir localizações, escolhe esse tubo.
- No Picar, um artigo num tubo mostra a grelha com o tubo aceso.

## Estantes (39 = 36 de stock + 3 das obras)

Medidas: comprimento × fundo, em mm.

| Medida | Níveis | Qtd | Códigos |
|---|---|---|---|
| 2800×900 | 3 | 2 | A1, A2 |
| 2800×900 | 2 | 2 | A6, B1 |
| 1500×900 | 2 + tubos | 1 | A3 |
| 1900×900 | 2 | 2 | A4, A5 |
| 1800×600 | 4 | 8 | C2–C3, D1–D3, E1–E3 |
| 1200×450 | 4 | 7 | F1, G1–G4, I1, R1 |
| 1600×630 | 4 | 2 | R2, R3 |
| 900×460 | 4 | 4 | H1–H4 |
| 900×440 | 4 | 1 | B2 |
| 800×400 | 4 | 10 | B3, C1, G5, H5–H6, I2–I6 |

Deixaram de existir: **E4** (as estantes de 800 foram para C1 e B3), **F2–F4** (são agora R1–R3) e a zona
reservada **R** (passou a ter as estantes R1–R3).
