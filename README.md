# SYTALMAD · Stocks

App web para o tablet do armazém. Com uma pistola Zebra (modo teclado/HID) pica-se o código de barras do artigo, indica-se a quantidade e escolhe-se **Entrada** ou **Saída**. A base de dados é o **Supabase**; o Excel `STOCKS_SYTALMAD.xlsx` foi só o ponto de partida (carga inicial) e fica como plano B.

## O que tem
- **Picar**: um código de barras por artigo. No modo *Escolher* (por omissão) pica-se, indica-se a quantidade e carrega-se em Entrada ou Saída. Os modos fixos *Entrada* e *Saída* servem para lotes (ex.: receção de uma guia), e aí também se escolhe DEVOLUÇÃO ou ACERTO.
  Picar o mesmo artigo outra vez soma +1. Mostra o stock, o mínimo e a localização no mapa.
- **Mapa**: planta 2D do armazém (estantes, paletes, zonas, paredes, portas). Toque numa estante para ver o que lá está; pique um artigo para ver onde está. *Atribuir artigos*: escolhe-se a estante e o nível e picam-se os artigos. *Editar layout*: acrescentar, arrastar, redimensionar, duplicar (E1 → E2…), apagar.
- **Movimentos**: hoje / 7 dias / 30 dias / por enviar; anular nos 15 minutos seguintes.
- **Etiquetas**: Code 128 em A4 (3×8, 70×37 mm) ou impressora Zebra (50×25, 100×50 mm), com a localização na etiqueta. Códigos de comando `#ENTRADA`, `#SAIDA`, `#ESCOLHER`, `#CONFIRMAR`, `#CANCELAR` (no modo Escolher, picar `#ENTRADA`/`#SAIDA` confirma o artigo).
- **Exportar (plano B)**: stock atual e movimentos desde uma data, em CSV com as colunas das folhas do Excel.
- **Sem rede**: os movimentos ficam guardados no tablet e são enviados quando a ligação volta (indicador no topo).

## Montar
1. Criar um projeto no Supabase (supabase.com).
2. SQL Editor → correr `supabase/schema.sql`.
3. Carga inicial a partir do Excel (uma vez; pode repetir-se sem duplicar):
   `python3 ferramentas/excel_para_supabase.py STOCKS_SYTALMAD.xlsx --sql seed.sql` e correr o `seed.sql` no SQL Editor.
4. Authentication → Users → criar o utilizador do armazém (email + palavra-passe).
5. Preencher `js/config.js` com o URL e a *anon key* do projeto (Settings → API) ou escrevê-los em Definições, no tablet.
6. Publicar (ex.: GitHub Pages) e abrir no Chrome do tablet.

Sem Supabase configurado a app arranca em **modo demonstração** (dados guardados só no tablet).

## Ficheiros
- `index.html`, `css/app.css`, `js/*.js`: a app (sem build; ficheiros estáticos).
- `supabase/schema.sql`: tabelas, vista `v_stock` (stock, estado, consumo, rotação, como o Excel), segurança (RLS).
- `ferramentas/excel_para_supabase.py`: carga inicial a partir do Excel.
- `vendor/supabase.js`: supabase-js 2.120.0 (MIT).

Os dados da fábrica não vão para o repositório (ver `.gitignore`).
