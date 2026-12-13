-- Layout do armazém (gerado por ferramentas/layout_para_sql.js a partir de js/layout-armazem.js; não editar à mão)
-- Correr no SQL Editor do Supabase depois do schema.sql. Pode correr-se várias vezes.
-- 39 estantes, 8 lugares de palete, zonas, porta e paredes.
begin;

insert into public.definicoes (chave, valor)
values ('armazem', '{"largura":20,"profundidade":10}')
on conflict (chave) do update set valor = excluded.valor;

insert into public.armazem_elementos (codigo, tipo, rotulo, x, y, largura, profundidade, rotacao, niveis, cor) values
  ('A1', 'estante', null, 0.05, 0, 2.8, 0.9, 0, 2, null),
  ('A2', 'estante', null, 2.85, 0, 1.9, 0.9, 0, 2, null),
  ('A3', 'estante', null, 14.4, 0, 2.8, 0.9, 0, 2, null),
  ('A4', 'estante', null, 17.2, 0, 1.9, 0.9, 0, 2, null),
  ('A5', 'estante', null, 19.1, 0, 0.9, 0.44, 0, 4, null),
  ('B1', 'estante', null, 7.8, 4.1, 2.8, 0.9, 0, 2, null),
  ('B2', 'estante', null, 10.6, 4.1, 2.8, 0.9, 0, 2, null),
  ('B3', 'estante', null, 13.4, 4.1, 1.5, 0.9, 0, 2, null),
  ('C1', 'estante', null, 15, 4, 0.6, 1.8, 0, 4, null),
  ('C2', 'estante', null, 15, 5.8, 0.6, 1.8, 0, 4, null),
  ('C3', 'estante', null, 15, 7.6, 0.6, 1.8, 0, 4, null),
  ('D1', 'estante', null, 16.85, 4, 0.6, 1.8, 0, 4, null),
  ('D2', 'estante', null, 16.85, 5.8, 0.6, 1.8, 0, 4, null),
  ('D3', 'estante', null, 16.85, 7.6, 0.6, 1.8, 0, 4, null),
  ('E1', 'estante', null, 17.45, 4, 0.6, 1.8, 0, 4, null),
  ('E2', 'estante', null, 17.45, 5.8, 0.6, 1.8, 0, 4, null),
  ('E3', 'estante', null, 17.45, 7.6, 0.4, 0.8, 0, 4, null),
  ('E4', 'estante', null, 17.45, 8.4, 0.4, 0.8, 0, 4, null),
  ('F1', 'estante', null, 19.37, 4, 0.63, 1.6, 0, 4, null),
  ('F2', 'estante', null, 19.37, 5.6, 0.63, 1.6, 0, 4, null),
  ('F3', 'estante', null, 19.55, 7.2, 0.45, 1.2, 0, 4, null),
  ('F4', 'estante', null, 19.55, 8.4, 0.45, 1.2, 0, 4, null),
  ('G1', 'estante', null, 2.22, 4, 0.45, 1.2, 0, 4, null),
  ('G2', 'estante', null, 2.22, 5.2, 0.45, 1.2, 0, 4, null),
  ('G3', 'estante', null, 2.22, 6.4, 0.45, 1.2, 0, 4, null),
  ('G4', 'estante', null, 2.22, 7.6, 0.45, 1.2, 0, 4, null),
  ('G5', 'estante', null, 2.27, 8.8, 0.4, 0.8, 0, 4, null),
  ('H1', 'estante', null, 2.67, 4, 0.46, 0.9, 0, 4, null),
  ('H2', 'estante', null, 2.67, 4.9, 0.46, 0.9, 0, 4, null),
  ('H3', 'estante', null, 2.67, 5.8, 0.46, 0.9, 0, 4, null),
  ('H4', 'estante', null, 2.67, 6.7, 0.46, 0.9, 0, 4, null),
  ('H5', 'estante', null, 2.67, 7.6, 0.4, 0.8, 0, 4, null),
  ('H6', 'estante', null, 2.67, 8.4, 0.4, 0.8, 0, 4, null),
  ('I1', 'estante', null, 4.55, 4, 0.45, 1.2, 0, 4, null),
  ('I2', 'estante', null, 4.6, 5.2, 0.4, 0.8, 0, 4, null),
  ('I3', 'estante', null, 4.6, 6, 0.4, 0.8, 0, 4, null),
  ('I4', 'estante', null, 4.6, 6.8, 0.4, 0.8, 0, 4, null),
  ('I5', 'estante', null, 4.6, 7.6, 0.4, 0.8, 0, 4, null),
  ('I6', 'estante', null, 4.6, 8.4, 0.4, 0.8, 0, 4, null),
  ('P1', 'palete', null, 4.75, 0, 1.2, 1.2, 0, null, null),
  ('P2', 'palete', null, 5.95, 0, 1.2, 1.2, 0, null, null),
  ('P3', 'palete', null, 7.15, 0, 1.2, 1.2, 0, null, null),
  ('P4', 'palete', null, 8.35, 0, 1.2, 1.2, 0, null, null),
  ('P5', 'palete', null, 9.55, 0, 1.2, 1.2, 0, null, null),
  ('P6', 'palete', null, 10.75, 0, 1.2, 1.2, 0, null, null),
  ('P7', 'palete', null, 11.95, 0, 1.2, 1.2, 0, null, null),
  ('P8', 'palete', null, 13.15, 0, 1.2, 1.2, 0, null, null),
  ('R', 'zona', 'Reservada', 0, 4, 0.8, 6, 0, null, null),
  ('POSTO', 'zona', 'Posto', 0, 1.25, 1.75, 2.4, 0, null, null),
  ('PORTA', 'porta', 'Porta', 5.5, 4.85, 2, 0.3, 0, null, null),
  ('PAREDE-1', 'parede', null, 5, 4.9, 0.5, 0.15, 0, null, null),
  ('PAREDE-2', 'parede', null, 7.5, 4.9, 7.5, 0.15, 0, null, null),
  ('PAREDE-3', 'parede', null, 5, 5, 0.15, 5, 0, null, null),
  ('PAREDE-4', 'parede', null, 14.85, 5, 0.15, 5, 0, null, null),
  ('EXTERIOR', 'zona', 'Exterior', 5.15, 5.05, 9.7, 4.95, 0, null, '#dcd9d2'),
  ('CORREDOR', 'texto', 'Corredor principal', 7.5, 2.3, 5, 0.8, 0, null, null)
on conflict (codigo) do update set
  tipo = excluded.tipo, rotulo = excluded.rotulo, x = excluded.x, y = excluded.y,
  largura = excluded.largura, profundidade = excluded.profundidade, rotacao = excluded.rotacao,
  niveis = excluded.niveis, cor = excluded.cor, atualizado_em = now();

commit;
