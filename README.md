# SYTALMAD · Stocks

App web para gerir o stock do armazém a partir de um **tablet com uma pistola Zebra**. Pica-se o código de barras do artigo, indica-se a quantidade e escolhe-se **Entrada** ou **Saída**. A base de dados é o **Supabase** (Postgres). O Excel `STOCKS_SYTALMAD.xlsx` foi só o ponto de partida (carga inicial) e continua a ser o **plano B**: a app exporta CSV com as colunas das folhas do Excel.

- Sem instalação nem compilação: é um site estático (HTML + CSS + JavaScript).
- Funciona **sem rede**: os movimentos ficam no tablet e são enviados quando a ligação volta.
- Dois perfis: **operador** (armazém) e **gestor** (artigos, valores, análises, correções).

---

## Índice
1. [Separadores da app](#separadores-da-app)
2. [Perfis e permissões](#perfis-e-permissões)
3. [A pistola Zebra](#a-pistola-zebra)
4. [Como funciona por dentro](#como-funciona-por-dentro)
5. [Montar de raiz](#montar-de-raiz)
6. [Alojamento (onde fica a página)](#alojamento-onde-fica-a-página)
7. [Tarefas do dia a dia](#tarefas-do-dia-a-dia)
8. [Plano B: voltar ao Excel](#plano-b-voltar-ao-excel)
9. [Desenvolvimento e testes](#desenvolvimento-e-testes)
10. [Ficheiros](#ficheiros)

---

## Separadores da app

| Separador | Para quê | Quem |
|---|---|---|
| **Picar** | Picar artigos e registar entradas/saídas (as entradas com o nº do pedido ficam ligadas a ele) | todos |
| **Receção** | Só leitura: o que já chegou de cada pedido de encomenda (faltas e a mais) | todos (fechar um pedido: gestor) |
| **Mapa** | Planta 2D do armazém; onde está cada artigo; atribuir localizações; desenhar o layout | todos (atribuir e desenhar: gestor) |
| **Movimentos** | Procurar entradas e saídas; anular; corrigir | todos (corrigir: gestor) |
| **Inventário** | Ver o que existe em cada estante (com o stock); contar uma estante (ou artigos à escolha) e acertar o stock | todos contam (aprovar os acertos: gestor) |
| **Etiquetas** | Etiquetas dos artigos; folha de comandos da pistola | todos |
| **Encomendas** | Artigos abaixo do mínimo; encomendar por email (Outlook) | todos (valores €: gestor) |
| **Exportar** 🔒 | Plano B: CSV para continuar no Excel | só gestor |
| **Gestão** 🔒 | Artigos (criar, editar, desativar), fornecedores, pedidos (com o estado da receção), análises | só gestor |
| **Definições** | Nome do tablet, opções, teste da pistola; endereço do Supabase só para o gestor (*Avançado*) ou enquanto a app não está ligada | todos |

**Picar.** Um código de barras por artigo (o mesmo para entradas e saídas).
- Escolhe-se em cima o modo **Entrada** ou **Saída** (fica escolhido até se mudar). Cada leitura conta como entrada (ou saída); escolhe-se também DEVOLUÇÃO ou ACERTO, a guia de transporte ou a obra. O tipo volta sempre a **NORMAL** ao mudar de modo, ao voltar ao Picar de outro separador e ao abrir a app.
- Entrada de **DEVOLUÇÃO** (ex.: restos de uma obra): em vez do campo Pedido aparece o campo **Obra** (opcional). O nº da obra fica nas observações do movimento («Devolução da obra …»): procura-se em Movimentos e sai no CSV. Uma devolução nunca fica ligada a um pedido.
- O modo **Escolher** (picar e só depois carregar em Entrada ou Saída) está desligado por agora: `MODO_ESCOLHER` no início de `js/app.js`.
- **Códigos do fornecedor**: as caixas chegam com o código de barras do fornecedor (EAN), que não é o do artigo. Na primeira vez que se pica um código desconhecido, a app pergunta a que artigo corresponde (pica-se a etiqueta do artigo ou procura-se) e **quantas unidades vale cada leitura** (ex.: caixa de 50 → 50). Daí em diante, picar a caixa é o mesmo que picar o artigo e soma as unidades da caixa. Funciona sem rede (envia depois). Se ligou ao artigo errado: no cartão, **Artigo errado?** O gestor vê e desliga os códigos de cada artigo em Gestão → Artigos. É uma **opção** de cada tablet (Definições → Opções, ligada de origem): as etiquetas da SYTALMAD e o registo como antes funcionam sempre; desligada, um código desconhecido volta a dar só "Código não encontrado".
- Picar o mesmo artigo outra vez soma +1. Mostra stock, mínimo, localização e uma mini-planta.
- **Uma saída nunca pode ser maior do que o stock.** Se a quantidade passa o stock, o cartão fica com um aviso vermelho e o botão Saída não funciona (no modo fixo Saída, picar outro artigo não regista o anterior). A base de dados também recusa (trigger `movimentos_stock_suficiente`), por isso dois tablets ao mesmo tempo não conseguem tirar as mesmas unidades: o segundo fica com o registo em *erro* na lista Movimentos (pode anulá-lo). Se o stock na app está abaixo do real, primeiro regista-se a entrada (ou o gestor corrige). Vale também para as correções feitas pelo gestor.

**Mapa.** O layout do armazém real (39 estantes nas filas A–I, paletes P1–P8, zona reservada, posto do armazenista) está descrito em `docs/layout-armazem.md`, com maquete 3D em `docs/maquete-armazem.html`. Tocar numa estante mostra o que lá está; picar um artigo mostra onde está. *Atribuir artigos* (gestor): escolhe-se a estante e o nível e picam-se os artigos (se o artigo já estava noutro sítio, o aviso diz de onde saiu). Tirar um artigo de uma estante (✕, gestor) pergunta antes, para um toque sem querer não o tirar. *Editar layout* (gestor): acrescentar, arrastar, mudar o tamanho, duplicar (E1 → E2…), apagar.

**Movimentos.** Hoje / 7 dias / 30 dias / intervalo de datas; procura por artigo (código ou descrição), obra ou guia; só entradas ou só saídas; por enviar.
- Quem registou pode **anular** nos **30 minutos** seguintes.
- O **gestor** pode **corrigir** qualquer movimento (quantidade, data, artigo, tipo, guia/obra) ou **anular** (fica riscado e deixa de contar). É sempre preciso um **motivo**, e fica tudo no **histórico de alterações** (quem, quando, antes → depois). Filtro "Só corrigidos e anulados" para auditoria.

**Etiquetas.**
- *Etiquetas dos artigos*: Code 128, em A4 (3×8, 70×37 mm) ou impressora Zebra (50×25 ou 100×50 mm), com a localização.
- *Folha de comandos* (opcional): uma folha A4 para colar ao lado do tablet com ENTRADA, SAÍDA, CONFIRMAR e CANCELAR (e ESCOLHER, se o modo Escolher estiver ligado), para mudar de modo sem largar a pistola.

**Encomendas.** Artigos com stock abaixo do mínimo, por fornecedor, com o que falta e o consumo médio.
- **Procurar** (código ou descrição, ou picar com a pistola): filtra a lista e mostra também os **outros artigos** (que não estão abaixo do mínimo), para os poder encomendar.
- **Encomendar** (num artigo) ou **Encomendar todos por email** (no fornecedor): escolhem-se as quantidades e acrescentam-se outros artigos (procura ou pistola).
- **Pedido em PDF**: ao enviar, a app dá um **número ao pedido** (A + ano + mês + sequência: A202612001, gerado na base de dados) e gera um PDF com a informação dos pedidos da SYTALMAD num desenho moderno: logótipo, Nº do pedido, Data, Prazo e Referência no topo; cartões "Fornecedor" (nome, morada, NIF, telefone, email) e "Entregar em" (morada de entrega); tabela dos artigos; observações; rodapé com o Nº e as páginas. Os dados do fornecedor (NIF, morada, telefone) preenchem-se uma vez em *Dados do pedido* e ficam guardados; a morada de entrega só o gestor altera.
- **Enviar por email (Outlook)**:
  - *Tablet Android / iPad*: abre a janela "Partilhar" do sistema com o PDF e o texto; escolhe-se o **Outlook** (uma página web não pode escolher a app sozinha). O email do fornecedor fica copiado: cola-se em "Para".
  - *Computador Windows*: descarrega um `Pedido_….eml`, um email por enviar com destinatário, assunto, texto e o PDF anexado. Ao abri-lo, abre no Outlook pronto a enviar (se o Outlook não for o programa predefinido, o Windows pergunta com que app abrir). No Chrome, "Abrir sempre ficheiros deste tipo" faz isto sozinho.
  - *Descarregar PDF* e *Copiar texto* para outros casos.
- **Pré-visualizar**: mostra o PDF dentro da app (também no tablet Android), tal como vai sair, sem gastar número (aparece "(a atribuir)").
- **O pedido só fica registado depois de marcado como enviado.** Ao preparar o email (ou descarregar o PDF) o pedido recebe o número mas fica **por confirmar**; a app pergunta "Já enviei · marcar como enviado". Enquanto não se confirma:
  - a janela mostra uma barra amarela com **Já enviei** e **Não enviei · anular** (anular apaga o pedido: não fica registado);
  - mudar as quantidades ou os artigos e voltar a enviar mantém o **mesmo número**;
  - fechando a janela, o pedido aparece em Encomendas → **Pedidos por confirmar**, com quem o fez e os botões *Enviado* e *Anular* (só para quem o fez ou um gestor; os outros veem "Fale com …").
- Marcado como enviado, os artigos ficam "Encomendado" com a data e a quantidade (saem da lista sozinhos quando a entrada repõe o stock) e o pedido fica fechado: já não se muda nem se apaga.

**Gestão** (gestor).
- *Artigos*: criar, editar, desativar. Picar com a pistola um código desconhecido abre um artigo novo com esse código. O código não se muda (o histórico está ligado a ele).
- *Fornecedores*: todos os fornecedores dos artigos (e os criados aqui), com email, Cc, NIF, telefone e morada. Estes dados aparecem já preenchidos no email e no PDF das encomendas. Os que não têm email ou morada aparecem como "por preencher".
- *Pedidos*: os pedidos de encomenda (nº, estado *Enviado + data* ou *por confirmar*, fornecedor, artigos, prazo), com pesquisa e os botões **Ver** (pré-visualizar) e **PDF** (descarregar de novo). O PDF volta a sair com os dados do fornecedor e a morada de entrega guardados com o pedido (como foram enviados), mesmo que a ficha do fornecedor mude depois.
- O filtro *Por receber* mostra os pedidos à espera de mercadoria, com o estado da receção; **Ver receção** abre o pedido no separador Receção.

**Entradas de um pedido** (Picar, todos). Quando chega mercadoria com guia:
- No **Picar** (modo Entrada), escreve-se no campo **Pedido** o nº que vem na guia (basta o fim: **4** para A202612004; o nome do fornecedor também serve). Aparece a barra verde «A dar entrada para o pedido Nº …» e, a partir daí, pica-se como sempre: cada entrada de um artigo do pedido fica ligada a ele. O cartão do artigo mostra o encomendado, o que já chegou e o que falta.
- Um artigo que não está no pedido entra como entrada normal, com a nota «Chegou com o pedido … (fora do pedido)».
- O pedido sai do campo quando chega tudo, com **Terminar**, ou no dia seguinte (a guia de transporte limpa-se com ele).
- **Sem nº na guia**: deixa-se o campo vazio. Se o artigo picado está em pedidos à espera em que ainda falta chegar esse artigo, o cartão mostra-os sempre (o mais antigo primeiro, com o que falta) para tocar no certo, ou **Não é de nenhum pedido** (entrada normal; vale só para essa picagem). As entradas sem pedido não contam para nenhum pedido.
- **Encomenda feita fora da app** (por exemplo, antes de se começar a usar a app): o nº não existe aqui, e a app pergunta se é para o usar como referência. As entradas ficam normais, com a nota «Pedido … (encomenda fora da app)», e encontram-se em Movimentos pelo nº.
- Funciona sem rede, como qualquer entrada (fica na fila do tablet).

**Receção** (todos, só leitura). O que já chegou de cada pedido:
- Três separadores: **À espera** (o que aparece ao entrar: por receber ou parcial), **Recebidos** (tudo recebido ou fechados, com a data da última entrada; o mais recente primeiro) e **Todos**. Procura-se pelo nº (ou o fim) ou pelo fornecedor; picar um artigo mostra o pedido à espera que o tem.
- Num pedido: encomendado, recebido e falta de cada artigo, e as entradas ligadas a ele (data, quantidade, guia), mais as que chegaram com ele mas não estão no pedido. **Dar entrada no Picar** abre o Picar com esse pedido escolhido.
- O pedido fica *por receber* → *parcial* → *recebido*. Pode receber-se em várias vezes (várias guias). Uma entrada anulada em Movimentos deixa de contar. Se o resto não vem, um **gestor** fecha o pedido (com motivo; fica quem e quando) e pode reabri-lo.
- Os números dos pedidos são dados pela base de dados (trigger `encomendas_numero`): A + ano + mês + sequência do mês. Um cadeado garante que dois tablets ao mesmo tempo nunca recebem o mesmo número, e a coluna `numero` é única (a base de dados recusa repetidos). Um pedido por confirmar que é anulado é apagado; se era o último, o número volta a ser usado no pedido seguinte.
- *Análises*: como a folha PAINEL: valor em stock, abaixo do mínimo, negativos, parados, devoluções/acertos a 90 dias, valor por fornecedor, mais usados, movimentos com código inexistente.

## Perfis e permissões

| | Operador | Gestor |
|---|:-:|:-:|
| Picar entradas e saídas | ✓ | ✓ |
| Anular o próprio registo (30 min) | ✓ | ✓ |
| Corrigir / anular qualquer movimento | | ✓ |
| Atribuir localizações no mapa | | ✓ |
| Desenhar o layout do armazém | | ✓ |
| Ver o que existe em cada estante (com o stock) e contar o inventário (durante a contagem o stock não aparece) | ✓ | ✓ |
| Aprovar / rejeitar uma contagem (os acertos mudam o stock) | | ✓ |
| Encomendas e "já encomendado" | ✓ | ✓ |
| Marcar como enviado / anular um pedido por confirmar | quem o fez | ✓ |
| Exportar (plano B) | | ✓ |
| Dados do fornecedor (NIF, morada…) nos pedidos | ✓ (na encomenda) | ✓ (e em Gestão → Fornecedores) |
| Morada de entrega ("Entregar em") dos pedidos | | ✓ |
| Dar entrada de um pedido (Picar, campo Pedido) e ver a Receção | ✓ | ✓ |
| Fechar / reabrir a receção de um pedido | | ✓ |
| Ligar um código do fornecedor a um artigo | ✓ | ✓ |
| Desligar / mudar esse código | quem o ligou | ✓ |
| Ver valores em € | | ✓ |
| Criar / editar artigos, análises | | ✓ |

As regras estão **na base de dados** (Row Level Security e triggers em `supabase/schema.sql`), não só no ecrã: mesmo fora da app, um operador não lê valores nem altera artigos. Quem não tem perfil é operador.

## A pistola Zebra

A app não precisa de drivers: a pistola funciona como um **teclado**. Ao ler um código, "escreve" os caracteres muito depressa e carrega em **Enter**.
- Fora de campos de texto, tudo o que chega até ao Enter é uma leitura.
- Dentro de um campo, a app só considera leitura uma **rajada** (caracteres com menos de 50 ms entre si, ajustável em Definições), para não confundir com alguém a escrever.

**Configuração da pistola** (uma vez, com os códigos do guia da pistola ou o programa 123Scan da Zebra):
1. Modo **USB HID Keyboard** (com cabo) ou, nos modelos Bluetooth, emparelhar com o tablet como **teclado Bluetooth (HID)**.
2. Sufixo **Enter** depois de cada leitura.
3. **País do teclado** da pistola igual ao idioma do teclado do tablet (senão "-", "/" e "," chegam trocados).
4. Code 128 ativo (de fábrica).

Muitas pistolas já vêm em teclado USB com Enter. Para confirmar: **Definições → Testar a pistola**. Pica-se o código de teste e a app diz se o Enter chega, se os caracteres chegam certos e a velocidade.

O texto do código de barras é a forma "normalizada" do código do artigo (sem acentos, maiúsculas, Ø → O), porque o Code 128 só aceita ASCII. Picar `BROCAMARTELOO10` encontra `BROCAMARTELOØ10`.

## Como funciona por dentro

```
 tablet (Chrome)                                   Supabase
 ┌───────────────────────────────┐                ┌───────────────────────────────┐
 │ index.html + js/*.js          │   HTTPS        │ Auth (email + palavra-passe)  │
 │  · cópia local (localStorage) │ ─────────────► │ Postgres                       │
 │  · fila de movimentos offline │ ◄───────────── │  artigos, movimentos, …        │
 │  · lê o stock da vista v_stock│                │  v_stock (fórmulas do Excel)  │
 └───────────────────────────────┘                │  RLS: quem pode o quê         │
                                                  └───────────────────────────────┘
```

- Cada movimento tem um `client_id` gerado no tablet: reenviar depois de uma falha de rede **não duplica**.
- O **stock** é calculado na base de dados (vista `v_stock`): `qt_inicial + entradas − saídas`, sem os anulados, como a folha STOCK. O tablet mostra esse valor mais os seus movimentos ainda por enviar.
- Sincroniza a cada 30 s, ao voltar a rede e logo após cada registo. O estado aparece no topo (Online / por enviar / sem ligação), ao lado do utilizador ligado e do perfil.
- **Versão nova**: de 3 em 3 minutos (e quando o tablet volta a ficar ativo) a app confirma se os seus ficheiros mudaram no site. Se mudaram (depois de um merge para o `main`), aparece a barra amarela "Há uma versão nova da app" com **Atualizar agora**. Os movimentos por enviar ficam guardados no tablet e não se perdem.

**Base de dados** (`supabase/schema.sql`, pode correr-se de novo sem perder dados):

| Tabela / vista | Conteúdo |
|---|---|
| `artigos` | código, descrição, fornecedor, localização, mínimo, stock inicial, já encomendado, ativo |
| `artigos_custos` | valor unitário € (só gestores leem) |
| `movimentos` | entradas e saídas (as folhas ENTRADA e SAIDA juntas), com anulação e correção |
| `movimentos_historico` | auditoria das correções e anulações (só gestores leem) |
| `armazem_elementos`, `definicoes` | layout do armazém |
| `perfis` | quem é gestor |
| `fornecedores`, `encomendas` | email, NIF e morada de cada fornecedor; pedidos de encomenda (número, estado por confirmar/enviado, prazo, linhas, dados do PDF; receção fechada por quem, quando e porquê) |
| `codigos_fornecedor` | códigos de barras dos fornecedores → artigo, unidades por leitura |
| `v_rececao` | quanto já chegou de cada artigo de cada pedido (soma das entradas com `movimentos.encomenda`) |
| `contagens` | contagens de inventário (nº I+AAAAMM+3, linhas com contado e stock do sistema à hora da contagem, por aprovar/aprovada/rejeitada); aprovar = função `fechar_contagem` (só gestores), que cria os movimentos de ACERTO |
| `v_stock` | stock atual, estado (OK / ENCOMENDAR / NEGATIVO / A ESGOTAR), consumo, rotação |
| `v_movimentos_orfaos` | movimentos com códigos que não existem nos artigos |

## Montar de raiz

1. **Supabase**: criar um projeto em supabase.com (o plano gratuito chega).
2. **Esquema**: SQL Editor → colar e correr `supabase/schema.sql`.
3. **Carga inicial** a partir do Excel (uma vez; repetir não duplica):
   ```bash
   pip install openpyxl
   python3 ferramentas/excel_para_supabase.py STOCKS_SYTALMAD.xlsx --sql local/carga.sql --partes 4
   ```
   Correr `local/carga_1_de_4.sql` … `carga_4_de_4.sql` pela ordem no SQL Editor (dividido porque o editor não aceita ficheiros muito grandes).
   Depois, correr `supabase/layout_armazem.sql` (layout do armazém: estantes, paletes, zonas; ver `docs/layout-armazem.md`).
4. **Utilizadores**: Authentication → Users → *Add user* (email + palavra-passe): um para o tablet do armazém e um por gestor. Para tornar alguém gestor (SQL Editor):
   ```sql
   insert into public.perfis (user_id, papel)
   select id, 'gestor' from auth.users where email = 'nome@empresa.pt'
   on conflict (user_id) do update set papel = excluded.papel;
   ```
5. **Ligar a app**: em Settings → API copiar o *Project URL* e a *anon public key* para `js/config.js` (ou escrevê-los em Definições → Ligação, em cada tablet; com a app ligada, estes campos só aparecem ao gestor, em *Avançado*, e só ficam guardados no tablet se forem diferentes dos do `config.js`). A anon key é pública por natureza: a segurança está no login e nas regras da base de dados.
6. **Publicar** a página (ver a secção seguinte) e abri-la no Chrome do tablet.

Com o Supabase configurado, o login não oferece o modo demonstração (para ninguém registar movimentos que não chegam à base de dados). Para formação, abrir o endereço com `?demo` no fim (ex.: `https://…netlify.app/?demo`) e escolher *Continuar em modo demonstração*.

Sem Supabase configurado a app arranca em **modo demonstração** (dados só no tablet; em Definições → *Ver como* troca-se entre operador e gestor).

## Alojamento (onde fica a página)

A app são ficheiros estáticos (sem build), publicados na **Netlify** (plano gratuito, permite uso numa empresa e repositórios privados). A configuração está em `netlify.toml`.

1. Criar conta em netlify.com com a conta do GitHub.
2. **Add new site → Import an existing project → GitHub** → escolher `stocks-sytalmad`.
3. Ramo a publicar: **`main`**. Build command: vazio. Publish directory: `.` (já vem do `netlify.toml`).
4. Em *Site configuration → Change site name* dar um nome (ex.: `sytalmad-stocks`). O endereço fica `https://sytalmad-stocks.netlify.app`.

Cada push para o `main` publica a nova versão sozinho. **Regra:** nunca se trabalha diretamente no `main`. Cada alteração faz-se num ramo próprio (ex.: `etiquetas-estantes`) e só depois de testada se faz o merge para o `main` (pull request no GitHub); a Netlify pode mostrar esses ramos num endereço à parte (*Branch deploys*) sem mexer no que os tablets usam.

O repositório é **público**, por isso nunca se põem lá dados da fábrica: o Excel, a carga SQL e o `js/demo-dados.js` estão no `.gitignore`. Os dados vivem só no Supabase, protegidos por login.

**No tablet:** Chrome → abrir o endereço → menu ⋮ → *Adicionar ao ecrã principal*. Fica como uma app, em ecrã inteiro. Em Definições dar um nome ao tablet (fica registado em cada movimento).

## Tarefas do dia a dia

| Quero… | Onde |
|---|---|
| Registar uma saída | Picar → picar → quantidade → **Saída** |
| Descarregar uma guia | modo **Entrada** → escrever a guia → picar as caixas (código do fornecedor novo: picar a etiqueta do artigo e dizer quantas unidades tem a caixa) |
| Corrigir um erro acabado de fazer | Picar (último registo) ou Movimentos → **Anular** (30 min) |
| Corrigir um erro antigo | gestor: Movimentos → procurar → **Corrigir** (com motivo) |
| Criar um artigo novo | gestor: Gestão → Artigos → **Novo artigo** (ou picar o código novo lá) |
| Mudar descrição, mínimo ou valor | gestor: Gestão → Artigos → tocar no artigo |
| Saber onde está um artigo | Mapa → picar o artigo (a estante pisca) |
| Pôr artigos numa estante | gestor: Mapa → tocar na estante → *Atribuir artigos* → picar |
| Encomendar | Encomendas → procurar ou **Encomendar** → quantidades → **Enviar por email (Outlook)** (PDF com nº de pedido) |
| Receber uma encomenda | Picar → modo Entrada → campo **Pedido**: o fim do nº que vem na guia → guia → picar as caixas (a Receção mostra o que falta) |
| Imprimir etiquetas | Etiquetas → filtrar → Imprimir |
| Contar uma estante | Inventário → escolher a estante → **Começar a contar** → picar cada artigo (teclado: total contado) → **Terminar e enviar** |
| Acertar o stock depois de uma contagem | gestor: Inventário → **Rever e aprovar** → escolher as diferenças a acertar → **Aprovar** (ou **Rejeitar** com motivo) |

## Plano B: voltar ao Excel

Separador **Exportar** (só gestor):
- **Stock atual** (CSV): uma linha por artigo; o stock atual passa a ser a QT INICIAL de um Excel novo.
- **Movimentos desde uma data**: entradas e saídas para acrescentar às folhas ENTRADA e SAIDA de um Excel parado nessa data. Há botões *Copiar* para colar diretamente nas folhas.

Os anulados não são exportados; as correções saem já corrigidas.

## Desenvolvimento e testes

- Abrir `index.html` num servidor local qualquer (ex.: `python3 -m http.server`) funciona em modo demonstração.
- Para testar com base de dados (esquema, permissões, sincronização, sem rede) há um Supabase falso em `ferramentas/teste-local/` (ver o README dessa pasta).
- O código está comentado em português. Cada ficheiro começa com um resumo do que faz. O `CLAUDE.md` tem o contexto do projeto para continuar o trabalho com o Claude Code.

## Ficheiros

```
index.html                 página única: todos os separadores e janelas
css/app.css                aspeto (no topo: as ideias de design)
js/util.js                 utilitários, códigos de barras Code 128
js/config.js               ligação ao Supabase
js/demo.js                 dados de demonstração
js/dados.js                camada de dados (Supabase, offline, gravações)
js/mapa.js                 mapa 2D do armazém
js/layout-armazem.js       layout real do armazém (fonte única)
js/movimentos.js           ecrã Movimentos (procura, anular, corrigir)
js/gestao.js               Encomendas (pesquisa, email) e Gestão
js/pedido-pdf.js           PDF do pedido de encomenda
img/logo-sytalmad.png      logótipo (PDF dos pedidos)
js/app.js                  ecrã Picar, pistola, etiquetas, exportar, definições, arranque
supabase/schema.sql        base de dados, regras de segurança, vistas
supabase/layout_armazem.sql  layout do armazém para a base de dados (gerado)
docs/                      layout do armazém (descrição + maquete 3D)
ferramentas/layout_para_sql.js       gera supabase/layout_armazem.sql
ferramentas/excel_para_supabase.py   carga inicial a partir do Excel
ferramentas/teste-local/   Supabase falso para testes
vendor/supabase.js         supabase-js 2.120.0 (licença MIT)
vendor/jspdf.umd.min.js    jsPDF 2.5.2 (licença MIT, vendor/jspdf.LICENSE), carregado só ao gerar um PDF
vendor/pdfjs*.js           pdf.js 3.11.174 (Mozilla, licença Apache 2.0, vendor/pdfjs.LICENSE), só para pré-visualizar PDFs
```
