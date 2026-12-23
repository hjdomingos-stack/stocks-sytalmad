# CLAUDE.md: contexto do projeto SYTALMAD · Stocks

## O projeto
App web (estática, sem build) para o tablet do armazém de uma fábrica: picar códigos de barras com uma pistola Zebra e registar entradas e saídas de stock. Backend: Supabase (Postgres + Auth + RLS). O Excel `STOCKS_SYTALMAD.xlsx` (folhas STOCK, ENTRADA, SAIDA, ENCOMENDAS, PAINEL) foi só a carga inicial e é o plano B (exportação CSV com as mesmas colunas). Ver `README.md` para as funcionalidades e a montagem.

## Regras de trabalho
- **Língua**: português de Portugal em tudo (interface, comentários, commits, respostas ao utilizador).
- **Comentários**: o dono quer conseguir mexer no código sem o Claude. Cada ficheiro começa com um resumo do que faz; comentar cada bloco/regra não óbvia em português. Manter isto em código novo.
- **Repositório PÚBLICO**: nunca fazer commit de dados da fábrica: `*.xlsx`, `local/` (carga SQL), `js/demo-dados.js`, CSV (ver `.gitignore`). Também não pôr nomes de artigos/fornecedores reais em testes ou exemplos commitados.
- As **regras de permissões vivem na base de dados** (`supabase/schema.sql`: RLS + triggers). O ecrã só esconde; qualquer regra nova tem de existir no SQL.
- `schema.sql` tem de ser **idempotente** (pode correr-se várias vezes): `create … if not exists`, `drop policy if exists`, `add column if not exists`.
- Sem frameworks nem build: JS simples em ficheiros carregados por ordem no `index.html`, variáveis globais.
- Não é para recriar o Excel dentro da app: o Excel não se carrega na app.

## Arquitetura (onde mexer)
| Ficheiro | Conteúdo |
|---|---|
| `index.html` | todos os separadores (`<section class="vista" id="v-…">`) e janelas (`.modal`) |
| `css/app.css` | aspeto; tokens de cor no `:root`; ideias de design no topo |
| `js/util.js` | `$`, `$$`, `LS`, `chave()` (normaliza códigos: sem acentos, maiúsculas, Ø→O), números PT, sons, CSV, Code 128 |
| `js/dados.js` | **toda** a leitura/escrita: Supabase, cópia local, fila offline (`MOVS`), `sincronizar()`, `carregarServidor()`, gravar artigos, encomendas, correção de movimentos |
| `js/app.js` | pistola (keydown global), ecrã Picar, etiquetas, exportar, definições, teste da pistola, navegação `irPara()`, cliques (delegação num único listener), arranque |
| `js/movimentos.js` | ecrã Movimentos: procura, anular (30 min), corrigir/anular pelo gestor com histórico |
| `js/rececao.js` | separador Receção (todos, só leitura): lista dos pedidos (À espera / Recebidos / Todos), o que chegou e falta de cada um e as suas entradas; fechar/reabrir só gestores |
| `js/inventario.js` | ecrã Inventário: «O que existe» (artigos por estante, com stock), contagem (pistola + teclado; o stock não aparece enquanto se conta), envio para aprovação, revisão/aprovação pelo gestor (`m-inv`) |
| `js/gestao.js` | Encomendas (todos): pesquisa, pedido numerado, envio (partilha no Android/iPad, `.eml` no Windows); Gestão (artigos, fornecedores, pedidos, análises; só gestor) |
| `js/pedido-pdf.js` | PDF do pedido de encomenda (jsPDF em `vendor/`, carregado a pedido; logótipo em `img/`) e `verPdf()` (pré-visualização com o pdf.js, `isEvalSupported: false`) |
| `js/mapa.js` | mapa 2D em SVG (metros), editar layout, atribuir localizações |
| `js/layout-armazem.js` | layout real do armazém (fonte única: demonstração + `supabase/layout_armazem.sql`) |
| `js/demo.js` | modo demonstração (sem Supabase) |
| `supabase/schema.sql` | tabelas, vista `v_stock` (fórmulas do Excel), RLS, triggers |
| `supabase/layout_armazem.sql` | layout do armazém para a base de dados (gerado por `ferramentas/layout_para_sql.js`; não editar à mão) |
| `docs/layout-armazem.md`, `docs/maquete-armazem.html` | descrição do layout aprovado e maquete 3D |
| `ferramentas/excel_para_supabase.py` | Excel → SQL da carga inicial (`--partes N`) e `--demo` (gera `js/demo-dados.js`) |
| `ferramentas/teste-local/` | Supabase falso (Postgres + PostgREST + Node) para testar |

