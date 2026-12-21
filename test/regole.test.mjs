import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggiungiMinuti, corpoGoogle, differenze, eventiDesiderati, oraLocale } from '../src/regole.mjs';

// 21/12/2026 alle 19:00 ora di Roma (UTC+1).
const ADESSO = new Date('2026-12-21T18:00:00Z');

function stato(partecipazioni) {
  return {
    persone: [
      { id: 'p1', nome: 'Marco', cognome: 'Rossi', telefono: '393470000001', note: 'privata' },
      { id: 'p2', nome: 'Giulia', cognome: '', telefono: '' },
    ],
    partecipazioni,
  };
}

function part(extra) {
  return { id: 'x1', personaId: 'p1', attivita: 'valutazione', stato: 'appuntamento', appuntamento: '2026-12-23T19:00', chiusa: null, ...extra };
}

test('ora locale di Roma', () => {
  assert.equal(oraLocale(ADESSO), '2026-12-21T19:00:00');
  assert.equal(oraLocale(new Date('2027-07-01T10:00:00Z')), '2027-07-01T12:00:00');
});

test('aggiungiMinuti passa la mezzanotte e il mese', () => {
  assert.equal(aggiungiMinuti('2026-12-31T23:30', 60), '2027-01-01T00:30:00');
});

test('valutazione fissata → evento di 1 ora col nome nel titolo e il nome completo dentro', () => {
  const [ev, ...altri] = eventiDesiderati(stato([part()]), ADESSO);
  assert.equal(altri.length, 0);
  assert.equal(ev.summary, '🟠 Valutazione · Marco');
  assert.equal(ev.start, '2026-12-23T19:00:00');
  assert.equal(ev.end, '2026-12-23T20:00:00');
  assert.match(ev.description, /Valutazione con Marco Rossi/);
  assert.match(ev.description, /\+393470000001/);
  assert.doesNotMatch(ev.description, /privata/);
});

test('niente evento se chiusa, senza data, tornata a "invitato" o troppo vecchia', () => {
  const s = stato([
    part({ id: 'a', chiusa: 'Non interessato' }),
    part({ id: 'b', appuntamento: null }),
    part({ id: 'c', stato: 'invitato' }),
    part({ id: 'd', appuntamento: '2026-12-10T10:00' }),
  ]);
  assert.deepEqual(eventiDesiderati(s, ADESSO), []);
});

test('appuntamento svolto oggi resta; skincare e Evento Big hanno i loro stati', () => {
  const s = stato([
    part({ id: 'a', stato: 'svolta', appuntamento: '2026-12-21T10:00' }),
    part({ id: 'b', attivita: 'skincare', stato: 'appuntamento', personaId: 'p2' }),
    part({ id: 'c', attivita: 'big', stato: 'confermato' }),
  ]);
  const titoli = eventiDesiderati(s, ADESSO).map((e) => e.summary);
  assert.deepEqual(titoli, ['🟠 Valutazione · Marco', '🟠 Skincare · Giulia', '🟠 Evento Big · Marco']);
});

test('corpo per Google: fuso di Roma, arancione, promemoria 15 minuti, marcatore', () => {
  const [ev] = eventiDesiderati(stato([part()]), ADESSO);
  const c = corpoGoogle(ev);
  assert.deepEqual(c.start, { dateTime: '2026-12-23T19:00:00', timeZone: 'Europe/Rome' });
  assert.equal(c.colorId, '6');
  assert.deepEqual(c.reminders, { useDefault: false, overrides: [{ method: 'popup', minutes: 15 }] });
  assert.deepEqual(c.extendedProperties.private, { herbalifeSync: '1', herbalifeId: 'x1' });
});

function esistente(id, chiave, ev) {
  return {
    id,
    summary: ev.summary,
    description: ev.description,
    start: { dateTime: `${ev.start}+01:00` },
    extendedProperties: { private: { herbalifeSync: '1', herbalifeId: chiave } },
  };
}

