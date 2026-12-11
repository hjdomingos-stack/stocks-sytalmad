# SYTALMAD · Stocks

App web para o tablet do armazém. Com uma pistola Zebra (modo teclado/HID) pica-se o código de barras do artigo, indica-se a quantidade e escolhe-se **Entrada** ou **Saída**. A base de dados é o **Supabase**; o Excel `STOCKS_SYTALMAD.xlsx` foi só o ponto de partida (carga inicial) e fica como plano B.

## O que tem
- **Picar**: um código de barras por artigo. No modo *Escolher* (por omissão) pica-se, indica-se a quantidade e carrega-se em Entrada ou Saída. Os modos fixos *Entrada* e *Saída* servem para lotes (ex.: receção de uma guia), e aí também se escolhe DEVOLUÇÃO ou ACERTO.
  Picar o mesmo artigo outra vez soma +1. Mostra o stock, o mínimo e a localização no mapa.
- **Mapa**: planta 2D do armazém (estantes, paletes, zonas, paredes, portas). Toque numa estante para ver o que lá está; pique um artigo para ver onde está. *Atribuir artigos*: escolhe-se a estante e o nível e picam-se os artigos. *Editar layout*: acrescentar, arrastar, redimensionar, duplicar (E1 → E2…), apagar.
- **Movimentos**: hoje / 7 dias / 30 dias / por enviar; anular nos 15 minutos seguintes.
- **Etiquetas**: uma etiqueta por artigo (a mesma para entradas e saídas), Code 128 em A4 (3×8, 70×37 mm) ou impressora Zebra (50×25, 100×50 mm), com a localização. À parte, uma **folha de comandos** A4 opcional para colar junto ao tablet (`#ENTRADA`, `#SAIDA`, `#ESCOLHER`, `#CONFIRMAR`, `#CANCELAR`), para mudar de modo sem largar a pistola.
- **Encomendas** (todos): artigos abaixo do stock mínimo, agrupados por fornecedor, com o que falta para o mínimo e o consumo médio. Marca-se "encomendado"; desliga-se sozinho quando a entrada repõe o stock. **Encomendar por email**: clica-se em *Encomendar* num artigo (ou *Encomendar todos* no fornecedor), indicam-se as quantidades, acrescentam-se outros artigos (procura ou pistola) e abre-se um só email no Outlook (app, via `mailto:`, ou Outlook na web) com referências e quantidades. O email do fornecedor fica guardado; ao confirmar o envio, os artigos ficam "encomendados" com a data e a quantidade do pedido. CSV da lista. Os valores em € só aparecem aos gestores.
- **Gestão** (só gestores): artigos (criar, editar, desativar; picar um código desconhecido abre um artigo novo com esse código), filtros por estado e CSV; análises como a folha PAINEL (valor em stock, abaixo do mínimo, negativos, parados, devoluções e acertos a 90 dias, valor por fornecedor, mais usados, movimentos com código inexistente).
- **Exportar (plano B)**: stock atual e movimentos desde uma data, em CSV com as colunas das folhas do Excel.
- **Sem rede**: os movimentos ficam guardados no tablet e são enviados quando a ligação volta (indicador no topo).

## Perfis
- **Operador** (armazém): picar, mapa (atribuir localizações), movimentos, etiquetas, encomendas, exportar. Não vê valores em €.
- **Gestor**: tudo, mais a página Gestão, valores em €, criar/alterar artigos e desenhar o layout do armazém.

As regras estão na base de dados (RLS), não só no ecrã. Quem não tem perfil é operador.

## Montar
1. Criar um projeto no Supabase (supabase.com).
2. SQL Editor → correr `supabase/schema.sql`.
3. Carga inicial a partir do Excel (uma vez; pode repetir-se sem duplicar):
   `python3 ferramentas/excel_para_supabase.py STOCKS_SYTALMAD.xlsx --sql carga.sql --partes 4` e correr `carga_1_de_4.sql` … `carga_4_de_4.sql` pela ordem no SQL Editor.
4. Authentication → Users → criar os utilizadores (email + palavra-passe): um para o tablet do armazém e um por gestor.
   Tornar alguém gestor (SQL Editor):
   ```sql
   insert into public.perfis (user_id, papel)
   select id, 'gestor' from auth.users where email = 'nome@empresa.pt'
   on conflict (user_id) do update set papel = excluded.papel;
   ```
5. Preencher `js/config.js` com o URL e a *anon key* do projeto (Settings → API) ou escrevê-los em Definições, no tablet.
6. Publicar (ex.: GitHub Pages) e abrir no Chrome do tablet.

Sem Supabase configurado a app arranca em **modo demonstração** (dados guardados só no tablet); em Definições → *Ver como* troca-se entre operador e gestor.

## Ficheiros
- `index.html`, `css/app.css`, `js/*.js`: a app (sem build; ficheiros estáticos).
- `supabase/schema.sql`: tabelas, perfis, vista `v_stock` (stock, estado, consumo, rotação, como o Excel), segurança (RLS). Os valores € estão em `artigos_custos`, que só os gestores leem.
- `ferramentas/excel_para_supabase.py`: carga inicial a partir do Excel.
- `vendor/supabase.js`: supabase-js 2.120.0 (MIT).

Os dados da fábrica não vão para o repositório (ver `.gitignore`).
