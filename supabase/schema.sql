-- =====================================================================
--  SYTALMAD · Stocks — esquema da base de dados (Supabase / Postgres)
--  Correr uma vez no Supabase: SQL Editor → New query → colar → Run.
--  Pode ser corrido de novo sem estragar dados (idempotente).
-- =====================================================================

-- ---------------------------------------------------------------------
--  Layout do armazém (mapa 2D). Medidas em metros.
-- ---------------------------------------------------------------------
create table if not exists public.armazem_elementos (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique,             -- o que aparece no mapa e na localização: E1, P3, REC…
  tipo          text not null default 'estante'
                check (tipo in ('estante','palete','zona','parede','porta','texto')),
  rotulo        text,                             -- texto livre (ex.: "Parafusaria")
  x             numeric not null default 0,
  y             numeric not null default 0,
  largura       numeric not null default 2   check (largura > 0),
  profundidade  numeric not null default 0.6 check (profundidade > 0),
  rotacao       int     not null default 0   check (rotacao in (0,90,180,270)),
  niveis        int              default 4   check (niveis is null or niveis between 1 and 20),
  cor           text,
  atualizado_em timestamptz not null default now()
);
-- stock = false: estante que não guarda stock (ex.: R1–R3, material das obras): não se lhe atribuem artigos.
-- tubos: { "nivel": 2, "linhas": 5, "colunas": 13 } → nesse nível a estante tem tubos de arrumação; cada tubo
--   é uma localização própria, guardada em artigos.nivel como letra da linha + nº da coluna (ex.: C7 → A3.C7).
alter table public.armazem_elementos add column if not exists stock boolean not null default true;
alter table public.armazem_elementos add column if not exists tubos jsonb;

-- ---------------------------------------------------------------------
--  Artigos (= folha STOCK, só as colunas que se escrevem à mão)
-- ---------------------------------------------------------------------
create table if not exists public.artigos (
  codigo             text primary key,
  descricao          text not null,
  fornecedor         text,
  localizacao_id     uuid references public.armazem_elementos(id) on delete set null,
  nivel              text,                        -- prateleira / nível dentro da estante
  unidade            text,
  stock_minimo       numeric not null default 0,
  qt_inicial         numeric not null default 0,
  data_stock_inicial date,
  ja_encomendado     boolean not null default false,
  observacoes        text,
  ativo              boolean not null default true,
  atualizado_em      timestamptz not null default now()
);
create index if not exists artigos_localizacao_idx on public.artigos (localizacao_id);

-- ---------------------------------------------------------------------
--  Perfis: 'operador' (armazém) ou 'gestor' (página Gestão, valores €,
--  artigos novos, layout). Quem não tem linha aqui é operador.
--  Para tornar alguém gestor (SQL Editor):
--    insert into public.perfis (user_id, papel)
--    select id, 'gestor' from auth.users where email = 'nome@empresa.pt'
--    on conflict (user_id) do update set papel = excluded.papel;
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  user_id   uuid primary key,
  nome      text,
  papel     text not null default 'operador' check (papel in ('operador','gestor')),
  criado_em timestamptz not null default now()
);
create or replace function public.e_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfis where user_id = auth.uid() and papel = 'gestor')
$$;

-- Valores (€) ficam numa tabela à parte, que só os gestores leem.
create table if not exists public.artigos_custos (
  codigo     text primary key references public.artigos(codigo) on delete cascade,
  valor_unit numeric not null default 0
);

-- ---------------------------------------------------------------------
--  Movimentos (= folhas ENTRADA e SAIDA juntas)
-- ---------------------------------------------------------------------
create table if not exists public.movimentos (
  id            bigint generated always as identity primary key,
  client_id     text not null unique,             -- gerado no tablet: reenviar não duplica
  tipo          text not null check (tipo in ('ENTRADA','SAIDA')),
  subtipo       text not null default 'NORMAL',
  codigo        text not null,
  data          date not null,
  quantidade    numeric not null check (quantidade > 0),
  referencia    text,                             -- ENTRADA: guia de transporte · SAIDA: obra
  cod_documento text,                             -- COD. ENTRADA / COD. SAÍDA
  observacoes   text,
  origem        text not null default 'tablet' check (origem in ('tablet','excel','manual')),
  dispositivo   text,
  criado_por    uuid default auth.uid(),
  criado_em     timestamptz not null default now(),
  constraint movimentos_subtipo_ck check (
    (tipo = 'ENTRADA' and subtipo in ('NORMAL','DEVOLUÇÃO','ACERTO')) or
    (tipo = 'SAIDA'   and subtipo in ('NORMAL','ACERTO')))
);
-- ACERTO também nas entradas: uma contagem de inventário que encontra a mais dá entrada de acerto
-- (a que encontra a menos dá saída de acerto, como no Excel). Volta a criar a regra nas bases já existentes.
alter table public.movimentos drop constraint if exists movimentos_subtipo_ck;
alter table public.movimentos add constraint movimentos_subtipo_ck check (
  (tipo = 'ENTRADA' and subtipo in ('NORMAL','DEVOLUÇÃO','ACERTO')) or
  (tipo = 'SAIDA'   and subtipo in ('NORMAL','ACERTO')));
