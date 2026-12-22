# Motore e linguaggio

**Decisione (15/11/2026): TypeScript + Canvas 2D, senza motore di gioco.** Il resto del documento è la proposta da cui è nata.

## Requisiti

Dal concept (conversazione Grok), dalla [sintesi del modello](MODELLO.md) e da quanto già deciso:

1. **Simulazione profonda e verificabile.** Il nucleo deve riprodurre esattamente le formule verificate sugli scenari originali, che usano numeri in virgola mobile a 64 e 32 bit, e deve essere testabile senza interfaccia.
2. **Determinismo.** Il caso deve passare da un generatore con seme salvato, così che le partite siano ripetibili.
3. **Estetica "486 + SVGA".** Risoluzione logica 960×540, in 16:9 (fino al 22 dicembre 2026 era 640×480), con pixel netti, 256 colori, dithering, font bitmap, testo verde su nero. Lo schermo va scalato solo per multipli interi.
4. **Dati 1990–2026.** Il database Factbook in SQLite va convertito in pacchetti per anno.
5. **Personalizzabile in ogni forma.** Regole, tabelle, scenari, testi e grafica devono stare in file modificabili, non nel codice.
6. **Tutto in italiano**, con i testi in file separati.
7. **Piattaforme.** Su questa macchina ci sono Node 26, Godot 4.7, JDK 21 con l'Android SDK e Bubblewrap (che trasforma un'app web in un APK). Mancano Rust e .NET.

## Opzioni

| | **A. TypeScript + Canvas** | **B. Godot 4.7 (GDScript)** | **C. Kotlin (JVM/Android)** |
|---|---|---|---|
| Numeri come l'originale | `number` è f64; f32 esatto con `Math.fround` | float f64; f32 solo approssimabile | Double/Float nativi |
| Test del nucleo | Vitest, rapido, in riga di comando | GUT, dentro il motore | JUnit |
| Pixel art 640×480 | Canvas con scala intera: controllo totale, ma il rendering si scrive a mano | viewport 640×480 con stretch intero, già pronto | da scrivere (libGDX o Compose) |
| Interfaccia a finestre e pannelli | da costruire (semplice in stile retro) | nodi Control e temi | da costruire |
| Piattaforme | browser, desktop (PWA), Android con Bubblewrap già configurato | desktop, Android, web (export più pesante) | Android, desktop JVM |
| Mod | JSON e script caricabili senza ricompilare | risorse e script, ma legati all'editor | più rigido |
| Strumenti già installati | sì | sì | sì |
| Rischio | ci vuole disciplina per l'architettura dell'interfaccia | logica della simulazione accoppiata al motore; GDScript più lento sui cicli su 168 paesi × molti campi | più codice di contorno |

## Raccomandazione: A, TypeScript + Canvas 2D, senza motore di gioco

1. **Il nucleo è la parte preziosa, ed è puro calcolo.** In TypeScript è una libreria senza dipendenze, eseguibile in Node per i test e nel browser per il gioco. I test d'accettazione possono riprodurre i risultati verificati sugli scenari originali, attraverso un convertitore dei file del 1990 usato solo in sviluppo.
2. **Fedeltà numerica.** Il tipo `number` è un double IEEE, come gli f64 dell'originale; `Math.fround` riproduce gli f32. Gli altri candidati non offrono un controllo così diretto.
3. **L'estetica si ottiene meglio a mano.** Un framebuffer 640×480 a palette, con dithering e font bitmap, si disegna facilmente su un canvas e si scala a multipli interi. Un motore generico non aiuta molto in questo, e lo stile anni '90 a finestre e pulsanti è semplice da riprodurre.
4. **Una sola base di codice per tutte le piattaforme**: browser, desktop come PWA, Android con Bubblewrap già pronto sulla macchina.
5. **Mod naturali.** Regole e tabelle in JSON, testi italiani in file di catalogo, grafica in PNG indicizzati; tutto si carica senza ricompilare.

Godot resta una buona alternativa se si preferisce un editor visuale. In quel caso conviene comunque tenere il nucleo della simulazione separato e testato fuori dal motore.

## Architettura proposta

