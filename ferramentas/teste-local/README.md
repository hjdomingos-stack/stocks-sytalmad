# Testes locais (sem Supabase na internet)

Uma cópia do Supabase no próprio computador: Postgres 16 + PostgREST + um servidor
Node que imita o login do Supabase. Serve para testar o `supabase/schema.sql`, as
regras de segurança e a app ligada a uma base de dados, sem tocar na de produção.

## Preparar (uma vez)
1. Postgres 16 a correr localmente (`service postgresql start`).
2. PostgREST v12 (binário de https://github.com/PostgREST/postgrest/releases).
3. Criar a base de dados e carregar o esquema e a carga inicial:
   ```bash
   sudo -u postgres psql -c "create database sy"
   sudo -u postgres psql -d sy -f ferramentas/teste-local/auth-falso.sql -f supabase/schema.sql
   sudo -u postgres psql -d sy -f local/carga_1_de_4.sql   # … até carga_4_de_4.sql (gerados pela ferramenta da carga)
   sudo -u postgres psql -d sy -c "insert into perfis (user_id, papel) values ('22222222-2222-2222-2222-222222222222', 'gestor')"
   ```

## Correr
```bash
postgrest ferramentas/teste-local/postgrest.conf &
node ferramentas/teste-local/supabase-falso.js "$PWD" &
```
Abrir http://localhost:54321/app/ → Definições → URL `http://localhost:54321` e a ANON key que o
servidor escreveu ao arrancar → Guardar e ligar → entrar com:

| Utilizador | Palavra-passe | Perfil |
|---|---|---|
| armazem@teste.pt | teste123 | operador |
| outro@teste.pt | teste123 | gestor |

`auth-falso.sql` cria os papéis `anon`/`authenticated` e a função `auth.uid()` que o Supabase tem
de origem. Os segredos destes ficheiros são só de teste.