-- Correções (só gestores) e anulações sem apagar: o movimento fica, riscado, com o motivo.
alter table public.movimentos add column if not exists anulado         boolean not null default false;
alter table public.movimentos add column if not exists anulado_motivo  text;
alter table public.movimentos add column if not exists alterado_em     timestamptz;
alter table public.movimentos add column if not exists alterado_por    uuid;
alter table public.movimentos add column if not exists alterado_motivo text;   -- o cliente envia-o em cada correção
-- Receção contra a encomenda: nº do pedido (encomendas.numero) a que a entrada corresponde
alter table public.movimentos add column if not exists encomenda       text;
create index if not exists movimentos_codigo_idx on public.movimentos (codigo);
create index if not exists movimentos_encomenda_idx on public.movimentos (encomenda) where encomenda is not null;
create index if not exists movimentos_data_idx   on public.movimentos (data);

-- O histórico do Excel tem códigos que não existem no STOCK (ex.: ESQ460).
-- Esses entram como estão; os movimentos novos (e qualquer correção de código) só aceitam códigos existentes.
create or replace function public.movimentos_valida_codigo() returns trigger
language plpgsql as $$
begin
  if (tg_op = 'UPDATE' or new.origem <> 'excel') and not exists (select 1 from public.artigos where codigo = new.codigo) then
    raise exception 'Código inexistente no STOCK: %', new.codigo using errcode = '23503';
  end if;
  return new;
end $$;
drop trigger if exists movimentos_valida_codigo on public.movimentos;
create trigger movimentos_valida_codigo before insert or update of codigo on public.movimentos
  for each row execute function public.movimentos_valida_codigo();

-- Uma saída nunca pode ser maior do que o stock do artigo (o stock nunca fica negativo por
-- causa de uma saída). Vale para saídas novas e para correções de saídas. Não se aplica à carga
-- do Excel (origem 'excel'), que entra como está. Um cadeado por artigo evita que dois tablets,
-- ao mesmo tempo, tirem as mesmas unidades. Stock = como na v_stock (inicial + entradas − saídas).
create or replace function public.movimentos_stock_suficiente() returns trigger
language plpgsql security definer set search_path = public as $$
declare st numeric;
begin
  if new.tipo <> 'SAIDA' or new.anulado or new.origem = 'excel' then return new; end if;
  -- o tablet volta a enviar o mesmo movimento quando não teve resposta: se já existe, é ignorado
  if tg_op = 'INSERT' and exists (select 1 from public.movimentos where client_id = new.client_id) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('stock:' || new.codigo));
  select a.qt_inicial + coalesce((select sum(case when m.tipo = 'ENTRADA' then m.quantidade else -m.quantidade end)
                                  from public.movimentos m
                                  where m.codigo = a.codigo and not m.anulado and m.id is distinct from new.id), 0)
    into st from public.artigos a where a.codigo = new.codigo;
  if st is not null and new.quantidade > st then
    raise exception 'Stock insuficiente de %: há %, a saída é de %. Uma saída não pode ser maior do que o stock.',
      new.codigo, trim_scale(st), trim_scale(new.quantidade) using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists movimentos_stock_suficiente on public.movimentos;
create trigger movimentos_stock_suficiente before insert or update on public.movimentos
  for each row execute function public.movimentos_stock_suficiente();

-- ---------------------------------------------------------------------
--  Histórico de alterações dos movimentos (auditoria). Escrito só pelos
--  triggers: guarda a linha antes e depois, quem, quando e porquê.
-- ---------------------------------------------------------------------
create table if not exists public.movimentos_historico (
  id           bigint generated always as identity primary key,
  movimento_id bigint not null,
  client_id    text,
  acao         text not null check (acao in ('CORRIGIR','ANULAR','REPOR','APAGAR')),
  antes        jsonb,
  depois       jsonb,
  motivo       text,
  feito_por    uuid default auth.uid(),
  feito_em     timestamptz not null default now()
);
create index if not exists movimentos_historico_mov_idx on public.movimentos_historico (movimento_id);

-- Antes de corrigir: exige motivo e carimba quem/quando. Não deixa mudar a origem nem quem criou.
create or replace function public.movimentos_antes_corrigir() returns trigger
language plpgsql as $$
begin
  if coalesce(trim(new.alterado_motivo), '') = '' then
    raise exception 'Indique o motivo da correção' using errcode = '23514';
  end if;
  new.id := old.id; new.client_id := old.client_id; new.origem := old.origem;
  new.criado_por := old.criado_por; new.criado_em := old.criado_em;
  new.alterado_em := now(); new.alterado_por := auth.uid();
  return new;
end $$;
drop trigger if exists movimentos_antes_corrigir on public.movimentos;
create trigger movimentos_antes_corrigir before update on public.movimentos
  for each row execute function public.movimentos_antes_corrigir();

-- Depois de corrigir/anular/apagar: escreve no histórico (security definer: os utilizadores não escrevem lá diretamente).
create or replace function public.movimentos_registar_historico() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into public.movimentos_historico (movimento_id, client_id, acao, antes, motivo)
    values (old.id, old.client_id, 'APAGAR', to_jsonb(old), 'Anulado por quem registou (dentro de 30 min)');
    return old;
  end if;
  insert into public.movimentos_historico (movimento_id, client_id, acao, antes, depois, motivo)
  values (new.id, new.client_id,
          case when new.anulado and not old.anulado then 'ANULAR' when old.anulado and not new.anulado then 'REPOR' else 'CORRIGIR' end,
          to_jsonb(old), to_jsonb(new), coalesce(new.anulado_motivo, new.alterado_motivo));
  return new;
end $$;
drop trigger if exists movimentos_registar_historico on public.movimentos;
create trigger movimentos_registar_historico after update or delete on public.movimentos
  for each row execute function public.movimentos_registar_historico();

