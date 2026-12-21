# calendario-sync

Copia gli appuntamenti dell'app Herbalife (Agenda Benessere) sul tuo Google Calendar, **ogni 15 minuti**.

- **Sola lettura sull'app.** Entra con il tuo account, legge i dati e poi esce. Non scrive niente nell'app e non cambia né il codice né le impostazioni di Supabase.
- **Eventi:** il titolo è del tipo `🟠 Valutazione · Marco`. Dentro trovi nome, cognome e telefono. Durano 1 ora, sono arancioni e hanno il promemoria 15 minuti prima.
- **Se sposti un appuntamento** nell'app, l'evento si sposta. **Se lo annulli**, o la persona torna a "invitato", l'evento sparisce. Gli appuntamenti già passati restano sul calendario come storico.
- Il servizio tocca **solo gli eventi che ha creato lui**, perché sono marcati in modo nascosto. I tuoi eventi non vengono mai modificati.
- Per cambiare un appuntamento copiato, cambialo nell'app. Se lo modifichi sul calendario, al giro successivo viene riportato com'è nell'app.

## Preparazione (una volta sola, circa 20 minuti)

### 1. Permesso Google (Google Cloud Console)

1. Vai su <https://console.cloud.google.com> e crea un progetto nuovo, ad esempio "Calendario".
2. Vai in **API e servizi → Libreria**, cerca **Google Calendar API** e clicca **Abilita**.
3. Vai in **Google Auth Platform** (o "Schermata consenso OAuth"):
   - tipo di utenti **Esterno**, nome dell'app "Calendario", la tua email come contatto;
   - in **Pubblico** (Audience) clicca **Pubblica app** per portarla "In produzione". **È importante:** se l'app resta "In test", Google fa scadere il permesso dopo 7 giorni.
4. Vai in **Client → Crea client**:
   - tipo **Applicazione web**;
   - in **URI di reindirizzamento autorizzati** aggiungi `https://developers.google.com/oauthplayground`;
   - salva e copia **ID client** e **Client secret**.
5. Apri <https://developers.google.com/oauthplayground>:
   - clicca l'ingranaggio in alto a destra, spunta **Use your own OAuth credentials** e incolla ID client e Client secret;
   - a sinistra, nel campo in fondo, scrivi `https://www.googleapis.com/auth/calendar.events` e clicca **Authorize APIs**;
   - entra con il tuo account Google. Se compare "Google non ha verificato questa app", clicca **Avanzate → Vai a Calendario**: l'app è tua, quindi va bene;
   - clicca **Exchange authorization code for tokens** e copia il **Refresh token**.

### 2. Netlify

1. Su <https://app.netlify.com> vai in **Add new project → Import an existing project → GitHub** e scegli `calendario-sync`. Lascia le impostazioni che propone, che vengono da `netlify.toml`.
2. In **Project configuration → Environment variables** aggiungi queste variabili:

| Nome | Valore |
| --- | --- |
| `SUPABASE_URL` | lo stesso `VITE_SUPABASE_URL` dell'app Herbalife |
| `SUPABASE_ANON_KEY` | lo stesso `VITE_SUPABASE_ANON_KEY` dell'app Herbalife |
| `HERBALIFE_EMAIL` | l'email con cui entri nell'app |
| `HERBALIFE_PASSWORD` | la password dell'app |
| `GOOGLE_CLIENT_ID` | dal punto 1.4 |
| `GOOGLE_CLIENT_SECRET` | dal punto 1.4 |
| `GOOGLE_REFRESH_TOKEN` | dal punto 1.5 |

3. Vai in **Deploys → Trigger deploy**. Da quel momento la funzione `sincronizza` gira da sola ogni 15 minuti. Per vedere com'è andata ogni giro: **Logs → Functions → sincronizza**.

Le password stanno solo nelle variabili di Netlify, mai nel codice né su GitHub.

## Per chi sviluppa

```bash
npm install
npm test                 # prova le regole di copia
cp .env.example .env     # inserisci i valori
npm run prova            # mostra cosa farebbe, senza scrivere nulla
SCRIVI=1 npm run prova   # applica davvero
```

- `src/regole.mjs` contiene le regole: quali appuntamenti diventano eventi e cosa creare, aggiornare o cancellare.
- `src/google.mjs` contiene le chiamate all'API di Google Calendar.
- `src/sincronizza.mjs` fa un giro completo.
- `netlify/functions/sincronizza.mjs` è la funzione programmata, ogni 15 minuti.

Gli stati che valgono come "appuntamento fissato" sono copiati da `src/domain/attivita.ts` dell'app. Se nell'app aggiungi uno stato nuovo, aggiorna `STATI_CON_APPUNTAMENTO`.
