// Un giro completo: legge i dati dell'app Herbalife (solo lettura) e allinea il calendario.
import { createClient } from '@supabase/supabase-js';
import { diagnosi, differenze, eventiDesiderati, GIORNI_INDIETRO } from './regole.mjs';
import { applica, eventiDelServizio, tokenAccesso } from './google.mjs';

const OBBLIGATORIE = [
  'SUPABASE_URL', 'SUPABASE_ANON_KEY', 'HERBALIFE_EMAIL', 'HERBALIFE_PASSWORD',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN',
];

export function leggiConfig(env) {
  const mancanti = OBBLIGATORIE.filter((k) => !env[k]);
  if (mancanti.length) throw new Error(`Mancano le variabili d'ambiente: ${mancanti.join(', ')}`);
  return {
    supabaseUrl: env.SUPABASE_URL,
    supabaseKey: env.SUPABASE_ANON_KEY,
    email: env.HERBALIFE_EMAIL,
    password: env.HERBALIFE_PASSWORD,
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    refreshToken: env.GOOGLE_REFRESH_TOKEN,
    calendario: env.GOOGLE_CALENDAR_ID || 'primary',
    prova: env.PROVA === '1',
    diagnosi: env.DIAGNOSI === '1',
  };
}

/** Legge il documento dell'app con l'account di Kevin. Nessuna scrittura. */
export async function leggiStatoHerbalife(cfg) {
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: acc, error: errAcc } = await sb.auth.signInWithPassword({ email: cfg.email, password: cfg.password });
  if (errAcc) throw new Error(`Accesso Herbalife: ${errAcc.message}`);
  try {
    const { data, error } = await sb.from('agenda').select('dati, rev, aggiornato').eq('user_id', acc.user.id).maybeSingle();
    if (error) throw new Error(`Lettura Herbalife: ${error.message}`);
    if (!data) throw new Error('Lettura Herbalife: nessun dato per questo account');
    if (cfg.diagnosi) console.log('Diagnosi riga', JSON.stringify({ rev: data.rev, aggiornato: data.aggiornato }));
    return data.dati;
  } finally {
    // 'local': chiude solo questa sessione, l'app resta collegata sugli altri dispositivi.
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
  }
}

export async function sincronizza(env, adesso = new Date()) {
  const cfg = leggiConfig(env);
  const stato = await leggiStatoHerbalife(cfg);
  if (cfg.diagnosi) console.log('Diagnosi dati', JSON.stringify(diagnosi(stato, adesso)));
  const desiderati = eventiDesiderati(stato, adesso);
  const token = await tokenAccesso(cfg);
  const da = new Date(adesso.getTime() - (GIORNI_INDIETRO + 1) * 86400000).toISOString();
  const esistenti = await eventiDelServizio(token, cfg.calendario, da);
  const diff = differenze(desiderati, esistenti, adesso);
  if (!cfg.prova) await applica(token, cfg.calendario, diff);
  return {
    prova: cfg.prova,
    appuntamenti: desiderati.length,
    creati: diff.crea.length,
    aggiornati: diff.aggiorna.length,
    cancellati: diff.cancella.length,
  };
}