-- ---------------------------------------------------------------------
--  Definições gerais (tamanho do armazém, etc.)
-- ---------------------------------------------------------------------
create table if not exists public.definicoes (
  chave text primary key,
  valor jsonb not null
);
insert into public.definicoes (chave, valor)
values ('armazem', '{"largura": 40, "profundidade": 25}')
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------
--  Fornecedores (email para as encomendas) e pedidos de encomenda (por confirmar / enviados)
-- ---------------------------------------------------------------------
create table if not exists public.fornecedores (
  nome          text primary key,                 -- igual ao campo fornecedor dos artigos
  email         text,
  cc            text,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.encomendas (
  id         bigint generated always as identity primary key,
  client_id  text not null unique,
  fornecedor text not null,
  email      text,
  linhas     jsonb not null,                      -- [{"codigo":…, "descricao":…, "quantidade":…}]
  criado_por uuid default auth.uid(),
  criado_em  timestamptz not null default now()
);
create index if not exists encomendas_criado_idx on public.encomendas (criado_em desc);

-- Dados para o PDF do pedido (acrescentados depois: "add column if not exists")
alter table public.fornecedores add column if not exists nif        text;
alter table public.fornecedores add column if not exists morada     text;   -- rua e número
alter table public.fornecedores add column if not exists localidade text;   -- código postal e localidade
alter table public.fornecedores add column if not exists telefone   text;
alter table public.encomendas   add column if not exists numero      text;  -- Nº do pedido (gerado abaixo)
alter table public.encomendas   add column if not exists prazo       date;
alter table public.encomendas   add column if not exists referencia  text;
alter table public.encomendas   add column if not exists observacoes text;
create unique index if not exists encomendas_numero_idx on public.encomendas (numero);
-- Estado do pedido: 'pendente' = número dado e PDF/email preparados, mas ainda ninguém
-- confirmou que foi enviado; 'enviado' = confirmado. Só os enviados contam como pedidos.
-- Os pedidos antigos (de antes desta coluna) ficam 'enviado'.
alter table public.encomendas   add column if not exists estado      text not null default 'enviado';
alter table public.encomendas   add column if not exists enviado_em  timestamptz;
alter table public.encomendas   add column if not exists enviado_por uuid;
-- Cópia dos dados que saíram no PDF (fornecedor e morada de entrega), para o voltar a
-- gerar igual mesmo que a ficha do fornecedor mude depois.
alter table public.encomendas   add column if not exists dados_pdf   jsonb;
-- Nome (ou email) de quem criou e de quem confirmou o envio, para se ver no ecrã
-- (os operadores não podem ler os perfis dos outros, por isso guarda-se aqui o texto).
alter table public.encomendas   add column if not exists criado_por_nome  text;
alter table public.encomendas   add column if not exists enviado_por_nome text;
-- Receção: um gestor pode fechar um pedido enviado mesmo sem ter chegado tudo
-- (ex.: o fornecedor já não envia o resto). Ver fechar_rececao() mais abaixo.
alter table public.encomendas   add column if not exists rececao_fechada_em       timestamptz;
alter table public.encomendas   add column if not exists rececao_fechada_por      uuid;
alter table public.encomendas   add column if not exists rececao_fechada_por_nome text;
alter table public.encomendas   add column if not exists rececao_motivo           text;
alter table public.encomendas drop constraint if exists encomendas_estado_ck;
alter table public.encomendas add constraint encomendas_estado_ck check (estado in ('pendente', 'enviado'));

-- Nº do pedido: A + ano + mês + sequência do mês com 3 algarismos (A202612001, A202612002…).
-- O "A" (de armazém) distingue-os dos pedidos feitos no programa de gestão.
-- É gerado aqui, com um cadeado, para dois tablets nunca darem o mesmo número.
-- Nome de quem está ligado: o nome do perfil ou, se não tiver, o email do login
create or replace function public.nome_utilizador() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim((select nome from public.perfis where user_id = auth.uid())), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::json->>'email')
$$;

create or replace function public.encomendas_numero() returns trigger
language plpgsql as $$
declare pref text := 'A' || to_char(now() at time zone 'Europe/Lisbon', 'YYYYMM'); n int;
begin
  perform pg_advisory_xact_lock(hashtext('encomendas_numero'));
  select coalesce(max(substr(numero, 8)::int), 0) + 1 into n
    from public.encomendas where numero like pref || '%' and substr(numero, 8) ~ '^[0-9]+$';
  new.numero := pref || lpad(n::text, 3, '0');
  new.criado_por := auth.uid(); new.criado_em := now(); new.criado_por_nome := public.nome_utilizador();
  if new.estado = 'enviado' then new.enviado_em := now(); new.enviado_por := auth.uid(); new.enviado_por_nome := new.criado_por_nome;
  else new.enviado_em := null; new.enviado_por := null; new.enviado_por_nome := null; end if;
  return new;
end $$;
drop trigger if exists encomendas_numero on public.encomendas;
create trigger encomendas_numero before insert on public.encomendas
  for each row execute function public.encomendas_numero();