test('differenze: crea il nuovo, non tocca l\'uguale, aggiorna lo spostato', () => {
  const desiderati = eventiDesiderati(stato([
    part({ id: 'nuovo' }),
    part({ id: 'uguale' }),
    part({ id: 'spostato', appuntamento: '2026-12-24T09:00' }),
  ]), ADESSO);
  const [, uguale, spostato] = desiderati;
  const esistenti = [
    esistente('g1', 'uguale', uguale),
    esistente('g2', 'spostato', { ...spostato, start: '2026-12-23T19:00:00' }),
  ];
  const d = differenze(desiderati, esistenti, ADESSO);
  assert.deepEqual(d.crea.map((e) => e.chiave), ['nuovo']);
  assert.deepEqual(d.aggiorna.map((a) => a.id), ['g2']);
  assert.deepEqual(d.cancella, []);
});

test('differenze: cancella l\'annullato futuro e i doppioni, lascia lo storico passato', () => {
  const [base] = eventiDesiderati(stato([part()]), ADESSO);
  const esistenti = [
    esistente('g1', 'x1', base),
    esistente('g1bis', 'x1', base),
    esistente('g2', 'annullato', base),
    esistente('g3', 'vecchio', { ...base, start: '2026-12-01T10:00:00' }),
  ];
  const d = differenze([base], esistenti, ADESSO);
  assert.deepEqual(d.crea, []);
  assert.deepEqual(d.aggiorna, []);
  assert.deepEqual(d.cancella.sort(), ['g1bis', 'g2']);
});

test('prossimo passo → evento di tutto il giorno, che non occupa tempo e non suona a mezzanotte', () => {
  const s = stato([part({ id: 'q', stato: 'invitato', appuntamento: null, prossimoPasso: { testo: 'Follow-up', data: '2026-12-28' } })]);
  const [ev, ...altri] = eventiDesiderati(s, ADESSO);
  assert.equal(altri.length, 0);
  assert.equal(ev.chiave, 'passo:q');
  assert.equal(ev.summary, '🟠 Da fare: Follow-up · Marco');
  assert.equal(ev.start, '2026-12-28');
  assert.equal(ev.end, '2026-12-29');
  const c = corpoGoogle(ev);
  assert.deepEqual(c.start, { date: '2026-12-28' });
  assert.equal(c.transparency, 'transparent');
  assert.deepEqual(c.reminders.overrides, []);
});

test('appuntamento e prossimo passo della stessa persona sono due eventi distinti; passi chiusi o vecchi no', () => {
  const s = stato([
    part({ prossimoPasso: { testo: 'Conferma appuntamento', data: '2026-12-22' } }),
    part({ id: 'chiusa', chiusa: 'stop', prossimoPasso: { testo: 'x', data: '2026-12-22' } }),
    part({ id: 'vecchio', appuntamento: null, prossimoPasso: { testo: 'x', data: '2026-12-01' } }),
  ]);
  assert.deepEqual(eventiDesiderati(s, ADESSO).map((e) => e.chiave), ['x1', 'passo:x1']);
});

test('differenze: il passo spostato a un altro giorno viene aggiornato', () => {
  const s = stato([part({ id: 'q', appuntamento: null, prossimoPasso: { testo: 'Ricontatto', data: '2026-12-30' } })]);
  const desiderati = eventiDesiderati(s, ADESSO);
  const esistenti = [{ id: 'g9', summary: desiderati[0].summary, description: desiderati[0].description, start: { date: '2026-12-28' }, extendedProperties: { private: { herbalifeId: 'passo:q' } } }];
  const d = differenze(desiderati, esistenti, ADESSO);
  assert.deepEqual(d.aggiorna.map((a) => a.id), ['g9']);
  assert.deepEqual(d.cancella, []);
});

test('prossimo passo con orario → evento di 30 minuti con promemoria 15 minuti prima', () => {
  const s = stato([part({ id: 'q', appuntamento: null, stato: 'invitato', prossimoPasso: { testo: 'Follow-up', data: '2026-12-28', ora: '18:30' } })]);
  const [ev] = eventiDesiderati(s, ADESSO);
  assert.equal(ev.start, '2026-12-28T18:30:00');
  assert.equal(ev.end, '2026-12-28T19:00:00');
  assert.equal(ev.tuttoIlGiorno, undefined);
  assert.deepEqual(corpoGoogle(ev).reminders.overrides, [{ method: 'popup', minutes: 15 }]);
});
