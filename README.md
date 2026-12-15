# Conti di Famiglia

App per la gestione economica di famiglia: entrate, uscite, categorie, grafici, resoconto annuale e archivio delle spese per il 730.
È una **PWA**: si apre da browser e si installa sulla schermata Home di iPhone e Android, senza passare dagli store.

Il sito è pubblicato su **https://mazzerofurlan-family.github.io/conti-di-famiglia/**

## Cosa fa la prima versione

- Cinque schede: **Home**, **Movimenti**, **Inserisci**, **Analisi**, **730**
- Inserimento rapido di entrate e uscite, con categoria, sottocategoria, chi ha pagato (le due persone o "spesa comune"), metodo di pagamento e foto dello scontrino
- Categorie e sottocategorie modificabili dall'app (quelle iniziali sono le vostre)
- Periodo selezionabile: mese, semestre, anno o intervallo personalizzato, con confronto sul periodo precedente
- Grafico a torta, istogramma mensile, resoconto annuale con confronto sull'anno prima
- Archivio 730: spese segnate, stato (da verificare / verificata / non utilizzabile), foto del documento, esportazione
- Esportazione per Excel (CSV) e stampa/PDF del resoconto
- **I nomi delle due persone si cambiano dalle Impostazioni**, senza toccare il codice
- Funziona anche senza rete: le modifiche fatte offline vengono inviate al ritorno della connessione

Nelle versioni successive: lettura automatica degli scontrini (OCR), budget mensili, spese ricorrenti, previsione del saldo, report avanzati.

## Due modi di funzionare

| Modo | Quando | Dati |
| --- | --- | --- |
| **Solo dispositivo** | È quello attivo finché non collegate Supabase | Restano nel telefono. Nessuna sincronizzazione. |
| **Sincronizzato** | Dopo aver collegato Supabase (vedi sotto) | Database cloud condiviso tra i due telefoni, con due account personali |

## Come attivare la sincronizzazione (Supabase, gratuito)

Si fa una volta sola, da browser, in circa 10 minuti.

1. Crea un account su <https://supabase.com> e premi **New project**. Scegli un nome (ad esempio `conti-di-famiglia`), una password per il database (conservala) e la regione **Europe (Frankfurt)** o simile.
2. Quando il progetto è pronto apri **SQL Editor** → **New query**, incolla tutto il contenuto del file [`supabase/schema.sql`](supabase/schema.sql) e premi **Run**. Crea le tabelle, le regole di sicurezza e l'archivio privato per gli scontrini.
3. Apri **Authentication** → **Providers** → **Email**. Per fare prima, disattiva **Confirm email**: così potete accedere subito dopo la registrazione. Se preferite tenere la conferma, ricordate di impostare in **Authentication → URL Configuration** il *Site URL* a `https://mazzerofurlan-family.github.io/conti-di-famiglia/`.
4. Apri **Project Settings** → **API Keys** e copia la chiave **Publishable key** (comincia con `sb_publishable_`; in alternativa va bene anche la vecchia *anon public*), più l'**URL del progetto** (`https://<id-progetto>.supabase.co`).
5. Modifica il file [`public/config.json`](public/config.json) su GitHub (icona della matita) incollando i due valori, poi **Commit changes**:

   ```json
   {
     "supabaseUrl": "https://xxxxxxxx.supabase.co",
     "supabaseAnonKey": "eyJ..."
   }
   ```

   La chiave *publishable* (o *anon*) è pensata per essere pubblica. **Non usare mai una chiave `secret` o `service_role`**: quelle sono segrete e non vanno mai scritte nel codice.
6. Dopo circa un minuto il sito si aggiorna. Aprilo: comparirà la schermata di accesso.
7. **Prima persona**: registrati con la tua email e una password, poi scegli *Crea nuovo*, controlla i nomi e premi *Crea il nucleo familiare*. Dalle **Impostazioni** copia il **codice di invito**.
8. **Seconda persona**: registrati con la sua email, scegli *Ho un codice*, inserisci il codice e premi *Unisciti*.

Da quel momento ogni movimento inserito da uno compare sull'altro telefono.

> I movimenti già inseriti in modalità "solo dispositivo" non passano da soli al cloud: prima di collegare Supabase scaricate un **backup** dalle Impostazioni e, dopo aver creato il nucleo familiare, usate **Importa un backup**.

## Installare l'app sul telefono

- **iPhone**: apri il sito in **Safari**, tocca *Condividi* e poi *Aggiungi alla schermata Home*.
- **Android**: apri il sito in **Chrome**, tocca il menu ⋮ e poi *Installa app*.

## Sicurezza e privacy

- Il codice è pubblico, i dati no. Ogni tabella ha regole di sicurezza a livello di riga: chi non appartiene al vostro nucleo familiare non può leggere né scrivere nulla.
- Le foto degli scontrini sono in un archivio **privato** e si aprono solo con un link temporaneo.
- Nel repository non va mai scritta alcuna password o chiave segreta.

## Sviluppo

Servono Node.js 22 o successivo.

```bash
npm install
npm run dev        # http://localhost:5173/conti-di-famiglia/
npm run build      # controllo dei tipi e build di produzione
```

Il sito si pubblica da solo a ogni modifica sul ramo `main` (GitHub Actions → GitHub Pages).

Struttura: `src/screens` (le schermate), `src/data` (archiviazione locale, Supabase, sincronizzazione), `src/lib` (calcoli, periodi, formati), `supabase/schema.sql` (database).