```
melchior-shadow/
  packages/
    core/        simulazione pura (TypeScript, nessuna dipendenza): stato, regole, cicli, RNG con seme
    data/        tabelle e regole in JSON (ideologie, pesi, tabelle di perdita…), schema validato
    ui/          framebuffer 960×540 a palette, finestre, widget, font bitmap, input
    app/         il gioco: schermate, consiglieri, testi italiani, salvataggi
  tools/
    build_worldbook.py      (esistente) Factbook → SQLite
    export_scenario.py      SQLite → pacchetto di partenza per un anno (JSON)
  re/, docs/                reverse engineering e documentazione (fuori dalle build)
```

- **Strumenti:** npm workspaces, Vite per il gioco, Vitest per i test, ESLint e Prettier. La partita in corso sta in `localStorage`, le altre otto in IndexedDB; tutte si esportano in un file JSON.
- **Simulazione:** il motore avanza per giorni. Gli eventi vengono letti dalla coda in ordine di data, poi girano i cicli di fine mese e fine anno. Lo stato è serializzabile per intero, così salvataggi e replay sono gratuiti.
- **Prestazioni:** 200 paesi × un centinaio di campi per pochi cicli al mese sono un carico trascurabile anche su un telefono.
- **Fedeltà come opzione:** un profilo di regole "classico" riproduce l'originale, compresi i difetti che danno carattere; un profilo "nuovo" applica le correzioni proposte in [MODELLO.md](MODELLO.md).

## Primi passi (fatti)

1. ✓ Scheletro del monorepo (core, data, ui, app) con test e build: TypeScript 6.0.3, Vite 8.3.5, Vitest 5.0.5.
2. ✓ Sistemi verificati portati in `core`, con 67 test di accettazione sui sei scenari originali.
3. ✓ Prototipo di `ui` e `app`: framebuffer 640×480 a palette, dithering, font bitmap generato all'avvio, elenco paesi e scheda.
4. ✓ `tools/export_scenario.py`: pacchetto di partenza per un anno qualsiasi dal database Factbook.
5. ✓ Ciclo di gioco (`Simulation`): calendario, coda degli eventi, fine mese e fine anno, salvataggio.
6. ✓ Generazione all'avvio: `worldFromPack(pack, regole, regoleDiGenerazione, seme)`, deterministica a parità di seme; regole in `packages/data/src/generation.ts`.
7. ✓ Carta politica: `tools/build_map.py` (Natural Earth 1:50m, pubblico dominio, in `data/sources/naturalearth/`) produce `public/mappa/carta.bin` e `carta.json`; `tileOwners` in `core` collega le tessere ai paesi dell'anno, `drawMap` in `ui` la disegna con confini fra stati, coste e mare a dithering.
8. ✓ Rilievo pixel-art della carta: `tools/build_relief.py`, in tre fasi.
   - `sorgente`: dalla maschera terra/mare di `carta.bin` dipinge una carta fisica senza confini (fondali più chiari vicino alle coste, fasce climatiche per latitudine, deserti, steppe e foreste pluviali come macchie in longitudine e latitudine, catene montuose con ombreggiatura da nord-ovest, calotta della Groenlandia) e la divide in due tasselli 320×321, ingranditi 2× per l'invio, in `data/sources/rilievo/`.
   - Conversione con PixelLab: `image_to_pixelart` con `faithful` e `init_image_strength` 200, uscita 320×321 per tassello (1 generazione ciascuno); i risultati vanno salvati come `pixellab_0.png` e `pixellab_1.png`.
   - `rilievo`: rimonta i tasselli e li riduce alla palette (rampe marrone, oliva, verde scuro e grigi chiari per la terra, blu per il mare). È la maschera della carta a decidere terra e mare, quindi le coste del rilievo coincidono pixel per pixel con quelle della carta politica (lo controlla un test in `packages/ui/test/map.test.ts`). Scrive `public/mappa/rilievo.bin`, un indice di palette per pixel. `anteprima` fa lo stesso partendo dalla sorgente, senza PixelLab.

   `drawMap` usa `MapRaster.relief` come base, se c'è: il colore del paese (ideologia, squadra o regione, tasto C) è una velatura a dithering di Bayer che copre 4 pixel su 16, 6 per il paese sotto il mouse e 10 per quello scelto, che ha anche il contorno in `MapStyle.highlight`. Confini e coste restano quelli della carta politica. Senza `rilievo.bin` il prototipo torna alle campiture piene.