-- Alterar um pedido: só enquanto está 'pendente' (a app muda as linhas mantendo o número,
-- ou marca-o como enviado). Depois de enviado fica fechado. O número, quem criou e
-- quando não se mudam; a data e quem confirmou o envio são postos aqui.
create or replace function public.encomendas_alterar() returns trigger
language plpgsql as $$
begin
  if old.estado = 'enviado' then
    -- depois de enviado só muda a receção (fechar / reabrir, pela função fechar_rececao)
    if (to_jsonb(new) - array['rececao_fechada_em','rececao_fechada_por','rececao_fechada_por_nome','rececao_motivo'])
       = (to_jsonb(old) - array['rececao_fechada_em','rececao_fechada_por','rececao_fechada_por_nome','rececao_motivo']) then return new; end if;
    raise exception 'O pedido % já foi enviado: não se pode alterar.', old.numero;
  end if;
  new.client_id := old.client_id; new.numero := old.numero;
  new.criado_por := old.criado_por; new.criado_em := old.criado_em; new.criado_por_nome := old.criado_por_nome;
  if new.estado = 'enviado' then new.enviado_em := now(); new.enviado_por := auth.uid(); new.enviado_por_nome := public.nome_utilizador();
  else new.enviado_em := null; new.enviado_por := null; new.enviado_por_nome := null; end if;
  return new;
end $$;
drop trigger if exists encomendas_alterar on public.encomendas;
create trigger encomendas_alterar before update on public.encomendas
  for each row execute function public.encomendas_alterar();

-- Pedidos de antes destas colunas: preenche quem criou/enviou a partir dos perfis e dos logins
-- (só se a tabela auth.users existir, como no Supabase; só mexe nos que estão vazios).
do $$ begin
  if to_regclass('auth.users') is not null then
    alter table public.encomendas disable trigger encomendas_alterar;
    update public.encomendas e set criado_por_nome = coalesce(nullif(trim(p.nome), ''), u.email)
      from auth.users u left join public.perfis p on p.user_id = u.id
      where e.criado_por = u.id and e.criado_por_nome is null;
    update public.encomendas e set enviado_por_nome = coalesce(nullif(trim(p.nome), ''), u.email)
      from auth.users u left join public.perfis p on p.user_id = u.id
      where e.enviado_por = u.id and e.enviado_por_nome is null;
    alter table public.encomendas enable trigger encomendas_alterar;
  end if;
end $$;

-- ---------------------------------------------------------------------
--  Receção contra a encomenda (separador Receção: operadores e gestores)
--  Quando a mercadoria chega, o operador abre o pedido enviado, pica o que
--  chegou e regista as entradas ligadas ao pedido (movimentos.encomenda).
--  Recebido de cada artigo = soma dessas entradas (não anuladas): v_rececao.
--  Se o resto já não vem, um gestor fecha a receção com motivo (fechar_rececao).
-- ---------------------------------------------------------------------
create or replace function public.movimentos_encomenda_valida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.encomenda is null then return new; end if;
  -- correção de outro campo de uma entrada já ligada: não volta a verificar
  if tg_op = 'UPDATE' and new.encomenda is not distinct from old.encomenda and new.codigo = old.codigo then return new; end if;
  if new.tipo <> 'ENTRADA' then raise exception 'Só as entradas se ligam a um pedido de encomenda' using errcode = '23514'; end if;
  if not exists (select 1 from public.encomendas e, jsonb_array_elements(e.linhas) l
                 where e.numero = new.encomenda and e.estado = 'enviado' and l->>'codigo' = new.codigo) then
    raise exception 'O artigo % não está no pedido % (ou o pedido ainda não foi enviado)', new.codigo, new.encomenda using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists movimentos_encomenda_valida on public.movimentos;
create trigger movimentos_encomenda_valida before insert or update on public.movimentos
  for each row execute function public.movimentos_encomenda_valida();

-- Fechar a receção de um pedido enviado (com motivo) ou reabri-la. Só gestores.
create or replace function public.fechar_rececao(p_numero text, p_motivo text default null, p_reabrir boolean default false)
returns public.encomendas
language plpgsql security definer set search_path = public as $$
declare e public.encomendas;
begin
  if not public.e_gestor() then raise exception 'Só um gestor faz a receção das encomendas' using errcode = '42501'; end if;
  select * into e from public.encomendas where numero = p_numero for update;
  if not found then raise exception 'Pedido % inexistente', p_numero using errcode = '02000'; end if;
  if e.estado <> 'enviado' then raise exception 'O pedido % ainda não foi enviado', p_numero using errcode = '23514'; end if;
  if p_reabrir then
    update public.encomendas set rececao_fechada_em = null, rececao_fechada_por = null, rececao_fechada_por_nome = null, rececao_motivo = null
     where id = e.id returning * into e;
  else
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Indique o motivo (ex.: o fornecedor já não envia o resto)' using errcode = '23514'; end if;
    update public.encomendas set rececao_fechada_em = now(), rececao_fechada_por = auth.uid(), rececao_fechada_por_nome = public.nome_utilizador(),
           rececao_motivo = trim(p_motivo) where id = e.id returning * into e;
  end if;
  return e;
end $$;
revoke execute on function public.fechar_rececao(text, text, boolean) from public, anon;
grant execute on function public.fechar_rececao(text, text, boolean) to authenticated;

