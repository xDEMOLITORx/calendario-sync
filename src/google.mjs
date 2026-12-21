// Accesso minimo all'API di Google Calendar con un refresh token (nessuna libreria).
import { FUSO, MARCATORE, corpoGoogle } from './regole.mjs';

const API = 'https://www.googleapis.com/calendar/v3';

export async function tokenAccesso({ clientId, clientSecret, refreshToken }) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Google token: errore ${r.status} ${j.error ?? ''}`.trim());
  return j.access_token;
}

async function chiama(token, metodo, percorso, corpo) {
  const r = await fetch(`${API}${percorso}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (r.status === 204 || r.status === 410) return null; // 410 = già cancellato
  const j = await r.json();
  // Niente percorso né dettagli nel messaggio: i log del repository pubblico non devono mostrare id o dati.
  if (!r.ok) throw new Error(`Google ${metodo}: errore ${r.status} ${j.error?.status ?? ''}`.trim());
  return j;
}

/** Tutti gli eventi creati da questo servizio, da ieri in avanti. */
export async function eventiDelServizio(token, calendario, daISO) {
  const eventi = [];
  let pagina;
  do {
    const q = new URLSearchParams({
      privateExtendedProperty: `${MARCATORE}=1`,
      timeMin: daISO,
      timeZone: FUSO,
      singleEvents: 'true',
      maxResults: '250',
      showDeleted: 'false',
    });
    if (pagina) q.set('pageToken', pagina);
    const j = await chiama(token, 'GET', `/calendars/${encodeURIComponent(calendario)}/events?${q}`);
    eventi.push(...(j.items ?? []));
    pagina = j.nextPageToken;
  } while (pagina);
  return eventi;
}

export async function applica(token, calendario, { crea, aggiorna, cancella }) {
  const base = `/calendars/${encodeURIComponent(calendario)}/events`;
  for (const ev of crea) await chiama(token, 'POST', base, corpoGoogle(ev));
  // PUT sostituisce tutto l'evento: serve quando un passo passa da "tutto il giorno" a un orario.
  for (const { id, evento } of aggiorna) await chiama(token, 'PUT', `${base}/${encodeURIComponent(id)}`, corpoGoogle(evento));
  for (const id of cancella) await chiama(token, 'DELETE', `${base}/${encodeURIComponent(id)}`);
}