Conceitos-chave:
- Artigo em memória: `{ c, d, f, loc, niv, u, m, v, s, je, cm, qs, ns, us, rot, … }` (ver o cabeçalho de `dados.js`).
- Stock mostrado = `a.s` (do servidor) + movimentos locais ainda não incluídos → `stockEstimado(a)`.
- Movimentos: `client_id` gerado no tablet (upsert idempotente). Anulados (`anulado=true`) não contam em `v_stock`.
- Perfis: tabela `perfis` (`operador`/`gestor`), função `e_gestor()`. Os valores € estão em `artigos_custos` (só gestores). `body.gestor` + classe `.so-gestor` escondem coisas no ecrã.
- Pistola: teclado HID com sufixo Enter; uma leitura dentro de um campo é uma rajada (< `OPC.rajada` ms entre teclas). Campos com `data-leitura` recebem o código lido.
- Comandos de pistola: `#ENTRADA`, `#SAIDA`, `#ESCOLHER`, `#CONFIRMAR`, `#CANCELAR` (na Receção, `#CANCELAR` volta à lista). O modo Escolher está desligado (`MODO_ESCOLHER = false` em `app.js`): no Picar está-se sempre em Entrada ou Saída.
- Pedidos de encomenda: número gerado por trigger em `encomendas` (A + AAAAMM + 3 algarismos); dados do fornecedor em `fornecedores` (nif, morada, localidade, telefone); morada de entrega em `definicoes` chave `encomenda` (`DB.defEnc`). Estado `pendente` (número dado, envio por confirmar; muda-se mantendo o número ou anula-se = apaga-se) → `enviado` (confirmado, fechado pelo trigger `encomendas_alterar`); só os enviados contam. `dados_pdf` guarda o fornecedor e a morada como saíram no PDF; `criado_por_nome`/`enviado_por_nome` (trigger, `nome_utilizador()`) mostram quem fez/enviou.
- Contagens de inventário: a contagem em curso fica no tablet (`INV`, `sy_<modo>_inv`); ao enviar vai para a tabela `contagens` ('por_aprovar'; nº I+AAAAMM+3). O trigger `contagens_criar` calcula o stock do sistema de cada linha à hora em que foi contada (`stock_em`); o gestor aprova com `fechar_contagem` (RPC), que cria movimentos ENTRADA/SAIDA de subtipo ACERTO (client_id `inv-<nº>-<código>`, ref. "Inventário <nº>"). Antes de contar, a lista «O que existe» (`Inv.renderExiste`) mostra os artigos da localização com o stock a todos (`INV_STOCK = "todos"` em `inventario.js`; "gestor" ou "sempre" mudam isso); durante a contagem o stock não aparece.
- Saídas: nunca maiores do que o stock (`saidaExcede()` em `dados.js` e trigger `movimentos_stock_suficiente`; a carga do Excel não é verificada).
- Só gestores: Gestão, Exportar, desenhar o layout e atribuir localizações (`artigos_protege`; SQL corrido no SQL Editor, sem utilizador, passa).
- Topo: estado da ligação + utilizador ligado (`perfis.nome` ou email) e perfil.
- Versão nova: `verificarVersao()` em `app.js` compara o ETag/Last-Modified (ou o conteúdo) do index.html, js e css (não `vendor/`) de 3 em 3 min; se mudou, mostra a barra `#nova-versao`.
- Entradas por pedido (Picar) e Receção (separador `v-rececao`, só leitura; `js/rececao.js`; Gestão → Pedidos → Ver receção abre lá o pedido): no Picar, o campo **Pedido** (`#c-ped`, `CTX.ped = { cid, dia }`, `pedidoAtivo()`/`usarPedido()`/`escreveuPedido()` em `app.js`, barra `#ped-barra`) liga as entradas dos artigos do pedido → `MOVS` com `enc` → `movimentos.encomenda` (trigger `movimentos_encomenda_valida`: só ENTRADA, artigo do pedido enviado); artigo fora do pedido = entrada normal com `obs` «Chegou com o pedido … (fora do pedido)» (`obsPedido()` em `dados.js`). Sai quando fica completo, com Terminar ou no dia seguinte (limpa a guia). Sem pedido escolhido, o cartão sugere os pedidos à espera com o artigo (`linhaPedido()`: os pedidos à espera em que ainda falta esse artigo; «Não é de nenhum pedido» → `pend.semPed`, só para essa picagem). Nº que não existe na app = encomenda feita fora da app: `CTX.pedExt`, entradas normais com a nota «Pedido … (encomenda fora da app)». Receção: em memória `RECEBIDO` (lido de `movimentos` por `lerRecebido`, também no fim de `carregarServidor()`; mais as entradas do tablet ainda não lidas, comparadas por client_id), `estadoRececao()` (por receber / parcial / recebido / fechada); separadores `REC_FILTRO` (espera, de origem ao entrar / recebidos / todos; `FILTRO_REC`); última entrada (`ultimaRececao()`, `RECEBIDO_ULT`); entradas de um pedido `entradasDoPedido()`. Vista `v_rececao` (recebido por pedido/artigo, para SQL). Fechar ou reabrir: função `fechar_rececao()` (colunas `rececao_*` de `encomendas`, únicas que o trigger `encomendas_alterar` deixa mudar num pedido enviado).
- Entrada de DEVOLUÇÃO (`emDevolucao()` em `app.js`): sem campo Pedido nem sugestões; campo Obra opcional (`CTX.obraD`, mesmo `#c-obra` das saídas), guardado em `observacoes` («Devolução da obra …», `obsObraDev()`); sem coluna nova na base de dados.
- Códigos do fornecedor: tabela `codigos_fornecedor` (código de barras → artigo + unidades por leitura); em memória `CODIGOS` (chave → `{ cb, c, un }`), fila offline `COD_PEND`. Um código desconhecido no Picar abre a janela `m-assoc` (`abrirAssociar()` em `app.js`).