-- ---------------------------------------------------------------------
--  Códigos de barras dos fornecedores: as caixas chegam com o código do
--  fornecedor (ex.: EAN). Na primeira leitura o operador diz a que artigo
--  corresponde e quantas unidades vale cada leitura (ex.: caixa de 50).
--  Daí em diante, picar esse código é o mesmo que picar o artigo.
-- ---------------------------------------------------------------------
create table if not exists public.codigos_fornecedor (
  codigo_barras text primary key,                 -- como a pistola o lê (normalizado no tablet: maiúsculas, sem acentos)
  artigo        text not null references public.artigos(codigo) on delete cascade on update cascade,
  unidades      numeric not null default 1 check (unidades > 0),   -- unidades por leitura
  criado_por    uuid default auth.uid(),
  criado_em     timestamptz not null default now()
);
create index if not exists codigos_fornecedor_artigo_idx on public.codigos_fornecedor (artigo);

-- Quem associou fica registado (não se pode fingir outro) e o código não pode ser o de um artigo.
create or replace function public.codigos_fornecedor_valida() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then new.criado_por := auth.uid(); new.criado_em := now();
  else new.criado_por := old.criado_por; new.criado_em := old.criado_em; end if;
  if left(new.codigo_barras, 1) = '#' then
    raise exception 'O código % está reservado para os comandos da pistola', new.codigo_barras using errcode = '22023';
  end if;
  if exists (select 1 from public.artigos where upper(codigo) = upper(new.codigo_barras)) then
    raise exception 'O código % já é o código de um artigo', new.codigo_barras using errcode = '23505';
  end if;
  return new;
end $$;
drop trigger if exists codigos_fornecedor_valida on public.codigos_fornecedor;
create trigger codigos_fornecedor_valida before insert or update on public.codigos_fornecedor
  for each row execute function public.codigos_fornecedor_valida();

-- ---------------------------------------------------------------------
--  Stock calculado (= colunas com fórmulas da folha STOCK)
-- ---------------------------------------------------------------------
drop view if exists public.v_movimentos_orfaos, public.v_stock, public.v_rececao;
alter table public.artigos drop column if exists valor_unit;     -- versões antigas do esquema
create view public.v_stock with (security_invoker = on) as
with hist as (
  select greatest((max(data) - min(data)) / 30.44, 0) as meses,
         max(data) as ult_saida_geral
  from public.movimentos where tipo = 'SAIDA' and not anulado
), m as (
  select codigo,
         sum(quantidade) filter (where tipo = 'ENTRADA')                          as entradas,
         sum(quantidade) filter (where tipo = 'SAIDA')                            as saidas,
         sum(quantidade) filter (where tipo = 'ENTRADA' and subtipo = 'DEVOLUÇÃO') as devolucoes,
         sum(quantidade) filter (where tipo = 'SAIDA'   and subtipo = 'ACERTO')    as acertos,
         count(*)        filter (where tipo = 'SAIDA')                            as n_saidas,
         max(data)       filter (where tipo = 'SAIDA')                            as ultima_saida,
         max(data)       filter (where tipo = 'ENTRADA')                          as ultima_entrada
  from public.movimentos where not anulado group by codigo        -- os anulados não contam
), s as (
  select a.*, c.valor_unit, e.codigo as localizacao,
         coalesce(m.entradas, 0)   as entradas,
         coalesce(m.saidas, 0)     as saidas,
         coalesce(m.devolucoes, 0) as devolucoes,
         coalesce(m.acertos, 0)    as acertos,
         coalesce(m.n_saidas, 0)   as n_saidas,
         m.ultima_saida,
         m.ultima_entrada,
         a.qt_inicial + coalesce(m.entradas, 0) - coalesce(m.saidas, 0) as stock_atual
  from public.artigos a
  left join m on m.codigo = a.codigo
  left join public.artigos_custos c on c.codigo = a.codigo      -- operadores: sem linhas (RLS) → valor vazio
  left join public.armazem_elementos e on e.id = a.localizacao_id
)
select s.*,
  case when s.stock_atual < 0 then 'NEGATIVO'
       when s.stock_minimo <= 0 then 'A ESGOTAR'
       when s.stock_atual < s.stock_minimo then 'ENCOMENDAR'
       else 'OK' end                                                         as estado,
  round(s.stock_atual * s.valor_unit, 2)                                     as valor_total,
  case when hist.meses > 0
       then round(greatest(0, s.saidas - s.devolucoes) / hist.meses, 2) else 0 end as consumo_mes,
  case when s.stock_atual <= 0 then null
       when s.n_saidas = 0 then 'SEM SAÍDAS'
       when hist.ult_saida_geral - s.ultima_saida > 180 then 'PARADO >6M'
       else 'ATIVO' end                                                      as rotacao
from s cross join hist;

-- Receção: quanto já chegou de cada artigo de cada pedido (entradas ligadas ao pedido, não anuladas)
create view public.v_rececao with (security_invoker = on) as
select m.encomenda as numero, m.codigo, sum(m.quantidade) as recebido, max(m.data) as ultima
from public.movimentos m
where m.encomenda is not null and m.tipo = 'ENTRADA' and not m.anulado
group by m.encomenda, m.codigo;

-- Movimentos de códigos que não existem no STOCK (para corrigir)
create view public.v_movimentos_orfaos with (security_invoker = on) as
select m.* from public.movimentos m
where not m.anulado and not exists (select 1 from public.artigos a where a.codigo = m.codigo);

-- ---------------------------------------------------------------------
--  Segurança (Row Level Security): só utilizadores com login.
--  Movimentos: quem registou pode anular (apagar) nos 30 min seguintes.
--  Depois disso só um gestor corrige ou anula, sempre com motivo e histórico.
-- ---------------------------------------------------------------------
alter table public.artigos           enable row level security;
alter table public.artigos_custos    enable row level security;
alter table public.perfis            enable row level security;
alter table public.movimentos        enable row level security;
alter table public.armazem_elementos enable row level security;
alter table public.definicoes        enable row level security;

