// Funzione programmata di Netlify: gira ogni 15 minuti.
import { sincronizza } from '../../src/sincronizza.mjs';

export default async () => {
  try {
    const esito = await sincronizza(process.env);
    console.log('Sincronizzazione completata', JSON.stringify(esito));
    return new Response(JSON.stringify(esito), { status: 200 });
  } catch (e) {
    console.error('Sincronizzazione fallita:', e.message);
    return new Response(e.message, { status: 500 });
  }
};

export const config = { schedule: '*/15 * * * *' };