## Ramos e publicação
- `main` é o ramo principal e o que a Netlify publica para os tablets. **Nunca fazer commit nem push diretamente para o `main`.**
- Cada trabalho faz-se num ramo próprio com nome explicativo, em português (ex.: `etiquetas-estantes`, `relatorio-por-obra`). Fazer commit e push nesse ramo.
- Só depois de testado (ver "Testar") se faz o merge desse ramo para o `main`, de preferência por pull request. A Netlify publica o `main` sozinha a seguir.
- Depois do merge, o ramo pode ser apagado.

## Testar
- Modo demonstração: servir a pasta (ex.: `python3 -m http.server`) e abrir `index.html`.
- Com base de dados: `ferramentas/teste-local/README.md` (Postgres 16 + PostgREST v12 + `supabase-falso.js`; utilizadores armazem@teste.pt = operador, outro@teste.pt = gestor). Testes e2e com Playwright contra `http://localhost:54321/app/`.
- Antes de commit: `node --check js/*.js`; correr o `schema.sql` duas vezes seguidas numa base limpa (idempotência); confirmar que o stock total da `v_stock` bate com o Excel após a carga.

## Estado e próximos passos (atualizado em dez. 2026)
- **Em produção**: Supabase real (URL e anon key em `js/config.js`, plano gratuito por agora) com esquema, carga inicial e `layout_armazem.sql` corridos; Netlify publica o `main` sozinha (pré-visualização em cada PR).
- **Feito**:
  - Fase 1: picar, mapa, movimentos com correções/auditoria, etiquetas, encomendas, gestão, análises, plano B, perfis, teste da pistola.
  - Ligação (URL/key) escondida ao operador; demonstração só com `?demo` no endereço.
  - Layout real do armazém no mapa; a estante do artigo picado pisca.
  - Códigos do fornecedor (opção do tablet, ligada de origem).
  - Encomendas: pesquisa, pedido numerado em PDF, envio pelo Outlook (partilha no Android/iPad, `.eml` no Windows).
  - Gestão → Fornecedores (fichas que pré-preenchem o email/PDF) e Gestão → Pedidos (lista, voltar a gerar o PDF).
  - Utilizador ligado e perfil no topo.
  - Pedidos por confirmar: o pedido só fica registado quando marcado como enviado; mostra quem o fez.
  - Saída nunca maior do que o stock; Exportar e atribuir localizações só para gestores.
  - Aviso de versão nova da app (barra "Atualizar agora") e pré-visualização dos PDFs dentro da app.
  - Receção contra a encomenda: as entradas dão-se no Picar com o nº do pedido (campo Pedido; sugestão quando o artigo está em pedidos à espera; encomendas feitas fora da app como referência); separador Receção só de leitura (À espera / Recebidos / Todos); fechar/reabrir só gestor.
  - Inventário: «O que existe» por estante (com stock, todos), contagens por estante (ou à escolha), aprovação dos acertos pelo gestor.
  - Design "Painel": menu lateral escuro (barra em baixo no telemóvel), título do ecrã no topo (`TITULOS` em `app.js`, `body[data-vista]`), cartões brancos, letra Inter; amarelo só no ativo/ação.