-- Perfis: cada um vê o seu; gestores veem todos. Alterar só no SQL Editor.
drop policy if exists perfis_ler on public.perfis;
create policy perfis_ler on public.perfis for select to authenticated using (user_id = auth.uid() or public.e_gestor());

-- Artigos: todos leem; criar/apagar só gestor. Operadores só mudam o "já encomendado"
-- (a localização no mapa só os gestores atribuem).
drop policy if exists artigos_todos on public.artigos;
drop policy if exists artigos_ler on public.artigos;
create policy artigos_ler on public.artigos for select to authenticated using (true);
drop policy if exists artigos_criar on public.artigos;
create policy artigos_criar on public.artigos for insert to authenticated with check (public.e_gestor());
drop policy if exists artigos_apagar on public.artigos;
create policy artigos_apagar on public.artigos for delete to authenticated using (public.e_gestor());
drop policy if exists artigos_alterar on public.artigos;
create policy artigos_alterar on public.artigos for update to authenticated using (true) with check (true);

create or replace function public.artigos_protege() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  -- gestor, outro trigger, ou SQL corrido diretamente na base de dados (SQL Editor: sem utilizador da app)
  if pg_trigger_depth() > 1 or public.e_gestor() or auth.uid() is null then return new; end if;
  if new.localizacao_id is distinct from old.localizacao_id or new.nivel is distinct from old.nivel then
    raise exception 'Só um gestor pode atribuir localizações (artigo %)', old.codigo using errcode = '42501';
  end if;
  if (to_jsonb(new) - 'ja_encomendado' - 'atualizado_em')
     <> (to_jsonb(old) - 'ja_encomendado' - 'atualizado_em') then
    raise exception 'Só um gestor pode alterar os dados do artigo %', old.codigo using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists artigos_protege on public.artigos;
create trigger artigos_protege before update on public.artigos
  for each row execute function public.artigos_protege();

-- Artigos só em localizações de stock: uma estante com stock = false (R1–R3, obras) não recebe artigos.
-- Vale para todos (também para o SQL Editor), para não ficar stock escondido numa estante das obras.
create or replace function public.artigos_local_stock() returns trigger
language plpgsql as $$
begin
  if new.localizacao_id is not null and (tg_op = 'INSERT' or new.localizacao_id is distinct from old.localizacao_id)
     and exists (select 1 from public.armazem_elementos e where e.id = new.localizacao_id and not e.stock) then
    raise exception 'A localização % não guarda stock (artigo %)',
      (select codigo from public.armazem_elementos where id = new.localizacao_id), new.codigo using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists artigos_local_stock on public.artigos;
create trigger artigos_local_stock before insert or update on public.artigos
  for each row execute function public.artigos_local_stock();

drop policy if exists custos_gestor on public.artigos_custos;
create policy custos_gestor on public.artigos_custos for all to authenticated using (public.e_gestor()) with check (public.e_gestor());

-- Layout do armazém: todos veem; só gestores alteram.
drop policy if exists elementos_todos on public.armazem_elementos;
drop policy if exists elementos_ler on public.armazem_elementos;
create policy elementos_ler on public.armazem_elementos for select to authenticated using (true);
drop policy if exists elementos_gestor on public.armazem_elementos;
create policy elementos_gestor on public.armazem_elementos for all to authenticated using (public.e_gestor()) with check (public.e_gestor());

drop policy if exists definicoes_todos on public.definicoes;
drop policy if exists definicoes_ler on public.definicoes;
create policy definicoes_ler on public.definicoes for select to authenticated using (true);
drop policy if exists definicoes_gestor on public.definicoes;
create policy definicoes_gestor on public.definicoes for all to authenticated using (public.e_gestor()) with check (public.e_gestor());

drop policy if exists movimentos_ler on public.movimentos;
create policy movimentos_ler on public.movimentos for select to authenticated using (true);
drop policy if exists movimentos_criar on public.movimentos;
create policy movimentos_criar on public.movimentos for insert to authenticated with check (true);
drop policy if exists movimentos_anular on public.movimentos;
create policy movimentos_anular on public.movimentos for delete to authenticated
  using (criado_por = auth.uid() and criado_em > now() - interval '30 minutes');
drop policy if exists movimentos_corrigir on public.movimentos;
create policy movimentos_corrigir on public.movimentos for update to authenticated
  using (public.e_gestor()) with check (public.e_gestor());

alter table public.movimentos_historico enable row level security;
drop policy if exists historico_gestor on public.movimentos_historico;
create policy historico_gestor on public.movimentos_historico for select to authenticated using (public.e_gestor());

-- Fornecedores e encomendas: quem encomenda (operador ou gestor) guarda o email e regista o pedido.
alter table public.fornecedores enable row level security;
alter table public.encomendas   enable row level security;
drop policy if exists fornecedores_todos on public.fornecedores;
create policy fornecedores_todos on public.fornecedores for all to authenticated using (true) with check (true);
drop policy if exists encomendas_ler on public.encomendas;
create policy encomendas_ler on public.encomendas for select to authenticated using (true);
drop policy if exists encomendas_criar on public.encomendas;
create policy encomendas_criar on public.encomendas for insert to authenticated with check (true);
-- Pedido por confirmar: quem o criou ou um gestor marca-o como enviado (ou muda-o) ou anula-o
-- (apaga-o: se não foi enviado, não é pedido). Os enviados não se mudam nem se apagam.
drop policy if exists encomendas_alterar on public.encomendas;
create policy encomendas_alterar on public.encomendas for update to authenticated
  using (estado = 'pendente' and (public.e_gestor() or criado_por = auth.uid())) with check (true);
