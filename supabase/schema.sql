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
  valor_unit         numeric not null default 0,
  qt_inicial         numeric not null default 0,
  data_stock_inicial date,
  ja_encomendado     boolean not null default false,
  observacoes        text,
  ativo              boolean not null default true,
  atualizado_em      timestamptz not null default now()
);
create index if not exists artigos_localizacao_idx on public.artigos (localizacao_id);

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
    (tipo = 'ENTRADA' and subtipo in ('NORMAL','DEVOLUÇÃO')) or
    (tipo = 'SAIDA'   and subtipo in ('NORMAL','ACERTO')))
);
create index if not exists movimentos_codigo_idx on public.movimentos (codigo);
create index if not exists movimentos_data_idx   on public.movimentos (data);

-- O histórico do Excel tem códigos que não existem no STOCK (ex.: ESQ460).
-- Esses entram como estão; os movimentos novos só aceitam códigos existentes.
create or replace function public.movimentos_valida_codigo() returns trigger
language plpgsql as $$
begin
  if new.origem <> 'excel' and not exists (select 1 from public.artigos where codigo = new.codigo) then
    raise exception 'Código inexistente no STOCK: %', new.codigo using errcode = '23503';
  end if;
  return new;
end $$;
drop trigger if exists movimentos_valida_codigo on public.movimentos;
create trigger movimentos_valida_codigo before insert or update of codigo on public.movimentos
  for each row execute function public.movimentos_valida_codigo();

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
--  Stock calculado (= colunas com fórmulas da folha STOCK)
-- ---------------------------------------------------------------------
create or replace view public.v_stock with (security_invoker = on) as
with hist as (
  select greatest((max(data) - min(data)) / 30.44, 0) as meses,
         max(data) as ult_saida_geral
  from public.movimentos where tipo = 'SAIDA'
), m as (
  select codigo,
         sum(quantidade) filter (where tipo = 'ENTRADA')                          as entradas,
         sum(quantidade) filter (where tipo = 'SAIDA')                            as saidas,
         sum(quantidade) filter (where tipo = 'ENTRADA' and subtipo = 'DEVOLUÇÃO') as devolucoes,
         sum(quantidade) filter (where tipo = 'SAIDA'   and subtipo = 'ACERTO')    as acertos,
         count(*)        filter (where tipo = 'SAIDA')                            as n_saidas,
         max(data)       filter (where tipo = 'SAIDA')                            as ultima_saida,
         max(data)       filter (where tipo = 'ENTRADA')                          as ultima_entrada
  from public.movimentos group by codigo
), s as (
  select a.*, e.codigo as localizacao,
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

-- Movimentos de códigos que não existem no STOCK (para corrigir)
create or replace view public.v_movimentos_orfaos with (security_invoker = on) as
select m.* from public.movimentos m
where not exists (select 1 from public.artigos a where a.codigo = m.codigo);

-- ---------------------------------------------------------------------
--  Segurança (Row Level Security): só utilizadores com login.
--  Movimentos não se editam; só se anulam nos 15 min seguintes, por quem
--  os criou. Correções fazem-se com um movimento contrário (como no Excel).
-- ---------------------------------------------------------------------
alter table public.artigos           enable row level security;
alter table public.movimentos        enable row level security;
alter table public.armazem_elementos enable row level security;
alter table public.definicoes        enable row level security;

drop policy if exists artigos_todos on public.artigos;
create policy artigos_todos on public.artigos for all to authenticated using (true) with check (true);

drop policy if exists elementos_todos on public.armazem_elementos;
create policy elementos_todos on public.armazem_elementos for all to authenticated using (true) with check (true);

drop policy if exists definicoes_todos on public.definicoes;
create policy definicoes_todos on public.definicoes for all to authenticated using (true) with check (true);

drop policy if exists movimentos_ler on public.movimentos;
create policy movimentos_ler on public.movimentos for select to authenticated using (true);
drop policy if exists movimentos_criar on public.movimentos;
create policy movimentos_criar on public.movimentos for insert to authenticated with check (true);
drop policy if exists movimentos_anular on public.movimentos;
create policy movimentos_anular on public.movimentos for delete to authenticated
  using (criado_por = auth.uid() and criado_em > now() - interval '15 minutes');

grant select, insert, update, delete on public.artigos, public.armazem_elementos, public.definicoes to authenticated;
grant select, insert, delete on public.movimentos to authenticated;
grant select on public.v_stock, public.v_movimentos_orfaos to authenticated;
