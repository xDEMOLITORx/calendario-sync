# calendario-sync

Copia gli appuntamenti dell'app Herbalife (Agenda Benessere) sul tuo Google Calendar, **ogni 15 minuti**.

- **Sola lettura sull'app.** Entra con il tuo account, legge i dati e poi esce. Non scrive niente nell'app e non cambia né il codice né le impostazioni di Supabase.
- **Eventi:** il titolo è del tipo `🟠 Valutazione · Marco`. Dentro trovi nome, cognome e telefono. Durano 1 ora, sono arancioni e hanno il promemoria 15 minuti prima.
- **Prossimi passi** (follow-up, ricontatti, conferme): diventano `🟠 Da fare: Follow-up · Marco`. Se nell'app hanno l'orario, sono eventi di 30 minuti con promemoria 15 minuti prima. Senza orario, sono eventi di tutto il giorno che non occupano tempo e compaiono nel riepilogo delle 8:00.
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

### 2. GitHub (dove gira il servizio)

Il servizio gira con **GitHub Actions**, ogni 15 minuti, senza Netlify. GitHub può ritardare un giro di qualche minuto quando è molto carico.

1. Nel repository vai in **Settings → Secrets and variables → Actions → New repository secret** e crea questi segreti:

| Nome | Valore |
| --- | --- |
| `SUPABASE_URL` | lo stesso `VITE_SUPABASE_URL` dell'app Herbalife |
| `SUPABASE_ANON_KEY` | lo stesso `VITE_SUPABASE_ANON_KEY` dell'app Herbalife |
| `HERBALIFE_EMAIL` | l'email con cui entri nell'app |
| `HERBALIFE_PASSWORD` | la password dell'app |
| `GOOGLE_CLIENT_ID` | dal punto 1.4 |
| `GOOGLE_CLIENT_SECRET` | dal punto 1.4 |
| `GOOGLE_REFRESH_TOKEN` | dal punto 1.5 |

2. Vai in **Actions → Sincronizza calendario → Run workflow** per lanciare il primo giro a mano. Da quel momento parte da solo.

I segreti restano cifrati su GitHub e non compaiono mai nel codice o nei log.

### Pagina privacy (serve a Google per pubblicare l'app)

È nella cartella `docs/` e viene pubblicata con GitHub Pages: **Settings → Pages → Deploy from a branch → main → /docs**.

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
- `.github/workflows/sincronizza.yml` lancia `scripts/esegui.mjs` ogni 15 minuti.

Gli stati che valgono come "appuntamento fissato" sono copiati da `src/domain/attivita.ts` dell'app. Se nell'app aggiungi uno stato nuovo, aggiorna `STATI_CON_APPUNTAMENTO`.