drop policy if exists encomendas_apagar on public.encomendas;
create policy encomendas_apagar on public.encomendas for delete to authenticated
  using (estado = 'pendente' and (public.e_gestor() or criado_por = auth.uid()));

-- Códigos do fornecedor: todos leem e associam (é à porta que se descobrem);
-- mudar ou desligar só quem o associou ou um gestor.
alter table public.codigos_fornecedor enable row level security;
drop policy if exists codforn_ler on public.codigos_fornecedor;
create policy codforn_ler on public.codigos_fornecedor for select to authenticated using (true);
drop policy if exists codforn_criar on public.codigos_fornecedor;
create policy codforn_criar on public.codigos_fornecedor for insert to authenticated with check (true);
drop policy if exists codforn_alterar on public.codigos_fornecedor;
create policy codforn_alterar on public.codigos_fornecedor for update to authenticated
  using (public.e_gestor() or criado_por = auth.uid()) with check (true);
drop policy if exists codforn_apagar on public.codigos_fornecedor;
create policy codforn_apagar on public.codigos_fornecedor for delete to authenticated
  using (public.e_gestor() or criado_por = auth.uid());

-- "Já encomendado" desliga-se sozinho quando uma entrada põe o stock no mínimo.
create or replace function public.movimentos_encomenda_chegou() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.artigos a set ja_encomendado = false
  where a.codigo = new.codigo and a.ja_encomendado
    and a.qt_inicial + coalesce((select sum(case when m.tipo = 'ENTRADA' then m.quantidade else -m.quantidade end)
                                 from public.movimentos m where m.codigo = a.codigo and not m.anulado), 0) >= a.stock_minimo;
  return null;
end $$;
drop trigger if exists movimentos_encomenda_chegou on public.movimentos;
create trigger movimentos_encomenda_chegou after insert on public.movimentos
  for each row when (new.tipo = 'ENTRADA' and new.origem <> 'excel') execute function public.movimentos_encomenda_chegou();

revoke all on public.artigos, public.artigos_custos, public.perfis, public.armazem_elementos, public.definicoes, public.movimentos,
  public.fornecedores, public.encomendas from anon;
grant select, insert, update on public.fornecedores to authenticated;
grant select, insert, update, delete on public.encomendas to authenticated;
revoke all on public.codigos_fornecedor from anon;
grant select, insert, update, delete on public.codigos_fornecedor to authenticated;
grant select, insert, update, delete on public.artigos, public.artigos_custos, public.armazem_elementos, public.definicoes to authenticated;
grant select on public.perfis to authenticated;
grant select, insert, update, delete on public.movimentos to authenticated;
grant select on public.movimentos_historico to authenticated;
revoke all on public.movimentos_historico from anon;
grant select on public.v_stock, public.v_movimentos_orfaos, public.v_rececao to authenticated;

-- ---------------------------------------------------------------------
--  Contagens de inventário
--  Conta-se uma estante (ou artigos à escolha) e compara-se com o stock do
--  sistema. O tablet guarda a contagem enquanto se conta e envia-a no fim:
--  fica 'por_aprovar'. Quem conta não vê o stock do sistema (contagem "às
--  cegas"); o stock do sistema é calculado aqui, no momento em que cada
--  artigo foi contado. Um gestor revê as diferenças e aprova os acertos:
--  cada diferença aprovada vira um movimento de ACERTO (entrada se sobra,
--  saída se falta) com a referência "Inventário <nº>". Ou rejeita, com motivo.
--  Número: I + ano + mês + 3 algarismos (I202612001), como nos pedidos.
-- ---------------------------------------------------------------------
create table if not exists public.contagens (
  id               bigint generated always as identity primary key,
  client_id        text not null unique,          -- gerado no tablet: reenviar não duplica
  numero           text unique,
  zona             text,                           -- código da estante/palete/zona contada (vazio = artigos à escolha)
  linhas           jsonb not null,                 -- [{codigo, contado, contado_em, sistema, acertado}]
  estado           text not null default 'por_aprovar' check (estado in ('por_aprovar','aprovada','rejeitada')),
  iniciado_em      timestamptz,                    -- quando se começou a contar (no tablet)
  criado_por       uuid default auth.uid(),
  criado_por_nome  text,
  criado_em        timestamptz not null default now(),
  fechado_por      uuid,
  fechado_por_nome text,
  fechado_em       timestamptz,
  motivo           text                            -- obrigatório ao rejeitar
);
create index if not exists contagens_criado_idx on public.contagens (criado_em desc);

-- Stock de um artigo num momento: como na v_stock, só com os movimentos registados até lá.
-- (Um artigo contado às 10h e uma saída registada às 10h05 não contam como diferença.)
create or replace function public.stock_em(p_codigo text, p_em timestamptz) returns numeric
language sql stable security definer set search_path = public as $$
  select a.qt_inicial + coalesce((select sum(case when m.tipo = 'ENTRADA' then m.quantidade else -m.quantidade end)
                                  from public.movimentos m
                                  where m.codigo = a.codigo and not m.anulado and m.criado_em <= p_em), 0)
  from public.artigos a where a.codigo = p_codigo
$$;

-- Ao enviar: dá o número, carimba quem contou e calcula o stock do sistema de cada linha.
-- Não se pode enviar já aprovada nem com artigos repetidos ou inexistentes.
create or replace function public.contagens_criar() returns trigger
language plpgsql security definer set search_path = public as $$
declare pref text := 'I' || to_char(now() at time zone 'Europe/Lisbon', 'YYYYMM'); n int;
        l jsonb; novas jsonb := '[]'::jsonb; vistos text[] := '{}'; cod text; qt numeric; em timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('contagens_numero'));
  select coalesce(max(substr(numero, 8)::int), 0) + 1 into n
    from public.contagens where numero like pref || '%' and substr(numero, 8) ~ '^[0-9]+$';
  new.numero := pref || lpad(n::text, 3, '0');
  new.estado := 'por_aprovar'; new.criado_por := auth.uid(); new.criado_em := now(); new.criado_por_nome := public.nome_utilizador();
  new.fechado_por := null; new.fechado_por_nome := null; new.fechado_em := null; new.motivo := null;
  if jsonb_typeof(new.linhas) is distinct from 'array' or jsonb_array_length(new.linhas) = 0 then
    raise exception 'A contagem não tem artigos' using errcode = '23514';
  end if;
  for l in select * from jsonb_array_elements(new.linhas) loop
    cod := l->>'codigo'; qt := (l->>'contado')::numeric;
    if cod = any(vistos) then raise exception 'Artigo % repetido na contagem', cod using errcode = '23505'; end if;
    vistos := vistos || cod;
    if not exists (select 1 from public.artigos where codigo = cod) then
      raise exception 'Código inexistente no STOCK: %', cod using errcode = '23503';
    end if;
    if qt is null or qt < 0 then raise exception 'Quantidade contada inválida em %', cod using errcode = '23514'; end if;
    em := least(coalesce((l->>'contado_em')::timestamptz, now()), now());
    novas := novas || jsonb_build_object('codigo', cod, 'contado', qt, 'contado_em', em, 'sistema', public.stock_em(cod, em), 'acertado', false);
  end loop;
  new.linhas := novas;
  return new;
