/**
 * Ponte Pet — configuração pública.
 *
 * COMO PREENCHER:
 * 1. Crie um projeto gratuito em https://supabase.com
 * 2. Abra o SQL Editor e rode o arquivo /ponte-pet/sql/schema.sql
 * 3. Vá em Project Settings → API
 * 4. Copie "Project URL" e a chave "anon public" para as variáveis abaixo.
 *
 * A chave "anon" é pública e pode ficar no site. Quem protege os dados
 * são as políticas de RLS criadas no schema.sql.
 */

export const SUPABASE_URL = "https://kdhbkmlzptbaxodztxfm.supabase.co"; // ex.: "https://abcdefghijkl.supabase.co"
export const SUPABASE_ANON_KEY = "sb_publishable_Q6vTWu5TrW4NDaz4tWqFeA_2cDi9dm7"; // ex.: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."

/** WhatsApp que recebe o aviso de novos chamados (formato: 55 + DDD + número). */
export const ADMIN_WHATSAPP = "5519996226053";

/** Texto usado no rodapé e nos avisos de piloto regional. */
export const REGION_LABEL = "Louveira, Campinas e região";
