// Un giro di sincronizzazione, usato da GitHub Actions ogni 15 minuti.
import { sincronizza } from '../src/sincronizza.mjs';

if (!process.env.GOOGLE_REFRESH_TOKEN || !process.env.HERBALIFE_PASSWORD) {
  // Finché i segreti non sono inseriti, il giro non fa nulla (e non manda email di errore).
  console.log('Servizio non ancora configurato: mancano i segreti. Nessuna azione.');
  process.exit(0);
}

try {
  const esito = await sincronizza(process.env);
  console.log('Sincronizzazione completata', JSON.stringify(esito));
} catch (e) {
  console.error('Sincronizzazione fallita:', e.message);
  process.exit(1);
}