- **Sempre que o `schema.sql` mudar**: avisar o dono para o correr de novo no SQL Editor do Supabase (é idempotente). O Claude não tem acesso ao Supabase real (sem token); o dono corre o SQL à mão.
- **Por fazer (dono)**: preencher os fornecedores em Gestão → Fornecedores e a morada de entrega (na janela da encomenda, como gestor); atribuir localizações aos artigos; imprimir etiquetas; testar com a pistola, o tablet e o Outlook reais; apagar no GitHub os ramos antigos já integrados.
- **Migração final** (quando o Excel estiver atualizado): script de reset (apagar movimentos, histórico e encomendas; manter utilizadores, layout, localizações, fornecedores, definições, códigos do fornecedor) e nova carga a partir do Excel. Preparar num ramo e testar no Supabase falso antes.
- Layout do armazém como ficou montado (dez. 2026, com os pilares medidos e a porta de 1,80 m): 20 × 5 m + dois recantos de 5 × 5 m, 39 estantes (filas A–I + R1–R3 das obras), paletes P1–P8 (1200) e P9–P15 (650), pilares (tipo Parede, PILAR-n), posto do armazenista. Ver `docs/layout-armazem.md` (PDF em `docs/layout-pilares/`). Para o mudar: editar `js/layout-armazem.js` (`removidos` = códigos que o SQL apaga), correr `node ferramentas/layout_para_sql.js`, subir `VERSAO_DEMO` em `dados.js` e correr o SQL no Supabase.
- Localizações especiais (`armazem_elementos.stock` e `.tubos`; ajudas em `dados.js`: `guardaStock`, `eTubo`, `tubosDe`, `tuboPorCodigo`, `textoNivel`): `stock = false` (R1–R3) não recebe artigos (trigger `artigos_local_stock`); a A3 tem no nível 2 tubos 5 × 13, cada um uma localização: `artigos.nivel = "C7"` → mostra-se `A3.C7` (`textoLocal`); grelha `Mapa.grelhaTubos` (mapa, atribuir, Picar); Etiquetas → Tubos da A3; picar a etiqueta de um tubo abre-o no mapa (`Mapa.lidoTubo`).
- **Ideias em aberto**:
  - gestão de utilizadores/perfis na app;
  - etiquetas de localização das estantes;
  - relatórios por obra;
  - lista de arrumação pelo percurso;
  - enviar o pedido diretamente pela conta Microsoft 365 (Graph API, precisa de app no Azure);
