-- Layout do armazém (gerado por ferramentas/layout_para_sql.js a partir de js/layout-armazem.js; não editar à mão)
-- Correr no SQL Editor do Supabase depois do schema.sql. Pode correr-se várias vezes.
-- 39 estantes, 15 lugares de palete, zonas, porta e paredes.
begin;

insert into public.definicoes (chave, valor)
values ('armazem', '{"largura":20,"profundidade":10}')
on conflict (chave) do update set valor = excluded.valor;

-- elementos que deixaram de existir (os artigos que lá estavam ficam sem localização)
delete from public.armazem_elementos where codigo in ('E4', 'F2', 'F3', 'F4', 'R');

insert into public.armazem_elementos (codigo, tipo, rotulo, x, y, largura, profundidade, rotacao, niveis, cor, stock, tubos) values
  ('A1', 'estante', null, 0, 1, 0.9, 2.8, 0, 3, null, true, null),
  ('A2', 'estante', null, 0.3, 0, 2.8, 0.9, 0, 3, null, true, null),
  ('A3', 'estante', 'Nível 2: 65 tubos', 3.1, 0, 1.5, 0.9, 0, 2, null, true, '{"nivel":2,"linhas":5,"colunas":13}'::jsonb),
  ('A4', 'estante', null, 15.25, 0, 1.9, 0.9, 0, 2, null, true, null),
  ('A5', 'estante', null, 17.15, 0, 1.9, 0.9, 0, 2, null, true, null),
  ('A6', 'estante', null, 19.1, 0.4, 0.9, 2.8, 0, 2, null, true, null),
  ('B1', 'estante', null, 10.5, 4.1, 2.8, 0.9, 0, 2, null, true, null),
  ('B2', 'estante', null, 13.3, 4.56, 0.9, 0.44, 0, 4, null, true, null),
  ('B3', 'estante', null, 14.2, 4.6, 0.8, 0.4, 0, 4, null, true, null),
  ('C1', 'estante', null, 15, 5.5, 0.4, 0.8, 0, 4, null, true, null),
  ('C2', 'estante', null, 15, 6.3, 0.6, 1.8, 0, 4, null, true, null),
  ('C3', 'estante', null, 15, 8.1, 0.6, 1.8, 0, 4, null, true, null),
  ('D1', 'estante', null, 16.85, 4, 0.6, 1.8, 0, 4, null, true, null),
  ('D2', 'estante', null, 16.85, 5.8, 0.6, 1.8, 0, 4, null, true, null),
  ('D3', 'estante', null, 16.85, 7.6, 0.6, 1.8, 0, 4, null, true, null),
  ('E1', 'estante', null, 17.45, 4, 0.6, 1.8, 0, 4, null, true, null),
  ('E2', 'estante', null, 17.45, 5.8, 0.6, 1.8, 0, 4, null, true, null),
  ('E3', 'estante', null, 17.45, 7.6, 0.6, 1.8, 0, 4, null, true, null),
  ('F1', 'estante', null, 19.55, 3.25, 0.45, 1.2, 0, 4, null, true, null),
  ('G1', 'estante', null, 2.22, 4, 0.45, 1.2, 0, 4, null, true, null),
  ('G2', 'estante', null, 2.22, 5.2, 0.45, 1.2, 0, 4, null, true, null),
  ('G3', 'estante', null, 2.22, 6.4, 0.45, 1.2, 0, 4, null, true, null),
  ('G4', 'estante', null, 2.22, 7.6, 0.45, 1.2, 0, 4, null, true, null),
  ('G5', 'estante', null, 2.27, 8.8, 0.4, 0.8, 0, 4, null, true, null),
  ('H1', 'estante', null, 2.67, 4, 0.46, 0.9, 0, 4, null, true, null),
  ('H2', 'estante', null, 2.67, 4.9, 0.46, 0.9, 0, 4, null, true, null),
  ('H3', 'estante', null, 2.67, 5.8, 0.46, 0.9, 0, 4, null, true, null),
  ('H4', 'estante', null, 2.67, 6.7, 0.46, 0.9, 0, 4, null, true, null),
  ('H5', 'estante', null, 2.67, 7.6, 0.4, 0.8, 0, 4, null, true, null),
  ('H6', 'estante', null, 2.67, 8.4, 0.4, 0.8, 0, 4, null, true, null),
  ('I1', 'estante', null, 4.55, 4.8, 0.45, 1.2, 0, 4, null, true, null),
  ('I2', 'estante', null, 4.6, 6, 0.4, 0.8, 0, 4, null, true, null),
  ('I3', 'estante', null, 4.6, 6.8, 0.4, 0.8, 0, 4, null, true, null),
  ('I4', 'estante', null, 4.6, 7.6, 0.4, 0.8, 0, 4, null, true, null),
  ('I5', 'estante', null, 4.6, 8.4, 0.4, 0.8, 0, 4, null, true, null),
  ('I6', 'estante', null, 4.6, 9.2, 0.4, 0.8, 0, 4, null, true, null),
  ('R1', 'estante', 'Obras', 0, 5.25, 0.45, 1.2, 0, 4, null, false, null),
  ('R2', 'estante', 'Obras', 0, 6.8, 0.63, 1.6, 0, 4, null, false, null),
  ('R3', 'estante', 'Obras', 0, 8.4, 0.63, 1.6, 0, 4, null, false, null),
  ('P1', 'palete', null, 4.75, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P2', 'palete', null, 5.95, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P3', 'palete', null, 7.15, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P4', 'palete', null, 8.35, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P5', 'palete', null, 9.55, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P6', 'palete', null, 10.75, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P7', 'palete', null, 11.95, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P8', 'palete', null, 13.15, 0.3, 1.2, 1.2, 0, null, null, true, null),
  ('P9', 'palete', '650×650', 19.35, 5.35, 0.65, 0.65, 0, null, null, true, null),
  ('P10', 'palete', '650×650', 19.35, 6, 0.65, 0.65, 0, null, null, true, null),
  ('P11', 'palete', '650×650', 19.35, 6.65, 0.65, 0.65, 0, null, null, true, null),
  ('P12', 'palete', '650×650', 19.35, 7.3, 0.65, 0.65, 0, null, null, true, null),
  ('P13', 'palete', '650×650', 19.35, 7.95, 0.65, 0.65, 0, null, null, true, null),
  ('P14', 'palete', '650×650', 19.35, 8.6, 0.65, 0.65, 0, null, null, true, null),
  ('P15', 'palete', '650×650', 19.35, 9.25, 0.65, 0.65, 0, null, null, true, null),
  ('POSTO', 'zona', 'Posto', 5.55, 3.4, 1.3, 1.55, 0, null, null, true, null),
  ('PORTA', 'porta', 'Porta', 6.9, 4.85, 1.8, 0.3, 0, null, null, true, null),
  ('PAREDE-1', 'parede', null, 5, 4.9, 1.9, 0.15, 0, null, null, true, null),
  ('PAREDE-2', 'parede', null, 8.7, 4.9, 6.3, 0.15, 0, null, null, true, null),
  ('PAREDE-3', 'parede', null, 5, 5, 0.15, 5, 0, null, null, true, null),
  ('PAREDE-4', 'parede', null, 14.85, 5, 0.15, 5, 0, null, null, true, null),
  ('PILAR-1', 'parede', 'Pilar', 0, 0, 0.25, 0.25, 0, null, null, true, null),
  ('PILAR-2', 'parede', 'Pilar', 4.7, 0, 0.5, 0.25, 0, null, null, true, null),
  ('PILAR-3', 'parede', 'Pilar', 9.7, 0, 0.5, 0.25, 0, null, null, true, null),
  ('PILAR-4', 'parede', 'Pilar', 14.65, 0, 0.5, 0.25, 0, null, null, true, null),
  ('PILAR-5', 'parede', 'Pilar', 19.75, 0, 0.25, 0.3, 0, null, null, true, null),
  ('PILAR-6', 'parede', 'Pilar', 0, 4.75, 0.25, 0.5, 0, null, null, true, null),
  ('PILAR-7', 'parede', 'Pilar', 19.66, 4.8, 0.34, 0.5, 0, null, null, true, null),
  ('PILAR-8', 'parede', 'Pilar', 5, 4.5, 0.5, 0.5, 0, null, null, true, null),
  ('PILAR-9', 'parede', 'Pilar', 10, 4.6, 0.5, 0.4, 0, null, null, true, null),
  ('PILAR-10', 'parede', 'Pilar', 15, 5, 0.34, 0.5, 0, null, null, true, null),
  ('PILAR-11', 'parede', 'Pilar', 15, 9.9, 0.34, 0.1, 0, null, null, true, null),
  ('PILAR-12', 'parede', 'Pilar', 19.66, 9.9, 0.34, 0.1, 0, null, null, true, null),
  ('EXTERIOR', 'zona', 'Exterior', 5.15, 5.05, 9.7, 4.95, 0, null, '#dcd9d2', true, null),
  ('CORREDOR', 'texto', 'Corredor principal', 7.5, 2.3, 5, 0.8, 0, null, null, true, null)
on conflict (codigo) do update set
  tipo = excluded.tipo, rotulo = excluded.rotulo, x = excluded.x, y = excluded.y,
  largura = excluded.largura, profundidade = excluded.profundidade, rotacao = excluded.rotacao,
  niveis = excluded.niveis, cor = excluded.cor, stock = excluded.stock, tubos = excluded.tubos, atualizado_em = now();

commit;
