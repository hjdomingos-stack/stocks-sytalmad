/* Configuração da ligação ao Supabase.
   A "anon key" é pública por natureza: a segurança está no login + Row Level Security
   (ver supabase/schema.sql). Deixe em branco para usar só o modo demonstração.
   Também se pode preencher no separador ⚙ Definições (fica guardado só no tablet). */
window.CONFIG = {
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: ""
};