9. ✓ Azioni del giocatore: `ACTIONS`, `actionThreshold`, `actionRefusal`, `performAction` in `core`, `Simulation.act`; menu delle azioni nel prototipo (tasto A).
10. ✓ Turno dei paesi IA: `planAiTurn` in `core` (fasi, bersaglio, azione, correzioni), eventi `action` nella coda della simulazione; tabelle e opzione `originalScales` in `rules.ai`.
11. ✓ Reazione del giocatore: `resolveReaction` in `core`; `Simulation` con `interactive`, `pending`, `react` e `decide` (il tempo si ferma finché il giocatore non sceglie); finestra di scelta nel prototipo.
12. ✓ Guerra: `startWar`, `warTick`, `endWar`, `canInvade`, `peaceThreshold` in `core`; tick nella simulazione, invasione e negoziato fra le azioni; guerre in rosso sulla carta, territori annessi col colore del conquistatore.
13. ✓ Armi nucleari: `nuclearStrike`, `warEscalation`, `hasNukes` in `core`; escalation e ritorsioni nella simulazione, allerta nucleare per l'IA fuori dalle guerre.
14. ✓ Bilancio del giocatore: `initialBudget`, `evaluateBudget`, `applyBudget`, `monthlyBudget` in `core`; `Simulation.budget`, `proposeBudget`, `evaluateBudget`; schermata del bilancio (tasto B) e popolarità nella barra in alto.
15. ✓ Mandato: `nextElection`, `holdElection`, `unpopularityCheck` in `core`; `Simulation.daysToElection`, `terms`, fine partita per elezioni perse o 25 mandati; finestra di fine presidenza nel prototipo.
16. ✓ Consiglieri: `advisorReport`, `cabinetBriefing`, `Simulation.advisorContext` in `core`; rapporti (tasti 1–7) e riunione di gabinetto (G) nel prototipo. I ritratti 64×64 si caricano da `public/consiglieri/<id>.bin` (un indice di palette per pixel); senza file compare un riquadro con le iniziali.
17. ✓ Ritratti dei consiglieri: generati con PixelLab (`create_image_pro`, canvas 64×64 con sfondo pieno e la palette del gioco passata come colori esadecimali, così ogni candidato è già sulla palette); il candidato scelto va in `data/sources/consiglieri/<id>.png` e `tools/build_portraits.py` scrive `packages/app/public/consiglieri/<id>.bin` (per l'Italia `tools/build_portraits_it.py` e poi `build_portraits.py IT`, in `consiglieri/IT/`; lo stesso per il Regno Unito con `build_portraits_uk.py` e `UK`, per la Cina con `build_portraits_ch.py` e `CH`, per la Russia con `build_portraits_rs.py` e `RS`) (4096 byte, indici 0 e 16–159) più un'anteprima. Nella riunione di gabinetto ogni parere ha accanto il volto, ritagliato 32×32 dal ritratto (`drawFace` in `main.ts`), senza cambiare la logica di `core`.
17. ✓ Generatore di scenari: `applyDrift` e `worldFromPack(…, { drift, protect })` in `core`; nel prototipo schermata iniziale (anno, seme, deriva, elezioni), salvataggio automatico mensile in `localStorage` con le ultime 300 notizie, Esc per il menu, F5/F9.
18. ✓ Carta politica: `MapStyle.view` "politica" (predefinita: ogni paese a tinta piena, il rilievo sposta il tono di ±2 nella rampa del colore) o "fisica" (il rilievo PixelLab con una velatura); tasto V.
22. ✓ Vista ingrandita (tasto Z, rotella del mouse): una finestra 640×321 sulla carta 4×, al livello "regione" a 1:1 e al livello "paese" con i pixel raddoppiati.
   - Carta: `python3 tools/build_map.py 2560` scrive `carta_2560.bin` e `carta_2560.json`, con le stesse tessere della carta base e altezza esattamente 4 × 321.
   - Rilievo: `python3 tools/build_relief.py sorgente|rilievo 2560`. La terra della sorgente viene dal raster Natural Earth I con rilievo ombreggiato (`NE1_50M_SR_W`, 1:50m, pubblico dominio, in `data/sources/naturalearth/`), riproiettato in Miller. Ogni pixel prende il colore del bioma della sorgente più vicino alla tinta media della zona (`RASTER_BIOMES`), con il chiaroscuro del raster accentuato; il ghiaccio vale solo sopra i 50° di latitudine. I laghi del raster restano blu. I 18 tasselli 512×460 si sovrappongono di almeno 32 pixel e si fondono gradualmente; quelli con meno dello 0,5% di terra non vanno a PixelLab (17 generazioni in tutto, stessi parametri della carta base, uscita 512×460). Riducendo alla palette, sotto i 48° di latitudine niente grigi della neve.
   - Nel prototipo la carta 4× si carica la prima volta che serve. `drawMap(…, win)` disegna una `MapWindow` (angolo, dimensioni, ingrandimento), che in orizzontale si ripete; `windowToMap` e `tileAt(…, win)` convertono i punti dello schermo. Z o la rotella centrano la vista sul paese scelto o sul punto sotto il mouse; trascinando la carta ci si sposta. Il centro di un paese è la mediana dei suoi pixel pesati per la superficie vera, così l'Alaska non sposta quello degli Stati Uniti.
19. ✓ Truppe e alleati: `deployTroops`, `homeTroops`, `reinforce`, `releaseDeployments` in `core`; `WorldState.deployments`, contributi per partecipante nelle guerre, `Simulation.decideSurrender`; azione "Schieramento di truppe" nel menu e finestra di resa o mobilitazione.
20. ✓ Disastri: `strikeDisaster` in `core`, opzione `disasters` della simulazione e della schermata iniziale, azione "Aiuti d'emergenza"; `Simulation.migrate` per i vecchi salvataggi.
21. ✓ Audio: `GameAudio` (Web Audio) carica `public/suoni/<nome>.ogg` e `public/musica/<nome>.ogg` se ci sono. `play(nome, volume, rate, delay)`: `rate` cambia l'intonazione, `delay` ritarda la partenza. Il contesto audio nasce al primo tasto, come chiedono i browser; M musica, U effetti, preferenze in `localStorage`.
   - Eventi (`SOUND_OF` in `main.ts`), in ordine di priorità: nucleare (attacco, ricaduta, inverno), guerra, sconfitta, disastro, vittoria, allarme, squillo (una decisione in attesa: proposta, reazione o resa), disordini, truppe (schieramenti, rinforzi, esercitazioni), conferma, fallimento, notizia, mese (fine mese; a fine anno più grave, `rate` 0,8). A ogni disegno suona solo il più importante fra le notizie nuove.
   - Interfaccia (`ui()` nei gestori dei tasti): cursore (frecce, pagine, clic sulla carta), clic (Tab, spazio, C, V, R, M, U), apri e chiudi (azioni, bilancio, consiglieri, riunione), regola (bilancio e schermata iniziale, più acuto quando il valore sale), ordine (azione, reazione o decisione inviata), rifiuto (azione non ammessa, nessun salvataggio, conferma richiesta), salvataggio (F5, F9) e avvio (nuova partita o caricata). Un evento copre il suono del tasto. Fa eccezione l'ordine: si sente subito e l'esito arriva 0,45 s dopo.
   - Musiche: `tema` e `crisi` (giocatore in guerra, pace mondiale ≤ 2 o fine partita).
22. ✓ Suoni e musiche: `tools/build_audio.py` li produce da zero, senza campioni esterni e senza PixelLab (l'audio di PixelLab richiede il Tier 2). Ci sono due strade:
   - sintesi FM a due operatori alla OPL2 (inviluppi esponenziali, retroazione del modulatore, rumore filtrato) per i suoni elettronici e meccanici;
   - partiture MIDI scritte nello script e suonate da FluidSynth con un soundfont General MIDI (predefinito `FluidR3_GM.sf2`, oppure `SOUNDFONT=…`) per ottoni, archi, timpani e tamburi, cioè guerra, vittoria, sconfitta, truppe, disordini, avvio e le due musiche.

   Le musiche sono loop esatti: la coda che supera l'ultima battuta si somma all'inizio. I livelli sono equilibrati: loudness momentanea di picco −14 dBFS per gli eventi, da −18 a −24 per l'interfaccia, −20 dBFS RMS per le musiche, picco sempre sotto −1 dBFS. Lo script scrive Vorbis mono a 44,1 kHz (`ffmpeg`, qualità 4) e lascia MIDI e WAV in `data/sources/audio/`. Il rumore usa un seme per nome, quindi `python3 tools/build_audio.py <nome>` rifà un solo file identico.

La grafica pixel-art (ritratti dei consiglieri, icone, mappa, elementi d'interfaccia) si genera con PixelLab, riducendo poi i colori alla palette del gioco.

## Schermo 960×540 (22 dicembre 2026)

Lo schermo è passato da 640×480 a 960×540: 16:9, 256 colori. Le misure dei punti qui sopra (640×480, carta 640×321, vista ingrandita «4×») sono quelle di allora. Il gioco resta nel browser, in TypeScript.

- **Palette** (`packages/ui/src/palette.ts`). Sedici rampe da sedici toni. Le nuove (mare, foresta, sabbia, roccia, ghiaccio, pelle, acciaio) cambiano tinta dallo scuro al chiaro, così le ombre sono fredde e le luci calde. Gli script Python usano la stessa tavola in `tools/palette.py`, e un test le confronta.
- **Carta** (`tools/build_map.py`). La base è larga quanto lo schermo, 960×481; quella ingrandita resta 2560×1284 e non è cambiata.
- **Rilievo** (`tools/build_relief.py`). C'è una sola sorgente, il montaggio a 2560 fatto con PixelLab. Lo stadio `rilievo 2560` lo riduce alle rampe nuove, lo stadio `mondo` ne ricava la carta 960×481.
- **Vista politica** (`map.ts`). `hillshade` confronta ogni punto del rilievo con la media dei suoi dintorni: ne restano monti e valli, non le macchie di clima. I confini hanno la tinta del paese, più scura, e i laghi restano d'acqua. L'app ricopia l'ultimo disegno finché colori, evidenza e vista sono gli stessi.
- **Vista fisica.** Il velo del colore copre 3 pixel su 16, 6 sotto il mouse e 5 per il paese scelto, che si riconosce dal contorno: il rilievo si vede sempre.
- **Globo** (`globe.ts`). La carta del rilievo proiettata su una sfera, con luce, atmosfera e notte a dithering, centrata sul paese scelto nella schermata iniziale.
- **Ritratti** (`refine.ts`). I file restano 64×64. `refine2x` li porta a 128×128 smussando le diagonali e sfumando i passaggi di tono, sempre dentro la palette. Nella riunione di gabinetto il volto è 48×48.
- **Finestre** (`widgets.ts`, `layout.ts`). Cornice d'acciaio, titolo sfumato, ombra, viti; quello che sta sotto una finestra aperta va in ombra. Sulla carta la scheda e le notizie galleggiano sugli oceani. L'elenco mostra anche la cartina del paese. Agenda, posta, gabinetto e sala della guerra si accorciano al contenuto (`adatta`).

Nessuna immagine nuova da PixelLab: i crediti sono finiti, e tutto è ricavato dal materiale che c'era.

## Partite salvate, gioco senza rete e controlli

- **Un solo formato** (`packages/app/src/salvataggi.ts`): la partita in corso, quelle conservate e i file hanno la stessa forma, `SavedGame`. `controlla` ne verifica i campi e tiene solo le scelte note. Per un file, `daFile` ricostruisce anche la partita e la fa avanzare di un giorno su una copia, prima di accettarla.
- **Archivio** (`archivio.ts`): otto posti in IndexedDB, con le schede dell'elenco separate dalle partite e scritte nella stessa transazione. La `firma` di una scheda dice se la partita in corso è già conservata: se non lo è, una nuova partita o un caricamento propongono di conservarla.
- **Senza rete** (`sw.js`, `rete.ts`, `vite.config.ts`): la build scrive nel service worker l'elenco dei file con l'impronta SHA-256. Il gioco e la carta si scaricano all'installazione, scenari e musica subito dopo in secondo piano (non con il risparmio dati). Nella cache ogni file sta sotto percorso e impronta, quindi una versione nuova riscarica solo ciò che è cambiato e un file inatteso non entra. La versione nuova aspetta che il giocatore la scelga nella schermata iniziale, o che il gioco venga chiuso. `version.json` passa sempre dalla rete. In sviluppo il service worker non si registra: si prova con `npm run build` e il server `build` di `.claude/launch.json` (porta 4173).
- **Controlli su GitHub** (`.github/workflows/controlli.yml`): scenari, tipi, test e build a ogni push su `main` e a ogni pull request, con le azioni fissate per commit e permessi di sola lettura.
