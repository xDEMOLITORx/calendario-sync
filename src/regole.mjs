// Regole pure (senza rete): quali appuntamenti dell'app Herbalife diventano eventi
// sul calendario e cosa va creato, aggiornato o cancellato.

export const FUSO = 'Europe/Rome';
export const DURATA_MINUTI = 60;
export const PROMEMORIA_MINUTI = 15;
/** Un prossimo passo con orario (follow-up, ricontatto) occupa 30 minuti. */
export const DURATA_PASSO_MINUTI = 30;
/** Colore "arancione" di Google Calendar, scelto per Herbalife. */
export const COLORE = '6';
/** Gli appuntamenti più vecchi di così non vengono più toccati, così lo storico resta. */
export const GIORNI_INDIETRO = 1;
/** Segno messo sugli eventi creati da questo servizio: tocca solo quelli. */
export const MARCATORE = 'herbalifeSync';

const NOMI = {
  valutazione: 'Valutazione',
  skincare: 'Skincare',
  big: 'Evento Big',
  fitcamp: 'Fit Camp',
  collaboratore: 'Presentazione',
};

/**
 * Stati che vogliono dire "appuntamento fissato" o "già svolto", per attività.
 * Copiati da src/domain/attivita.ts dell'app (fasi 'appuntamento' e 'svolta').
 * Se la persona torna a "invitato" o "da invitare", l'evento viene tolto.
 */
const STATI_CON_APPUNTAMENTO = {
  valutazione: ['appuntamento', 'svolta', 'standby', 'percorso'],
  skincare: ['appuntamento', 'completata'],
  big: ['confermato', 'partecipato'],
  fitcamp: ['confermato', 'abituale'],
  collaboratore: ['appuntamento', 'standby', 'avviato'],
};

/** "2026-12-11T19:00" + minuti → "2026-12-11T20:00:00" (ora locale, senza fuso). */
export function aggiungiMinuti(isoLocale, minuti) {
  const [data, ora = '00:00'] = isoLocale.split('T');
  const [a, m, g] = data.split('-').map(Number);
  const [hh, mm] = ora.split(':').map(Number);
  const d = new Date(Date.UTC(a, m - 1, g, hh, mm + minuti));
  return d.toISOString().slice(0, 19);
}

function normalizza(isoLocale) {
  return aggiungiMinuti(isoLocale, 0);
}

/** Data e ora locale di Roma, "yyyy-mm-ddThh:mm:ss", per confrontare con gli appuntamenti. */
export function oraLocale(adesso) {
  const parti = new Intl.DateTimeFormat('sv-SE', {
    timeZone: FUSO,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(adesso);
  return parti.replace(' ', 'T');
}

/** Eventi che dovrebbero esistere sul calendario, uno per partecipazione. */
export function eventiDesiderati(stato, adesso) {
  const limite = aggiungiMinuti(oraLocale(adesso).slice(0, 16), -GIORNI_INDIETRO * 24 * 60);
  const persone = new Map((stato.persone ?? []).map((p) => [p.id, p]));
  const eventi = [];
  for (const part of stato.partecipazioni ?? []) {
    if (!part.appuntamento || part.chiusa) continue;
    if (!(STATI_CON_APPUNTAMENTO[part.attivita] ?? []).includes(part.stato)) continue;
    const inizio = normalizza(part.appuntamento);
    if (inizio < limite) continue;
    const persona = persone.get(part.personaId);
    const nome = (persona?.nome ?? '').trim() || 'Cliente';
    const completo = [persona?.nome, persona?.cognome].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') || nome;
    const tipo = NOMI[part.attivita] ?? part.attivita;
    const righe = [`${tipo} con ${completo}`];
    if (persona?.telefono) righe.push(`Telefono: +${persona.telefono}`);
    righe.push('', 'Evento copiato dall\'app Herbalife: per modificarlo cambia l\'appuntamento nell\'app.');
    eventi.push({
      chiave: part.id,
      summary: `🟠 ${tipo} · ${nome}`,
      description: righe.join('\n'),
      start: inizio,
      end: aggiungiMinuti(inizio, DURATA_MINUTI),
    });
  }
  // Prossimi passi (follow-up, ricontatti, conferme): l'app salva solo il giorno, quindi eventi di tutto il giorno.
  const oggi = oraLocale(adesso).slice(0, 10);
  const daGiorno = aggiungiMinuti(`${oggi}T00:00`, -GIORNI_INDIETRO * 24 * 60).slice(0, 10);
  for (const part of stato.partecipazioni ?? []) {
    const passo = part.prossimoPasso;
    if (part.chiusa || !passo?.data || !/^\d{4}-\d{2}-\d{2}$/.test(passo.data)) continue;
    if (passo.data < daGiorno) continue;
    const persona = persone.get(part.personaId);
    const nome = (persona?.nome ?? '').trim() || 'Cliente';
    const completo = [persona?.nome, persona?.cognome].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') || nome;
    const tipo = NOMI[part.attivita] ?? part.attivita;
    const testo = (passo.testo ?? '').trim() || 'Prossimo passo';
    const righe = [`${testo} – ${tipo} con ${completo}`];
    if (persona?.telefono) righe.push(`Telefono: +${persona.telefono}`);
    righe.push('', 'Prossimo passo copiato dall\'app Herbalife: per modificarlo cambialo nell\'app.');
    const base = { chiave: `passo:${part.id}`, summary: `🟠 Da fare: ${testo} · ${nome}`, description: righe.join('\n') };
    if (/^\d{2}:\d{2}$/.test(passo.ora ?? '')) {
      // Con l'orario (campo "ora" facoltativo dell'app): evento normale con promemoria 15 minuti prima.
      const inizio = normalizza(`${passo.data}T${passo.ora}`);
      eventi.push({ ...base, start: inizio, end: aggiungiMinuti(inizio, DURATA_PASSO_MINUTI) });
    } else {
      eventi.push({ ...base, start: passo.data, end: aggiungiMinuti(`${passo.data}T00:00`, 24 * 60).slice(0, 10), tuttoIlGiorno: true });
    }
  }
  return eventi;
}

/** Trasforma un evento desiderato nel corpo per l'API di Google Calendar. */
export function corpoGoogle(ev) {
  if (ev.tuttoIlGiorno) {
    return {
      summary: ev.summary,
      description: ev.description,
      start: { date: ev.start },
      end: { date: ev.end },
      colorId: COLORE,
      // Niente notifica a mezzanotte: compare nel riepilogo delle 8:00 e non occupa tempo.
      transparency: 'transparent',
      reminders: { useDefault: false, overrides: [] },
      extendedProperties: { private: { [MARCATORE]: '1', herbalifeId: ev.chiave } },
    };
  }
  return {
    summary: ev.summary,
    description: ev.description,
    start: { dateTime: ev.start, timeZone: FUSO },
    end: { dateTime: ev.end, timeZone: FUSO },
    colorId: COLORE,
    transparency: 'opaque',
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: PROMEMORIA_MINUTI }] },
    extendedProperties: { private: { [MARCATORE]: '1', herbalifeId: ev.chiave } },
  };
}

