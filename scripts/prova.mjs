// Prova dal computer, senza Netlify:
//   node --env-file=.env scripts/prova.mjs        → mostra cosa farebbe (non scrive nulla)
//   SCRIVI=1 node --env-file=.env scripts/prova.mjs → applica davvero
import { sincronizza } from '../src/sincronizza.mjs';

const env = { ...process.env, PROVA: process.env.SCRIVI === '1' ? '0' : '1' };
const esito = await sincronizza(env);
console.log(esito);
