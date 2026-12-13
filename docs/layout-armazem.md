# Layout do armazém

Layout aprovado em dezembro de 2026, a partir da maquete [`maquete-armazem.html`](maquete-armazem.html)
(abrir no navegador: maquete 3D animada, planta cotada e medidas de cada estante).

- **Dados do layout (fonte única):** `js/layout-armazem.js`. É usado no modo demonstração e gera
  `supabase/layout_armazem.sql` com `node ferramentas/layout_para_sql.js`.
- **Na base de dados:** correr `supabase/layout_armazem.sql` no SQL Editor (depois do `schema.sql`).
  Pode correr-se várias vezes; atualiza os elementos pelo código e não mexe nas localizações dos artigos.
- Depois de carregado, o layout também se pode mexer no **Mapa → Editar layout** (gestor). Se se mudar
  na app, o `js/layout-armazem.js` deixa de estar igual: atualizar o ficheiro se se quiser manter a fonte certa.

## Planta

- Corpo de **20 × 5 m** (em cima) e dois **recantos de 5 × 5 m** em baixo, um em cada canto. Entre os recantos
  é exterior. Área útil 150 m².
- **Porta de 2 m** na parede da frente (y = 5), de x = 5,5 a 7,5 m.
- Coordenadas em metros: x da esquerda para a direita; y da parede do fundo (y = 0) para a frente.
- Altura de todas as estantes: 1800 mm.

## O que está onde

| Zona | Códigos | Para quê |
|---|---|---|
| Paletes, parede do fundo em frente à porta | P1–P8 (1200×1200, lado a lado, 9,6 m) | Paletes; a palete que chega fica num lugar livre até ser conferida |
| Parede do fundo, dos dois lados das paletes | A1–A5 | Caixas grandes (2 níveis); A5 é uma estante de peças no canto |
| Parede da frente, à direita da porta | B1–B3 | Caixas grandes (2 níveis) |
| Recanto direito, 4 filas de 6 m | C, D, E, F | Material médio (estantes de 0,6 m de fundo) e peças |
| Recanto esquerdo, 3 filas de 6 m | G, H, I | Peças pequenas |
| Parede esquerda | R (6000×800) | Zona reservada (tratada como uma estante) |
| Topo esquerdo, encostado à parede | POSTO (1,75 × 2,4 m) | Posto do armazenista: secretária 1600×700, cadeira, tablet, pistola, impressora de etiquetas |

Corredores: principal **2,9 m** (3,1 m em frente às caixas grandes A1–A2); recanto esquerdo 1,4 m;
recanto direito 1,25 e 1,35 m. Porta-paletes elétrico de condutor apeado: pede cerca de 2,3–2,5 m
com palete de 1200×1200 (confirmar o "Ast" na ficha técnica).

Regra de arrumação: o que sai mais vai para as primeiras estantes de cada fila (C1, D1, G1, H1…), junto ao
corredor principal, nos níveis 2 e 3. Pesados em baixo; pouco usados ao fundo dos recantos.

## Estantes (39)

Medidas: comprimento × fundo, em mm.

| Medida | Níveis | Qtd | Códigos |
|---|---|---|---|
| 1200×450 | 4 | 7 | G1–G4, F3–F4, I1 |
| 1600×630 | 4 | 2 | F1–F2 |
| 1800×600 | 4 | 8 | C1–C3, D1–D3, E1–E2 |
| 900×440 | 4 | 1 | A5 |
| 800×400 | 4 | 10 | E3–E4, G5, H5–H6, I2–I6 |
| 900×460 | 4 | 4 | H1–H4 |
| 2800×900 | 2 | 4 | A1, A3, B1, B2 |
| 1900×900 | 2 | 2 | A2, A4 |
| 1500×900 | 2 | 1 | B3 |

As de 900×2800 foram consideradas com 2800 de comprimento e 900 de fundo.
Todas as filas dos recantos têm pelo menos 0,4 m de folga no fundo.