function inizioEsistente(ev) {
  // Google restituisce "2026-12-11T19:00:00+01:00": basta la parte locale.
  return ev.start?.date ?? (ev.start?.dateTime ?? '').slice(0, 19);
}

/**
 * Confronta gli eventi desiderati con quelli già creati dal servizio.
 * esistenti: eventi Google con extendedProperties.private.herbalifeId.
 */
export function differenze(desiderati, esistenti, adesso) {
  const limite = aggiungiMinuti(oraLocale(adesso).slice(0, 16), -GIORNI_INDIETRO * 24 * 60);
  const perChiave = new Map();
  const doppioni = [];
  for (const ev of esistenti) {
    const chiave = ev.extendedProperties?.private?.herbalifeId;
    if (!chiave) continue;
    if (perChiave.has(chiave)) doppioni.push(ev.id);
    else perChiave.set(chiave, ev);
  }
  const crea = [];
  const aggiorna = [];
  const voluti = new Set();
  for (const d of desiderati) {
    voluti.add(d.chiave);
    const ev = perChiave.get(d.chiave);
    if (!ev) crea.push(d);
    else if (ev.summary !== d.summary || ev.description !== d.description || inizioEsistente(ev) !== d.start) {
      aggiorna.push({ id: ev.id, evento: d });
    }
  }
  const cancella = [...doppioni];
  for (const [chiave, ev] of perChiave) {
    // Gli eventi passati restano come storico anche se l'appuntamento è stato chiuso.
    if (!voluti.has(chiave) && inizioEsistente(ev) >= limite) cancella.push(ev.id);
  }
  return { crea, aggiorna, cancella };
}

/** Solo conteggi e nomi degli stati: niente nomi, date o id (i log sono pubblici). */
export function diagnosi(stato, adesso) {
  const ora = oraLocale(adesso);
  const parts = stato.partecipazioni ?? [];
  const conData = parts.filter((p) => p.appuntamento);
  const conta = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {});
  return {
    chiavi: Object.keys(stato ?? {}),
    persone: (stato.persone ?? []).length,
    partecipazioni: parts.length,
    conAppuntamento: conData.length,
    futuri: conData.filter((p) => String(p.appuntamento) >= ora.slice(0, 16)).length,
    chiuse: conData.filter((p) => p.chiusa).length,
    statiConAppuntamento: conta(conData, (p) => `${p.attivita}/${p.stato}`),
    formatiData: conta(conData, (p) => String(p.appuntamento).replace(/\d/g, '9')),
    eventiDesiderati: eventiDesiderati(stato, adesso).length,
  };
}