end $$;
drop trigger if exists contagens_criar on public.contagens;
create trigger contagens_criar before insert on public.contagens
  for each row execute function public.contagens_criar();

-- Aprovar (p_aprovar = true) ou rejeitar uma contagem por aprovar. Só gestores.
-- p_codigos: artigos cuja diferença se acerta (os outros ficam como estão).
-- Cada acerto é um movimento com client_id "inv-<nº>-<código>" (não se repete).
create or replace function public.fechar_contagem(p_id bigint, p_aprovar boolean, p_codigos text[] default '{}', p_motivo text default null)
returns public.contagens
language plpgsql security definer set search_path = public as $$
declare c public.contagens; l jsonb; novas jsonb := '[]'::jsonb; dif numeric;
begin
  if not public.e_gestor() then raise exception 'Só um gestor aprova contagens de inventário' using errcode = '42501'; end if;
  select * into c from public.contagens where id = p_id for update;
  if not found then raise exception 'Contagem inexistente' using errcode = '02000'; end if;
  if c.estado <> 'por_aprovar' then raise exception 'A contagem % já foi fechada', c.numero using errcode = '23514'; end if;
  if not p_aprovar and coalesce(trim(p_motivo), '') = '' then raise exception 'Indique o motivo da rejeição' using errcode = '23514'; end if;
  for l in select * from jsonb_array_elements(c.linhas) loop
    dif := (l->>'contado')::numeric - (l->>'sistema')::numeric;
    if p_aprovar and dif <> 0 and (l->>'codigo') = any(coalesce(p_codigos, '{}')) then
      insert into public.movimentos (client_id, tipo, subtipo, codigo, data, quantidade, referencia, observacoes, origem, dispositivo)
      values ('inv-' || c.numero || '-' || (l->>'codigo'), case when dif > 0 then 'ENTRADA' else 'SAIDA' end, 'ACERTO', l->>'codigo',
              (now() at time zone 'Europe/Lisbon')::date, abs(dif), 'Inventário ' || c.numero,
              'Contado ' || trim_scale((l->>'contado')::numeric) || ', sistema ' || trim_scale((l->>'sistema')::numeric), 'manual', 'inventário');
      l := l || jsonb_build_object('acertado', true);
    end if;
    novas := novas || l;
  end loop;
  update public.contagens set estado = case when p_aprovar then 'aprovada' else 'rejeitada' end, linhas = novas,
         fechado_por = auth.uid(), fechado_por_nome = public.nome_utilizador(), fechado_em = now(), motivo = nullif(trim(p_motivo), '')
   where id = p_id returning * into c;
  return c;
end $$;

-- Todos veem e enviam contagens; alterar só pela função acima (gestores). Não se apagam.
alter table public.contagens enable row level security;
drop policy if exists contagens_ler on public.contagens;
create policy contagens_ler on public.contagens for select to authenticated using (true);
drop policy if exists contagens_criar on public.contagens;
create policy contagens_criar on public.contagens for insert to authenticated with check (true);
revoke all on public.contagens from anon;
grant select, insert on public.contagens to authenticated;
revoke execute on function public.fechar_contagem(bigint, boolean, text[], text) from public, anon;
grant execute on function public.fechar_contagem(bigint, boolean, text[], text) to authenticated;
revoke execute on function public.stock_em(text, timestamptz) from public, anon;
grant execute on function public.stock_em(text, timestamptz) to authenticated;
