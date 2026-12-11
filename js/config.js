/* Configuração da ligação ao Supabase.
   A "anon key" é pública por natureza: a segurança está no login + Row Level Security
   (ver supabase/schema.sql). Deixe em branco para usar só o modo demonstração.
   Também se pode preencher no separador ⚙ Definições (fica guardado só no tablet). */
window.CONFIG = {
  SUPABASE_URL: "https://qdiwamhrbmgymvdastzo.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFkaXdhbWhyYm1neW12ZGFzdHpvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5OTI0NzgsImV4cCI6MjExMjU2ODQ3OH0.G_EgREu2mWvBXzX9tEt1GY_AeqK5CVQv_DYL1uUexOg"
};
