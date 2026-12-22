# Sala Operativa

*[English version](README.en.md)*

[![Controlli](https://github.com/Indr1d-C0ld/Sala-Operativa/actions/workflows/controlli.yml/badge.svg)](https://github.com/Indr1d-C0ld/Sala-Operativa/actions/workflows/controlli.yml)

> **In English.** *Sala Operativa* ("the situation room") is a pixel-art geopolitical simulation set between 1990 and 2026. You lead the United States, China, Russia, the United Kingdom or Italy in a world of more than two hundred countries built from the real CIA World Factbook: diplomacy, covert operations, wars, the federal budget, elections and nuclear crises, on a 960×540, 256-color pixel-art screen inspired by 1990s SVGA games. It runs in the browser, in English or Italian: [play online](https://timrouter.dns.army/sala-operativa/?lang=en) (press **L** on the start screen to switch language) or read the full [English README](README.en.md).

**Una simulazione geopolitica in pixel-art, dal 1990 al 2026.** Guidi gli Stati Uniti, la Cina, la Russia, il Regno Unito o l'Italia in un mondo di oltre duecento paesi costruito sui dati reali del CIA World Factbook, fra diplomazia, operazioni coperte, guerre, bilancio, elezioni e crisi nucleari. Ogni partita parte dall'anno che scegli e può restare fedele alla storia o deviare verso un mondo alternativo.

Il gioco è **in italiano e in inglese** ed è ispirato a *Shadow President* (D.C. True, 1993). Di quel gioco riprende il modello di simulazione, ricostruito con il reverse engineering per studio. Nome, grafica, suoni e testi sono originali, e del gioco originale non viene distribuito nulla.

![La mappa politica del 1990](docs/immagini/mappa-1990.png)

> Prototipo giocabile nel browser, schermo 960×540 (16:9) a 256 colori, in stile SVGA anni '90: si gioca anche online su https://timrouter.dns.army/sala-operativa/. Licenza [GPL-3.0](LICENSE).

## Immagini

| | |
|---|---|
| ![Schermata iniziale](docs/immagini/titolo.png) | ![Mappa con le notizie del giorno](docs/immagini/mappa-notizie.png) |
| **Nuova partita**: il globo mostra il paese scelto; anno, seme, difficoltà, storia scritta, deriva, elezioni, disastri, agenda, ritmo delle guerre | **La sala operativa**: carta politica per ideologia e notizie dal mondo |
| ![Allarme rosso: l'Iraq sta per invadere il Kuwait](docs/immagini/reazione-probabilita.png) | ![Riunione di gabinetto](docs/immagini/gabinetto.png) |
| **Allarme rosso**: 3 agosto 1990, l'Iraq sta per invadere il Kuwait; ogni reazione con la probabilità di fermarlo, il veto e il costo | **Riunione di gabinetto**: il parere dei consiglieri sull'azione scelta |
| ![La crisi del Golfo sulla carta](docs/immagini/mappa-tensione.png) | ![Sala della guerra](docs/immagini/sala-guerra.png) |
| **Tensione sulla carta**: avviso CIA e truppe irachene al confine del Kuwait; in alto la spia della pace mondiale | **Sala della guerra**: truppe, caduti, fronte, obiettivo e rifornimenti; si può proporre una tregua o mandare rinforzi |
| ![Rapporto sul 1990](docs/immagini/rapporto-anno.png) | ![Agenda presidenziale](docs/immagini/agenda.png) |
| **Rapporto di fine anno**: popolarità e cause, PIL, pace, guerre, regimi caduti, amici e nemici | **Agenda presidenziale**: tre obiettivi per mandato, giudicati al voto, e un punteggio storico |
| ![Posta diplomatica](docs/immagini/posta.png) | ![Menu delle azioni](docs/immagini/azioni.png) |
| **Posta diplomatica**: le proposte minori del mese, tutte insieme, con il loro effetto | **Azioni**: diplomazia, commercio, operazioni coperte, forza militare e nucleare, con le probabilità di riuscita e il costo in capitale politico |
| ![La crisi del Golfo: il Kuwait è occupato](docs/immagini/storia.png) | ![Il mondo alla fine del 1993](docs/immagini/mappa-1993.png) |
| **La storia chiede una scelta**: settembre 1990, il Kuwait è occupato; coalizione, sanzioni o fatto compiuto | **Un mondo che cambia forma**: 1993, l'URSS e la Jugoslavia non ci sono più e la carta segue i confini nuovi |
| ![Bilancio federale](docs/immagini/bilancio.png) | ![Minaccia nucleare: credibilità e costo di un bluff](docs/immagini/reazione.png) |
| **Bilancio federale**: imposte e spese, con la proiezione di crescita, saldo e popolarità | **Minacce credibili**: quanto vale la minaccia nucleare per il Kuwait, e quanto costa se cade nel vuoto |
| ![Rapporto della Segretaria di Stato](docs/immagini/consigliera-stato.png) | ![Rapporto del Segretario alla Difesa](docs/immagini/consigliere-difesa.png) |
| **Consiglieri**: sette collaboratori; la Segretaria di Stato dice che cosa ricorda di noi il paese selezionato | **Difesa**: arsenali, truppe all'estero e grandi potenze |
| ![Un alleato è stato invaso](docs/immagini/alleato-invaso.png) | ![La carta dei rapporti con noi](docs/immagini/mappa-rapporti.png) |
| **Difesa collettiva**: la Russia invade la Polonia e il patto NATO ci chiama; onorarlo, limitarsi a un embargo o tradirlo | **Rapporti con noi**: verde gli amici, rosso gli ostili |
| ![Elenco dei paesi](docs/immagini/elenco.png) | ![Squadre e alleanze](docs/immagini/squadre.png) |
| **Elenco e scheda**: la cartina del paese, economia, forze armate, ideologia, leadership e malcontento | **Alleanze**: la carta colorata per squadre (o per regioni) |
| ![Vista fisica](docs/immagini/vista-fisica.png) | ![L'Unione Sovietica selezionata](docs/immagini/mappa-urss.png) |
| **Vista fisica**: il rilievo pixel-art sotto i confini | **Il mondo del 1990**: Unione Sovietica, Jugoslavia, le due Germanie |
| ![Partite salvate](docs/immagini/partite.png) | ![L'Italia e la guerra del Golfo](docs/immagini/italia.png) |
| **Partite salvate**: la partita in corso e otto posti, da caricare, portare su un file o riprendere da un file | **La storia vista da Roma**: la coalizione attacca in Kuwait e chiede un contributo all'Italia |
| ![Il gabinetto italiano](docs/immagini/gabinetto-italia.png) | ![Indire le elezioni nel Regno Unito](docs/immagini/elezioni-anticipate.png) |
| **Il gabinetto italiano**: ministri e consiglieri di Palazzo Chigi, con i loro ritratti | **Votare quando conviene**: a Londra la data delle elezioni la sceglie il governo, e la campagna può andare male |
| ![Il partito sfida il primo ministro](docs/immagini/sfida-partito.png) | ![Il capo di gabinetto di Downing Street](docs/immagini/capo-gabinetto-regno-unito.png) |
| **Il partito vuole un altro capo**: con la popolarità a picco la sfida arriva dai tuoi | **Il rapporto del capo di gabinetto** di Downing Street, con il bottone per indire le elezioni |
| ![La piazza protesta in Cina](docs/immagini/piazza-cina.png) | ![Il giudizio del congresso del Partito](docs/immagini/congresso-cina.png) |
| **Chi non può votare protesta**: trattare, aspettare o mandare la polizia, sapendo che ci saranno morti | **Il congresso al posto del voto**: a Pechino contano popolarità, presa sul paese e crescita |
| ![La fiducia di Washington nella Cina](docs/immagini/washington-cina.png) | ![Un vicino della Russia guarda a ovest](docs/immagini/vicino-russia.png) |
| **Washington dall'altra parte**: la fiducia degli Stati Uniti in noi, e i limiti al commercio quando cala | **I vicini della Russia guardano a ovest**: aiutarli, lasciarli andare o minacciarli, e perderli |
| ![Le truppe russe al confine ucraino](docs/immagini/confine-ucraina.png) | ![Il rapporto del ministro degli Esteri russo](docs/immagini/esteri-russia.png) |
| **La storia dall'altra parte**: a Mosca la guerra è una scelta, e la risposta già pronta è non farla | **Il ministro degli Esteri russo** dice chi si fida meno e chi se n'è già andato |

## Che cosa c'è nel gioco

- **Il mondo vero, anno per anno.** Tutte le 37 edizioni del CIA World Factbook, dal 1990 all'edizione finale del 2026: economia, popolazione, forze armate, governi, religioni, confini. Gli stati scomparsi (URSS, Jugoslavia, Cecoslovacchia, le due Germanie, i due Yemen) compaiono negli anni giusti.
- **Cinque paesi da guidare.** Gli **Stati Uniti**, che guidano le alleanze; la **Cina**, il gigante che cresce sotto gli occhi di Washington; la **Russia** dal 1992, un grande arsenale su un'economia fragile; il **Regno Unito**, potenza nucleare all'ombra di Washington; l'**Italia**, media potenza nella NATO. L'Italia vota ogni cinque anni, ma sotto il 38% di popolarità il Parlamento può aprire una crisi di governo: si chiede la fiducia, spendendo capitale politico, o si va al voto anticipato. Quando Washington va in guerra si sceglie se mandare truppe, dare solo le basi o restarne fuori. Dieci eventi storici hanno scelte italiane, dal Golfo del 1990 alla lira, allo spread e all'Ucraina. Il Regno Unito può indire le elezioni quando gli conviene (tasto P), spendendo capitale politico e rischiando una campagna sbagliata; sotto il 35% è il partito a sfidare il suo capo. I suoi eventi sono dodici, dalla tassa per testa alla sterlina, dall'Irlanda del Nord alla Scozia e alla Brexit. In Cina non si vota: ogni cinque anni il congresso del Partito giudica popolarità, presa sul paese e crescita, e se il giudizio crolla prima i dirigenti chiedono un congresso straordinario. Chi non può votare protesta, e tocca a te rispondere: la forza costa vite, consenso e fiducia. Gli Stati Uniti sono l'avversario, e limitano il commercio quando si fidano poco. Quattordici eventi, dall'anno dopo Tienanmen a Hong Kong, alla pandemia e alla crisi delle case. In Russia al voto conta anche la presa sul paese, e i vicini dell'ex Unione Sovietica guardano a ovest: si possono aiutare, lasciar andare o minacciare, ma le minacce li allontanano. I sedici eventi, dai prezzi liberi del 1992 alla Cecenia, al Kursk, alla Crimea e all'Ucraina, mettono le guerre in mano a chi gioca: nessuna parte da sola, i testi dicono i morti, e aggredire non conviene. Cariche, consiglieri, guida e bilancio parlano la lingua del paese scelto.
- **Generazione all'avvio.** Quello che il Factbook non dice si genera con regole e seme: ideologia, etica e ambizione dei governi, livello di pace, arsenali nucleari, regioni, alleanze, contingenti all'estero.
- **Deriva della storia.** Da "storica" ad "alternativa": regimi che cambiano, economie ed eserciti rimescolati, nuove potenze nucleari. Lo stesso seme ricrea lo stesso mondo.
- **26 azioni** con le probabilità di successo del modello originale: dagli inviati di pace agli aiuti d'emergenza, dall'embargo al colpo di stato, dallo schieramento di truppe all'attacco nucleare.
- **Storia scritta e crisi.** Partendo nel 1990 la crisi del Golfo arriva alle sue date, come nello scenario originale, mentre Somalia ed Etiopia sono già in guerra; nel 2008 c'è la Georgia, nel 2026 la guerra fra Russia e Ucraina è in corso. Quando il mondo tace troppo a lungo, una coppia di paesi ostili entra in crisi: condanne, avviso della CIA, truppe al confine, forse l'invasione. Il paese minacciato può chiederti aiuto.
- **Tre livelli di difficoltà** (tranquillo, storico, turbolento) e, a scelta, l'**agenda presidenziale**: tre obiettivi per mandato, un punteggio storico e la vittoria alle seconde elezioni o a fine 2026.
- **Scelte che pesano.** Ogni azione consuma **capitale politico**, che cresce ogni mese con popolarità e LER; ripetere la stessa mossa costa di più e rende meno. Le minacce valgono quanto sono credibili, un bluff si paga, e abbandonare un amico aggredito costa popolarità.
- **Un mondo che ricorda.** Ogni paese conserva fiducia o rancore per quello che gli fai: sfumano solo con gli anni e guidano le scelte dell'IA.
- **Alleanze con difesa collettiva**, anno per anno: NATO, Patto di Varsavia, OTSC, trattati del Pacifico, Cina e Corea del Nord. Chi invade un membro trova anche gli altri; quando tocca a noi, tradire il patto costa consenso e alleati.
- **Economia collegata.** Embarghi e sanzioni pesano su chi li subisce e un poco su chi li impone, le guerre dei produttori fanno salire il petrolio, le crisi spingono i rifugiati nei paesi vicini.
- **Un mondo che agisce da solo.** Ogni settimana i paesi IA scelgono bersagli e azioni; prima di un'aggressione il tempo si ferma e puoi reagire con proteste, sanzioni ONU (con il veto), tagli commerciali o minacce.
- **Scelte leggibili.** Ogni reazione mostra la probabilità di fermare l'aggressore, il veto, il costo e il rischio atomico; ogni proposta il suo effetto; le proposte minori arrivano insieme nella posta diplomatica di fine mese. Le notizie si dividono in crisi, mondo e rumore, e il mese si ferma alla prima crisi.
- **Rapporto di fine anno e consuntivo**: popolarità e le sue cause, PIL, pace mondiale, guerre, regimi caduti, amici e nemici, con ▲▼. Sulla carta, icone per guerre, truppe al confine e avvisi CIA, e la spia della pace mondiale.
- **La storia, con le tue scelte.** 34 eventi per tutti (più 16 per chi guida la Russia, 14 per la Cina, 12 per il Regno Unito e 10 per l'Italia) dal 1990 al 2023, dalla fine dell'URSS all'11 settembre, dalla crisi del 2008 alle primavere arabe e all'Ucraina. Avvengono solo se il mondo è quello giusto, e quando toccano a te puoi cambiarne l'esito.
- **Paesi che nascono, cadono e rinascono.** 27 stati nuovi cambiano la carta. Un paese conquistato resta occupato: la resistenza logora chi lo tiene, e può liberarlo.
- **Guerre con un fronte** che avanza e arretra, un obiettivo (territorio, cambio di regime, conquista, liberazione), linee di rifornimento, rinforzi e tregue; perdite, civili e danni economici; alleati che difendono i paesi in cui hanno truppe; escalation nucleare di chi perde.
- **Armi nucleari** con ricaduta regionale, crollo mondiale e **deterrenza vera**: chi è colpito e ha ancora un arsenale risponde con l'atomica.
- **Disordini sociali** in dieci stadi, dalle riunioni di protesta alla guerra civile, con cambi di regime.
- **Disastri**: carestie, terremoti, alluvioni, incidenti; quelli provocati dall'uomo hanno un colpevole, che la CIA scopre.
- **Elettori dalla memoria corta**: una guerra vinta o un grande evento spostano la popolarità, ma in un anno o due l'effetto svanisce; al voto contano economia, diplomazia e amici difesi. La crescita che pretendono cambia con i tempi: di più nelle espansioni, di meno dopo una crisi. Quando un amico è attaccato conta il risultato: una protesta a vuoto costa quanto il silenzio.
- **Il presidente**: bilancio federale con quattro imposte e quattro spese che seguono il PIL, debito con interessi, una difesa che se smantellata allontana gli alleati, popolarità, elezioni ogni quattro anni (cinque in Italia e nel Regno Unito; in Russia ogni sei dal 2012; in Cina il congresso del Partito, ogni cinque), rischio di destituzione sotto il 15% (con un mese di preavviso), vittoria dopo venticinque mandati o, con l'agenda, alle seconde elezioni. Golpe e attentati stranieri contro il presidente aprono una crisi invece di chiudere la partita, e la CIA permette di sventarli.
- **Pixel-art a 960×540, in 16:9 e 256 colori.** Una sola palette di sedici rampe per carta, ritratti e finestre; il globo della schermata iniziale gira sul paese scelto, la carta a tutto schermo ha i rilievi ombreggiati sotto i colori politici, la scheda di ogni paese la sua cartina.
- **Sette consiglieri** per ogni paese, con ritratti pixel-art e rapporti propri; la riunione di gabinetto prima di ogni decisione.
- **Partite salvate**: quella in corso si salva da sola ogni mese; altre otto si conservano nel browser, e ciascuna si può esportare in un file, come copia o per continuare su un altro dispositivo.
- **Installabile e senza rete**: dal menu del browser il gioco si installa come un'app, su computer e telefono. Alla prima visita scarica i suoi file (circa 30 MB, 5 compressi) e da lì funziona anche senza connessione.
- **Musica e suoni** originali in stile scheda audio anni '90 (sintesi FM e General MIDI).

## Come si gioca

| tasto | azione |
|---|---|
| clic sulla mappa, ↑ ↓ | scegli un paese |
| **A** | azioni contro il paese scelto (Invio per eseguire, **G** per la riunione di gabinetto); operazioni coperte, attacchi, invasioni e atomica chiedono una seconda conferma con probabilità e costo |
| **B** | bilancio federale (vale dal 1° gennaio) |
| **1 – 7** | rapporti dei consiglieri |
| **Spazio** / **Invio** | avanza di un giorno / di un mese |
| **N** | archivio delle notizie (**F**: solo le importanti o tutte) |
| **W** | sala della guerra: lati, truppe, forza, caduti; Invio avanza fino alla svolta |
| **O** | agenda presidenziale (se attiva) |
| **P** | indire le elezioni, dove il governo può farlo (Regno Unito) |
| **H** o **?** | tutti i comandi (si toccano per eseguirli) e la guida della prima partita |
| **Tab** | mappa o elenco dei paesi |
| **C** / **V** | colori della mappa (ideologia, squadre, regioni, rapporti con noi) / vista politica o fisica |
| **Z**, rotella | ingrandisci la mappa: mondo, regione, paese (trascinala per spostarti) |
| **M** / **U** | musica / effetti sonori |
| **F5** / **F9** | salva / ricarica la partita salvata (con conferma) |
| **S** | partite salvate: Invio carica, **S** conserva nel posto scelto, **E** esporta, **I** importa, **Canc** elimina |
| **Esc** | torna al menu iniziale |
| **L** | italiano o inglese; anche con `?lang=it` o `?lang=en` nell'indirizzo |

Quando arriva un allarme, una richiesta d'aiuto, una proposta, la posta diplomatica o la resa, il tempo si ferma finché non scegli: per un attimo la finestra non accetta conferme, così un Invio tenuto premuto non sceglie al posto tuo.

**Dal telefono** si gioca col tocco: menu, scelte, bilancio e voci dell'aiuto si toccano, la carta si sceglie e si sposta col dito, e una barra di comandi (Giorno, Mese, Azioni, Bilancio, Consiglieri, Guerre, Agenda, Conferma, Indietro, Aiuto, Schermo intero) prende il posto della tastiera. Si gioca meglio col telefono in orizzontale. Lo schermo si adatta alla finestra: in multipli interi da 2× in su, in scala libera sotto. La prima volta il gioco parla italiano se il browser è in italiano, altrimenti inglese; la scelta fatta con L resta nel browser, e la partita salvata continua in tutte e due le lingue.

## Avvio rapido

Servono **Node.js 22** o successivo e **Python 3** (solo per rigenerare gli scenari).

```bash
git clone https://github.com/Indr1d-C0ld/Sala-Operativa.git
```

```bash
cd Sala-Operativa && npm install
```

```bash
npm run scenari
```

```bash
npm run dev
```

Il prototipo si apre su http://localhost:5173. `npm run scenari` genera i pacchetti di partenza dei 37 anni (circa 20 MB) dal database del Factbook incluso nel repository; `npm run build` produce la versione statica in `packages/app/dist/`.

```bash
npm test
```

```bash
npm run typecheck
```

A ogni push su `main` e a ogni pull request, GitHub rigenera gli scenari ed esegue tipi, test e build ([controlli.yml](.github/workflows/controlli.yml)). I 75 test che leggono i file del gioco originale lì si saltano, perché quei file non sono nel repository.

`npm run taratura` simula molte partite senza interfaccia e riassume il comportamento del mondo (guerre, annessioni, atomiche, decisioni vere, notizie significative, fini della partita per causa) per livello di difficoltà; le opzioni sono in testa a `tools/taratura_ia.ts`.

`npm run strategie` fa giocare presidenti automatici con strategie diverse (stare fermi, ripetere una mossa, minacciare sempre l'atomica, azzerare la difesa, governare con prudenza) e confronta popolarità, PIL, debito e fine della partita: nessuna scorciatoia deve rendere più del buon governo. Le opzioni sono in testa a `tools/strategie.ts`.

`npm run guerre` forza alcune invasioni e conta come finiscono (respinte, tregue, conquiste) e in quanti giorni. Le opzioni sono in testa a `tools/guerre.ts`.

## Struttura

| percorso | contenuto |
|---|---|
| `packages/core` | la simulazione, pura e deterministica: mondo, sistemi (economia, influenza, alleanze, azioni, IA, guerra, nucleare, disordini, disastri, bilancio, capitale politico, memoria diplomatica, difesa collettiva, embarghi, petrolio e rifugiati, occupazioni, eventi storici, mandato, consiglieri, sceneggiature, crisi, notizie, annali, agenda), salvataggi; 304 test (415 in tutto) |
| `packages/data` | le regole: profilo "classico" ricavato dall'originale, regole di generazione del mondo, sceneggiature (1990, 2008, 2026), eventi storici, stati che nascono e schede dei paesi giocabili (si guidano Stati Uniti, Cina, Russia, Regno Unito e Italia: `docs/PIANO-PAESI.md`) |
| `packages/ui` | lo schermo 960×540 a 256 colori: framebuffer, palette, dithering, font bitmap, finestre, carta con rilievo ombreggiato, globo, raffinamento dei ritratti |
| `packages/app` | il gioco nel browser: schermate, testi italiani e inglesi (`src/testi/it.json`, `src/testi/en.json`, nomi dei paesi in `paesi.json` e `paesi.en.json`, frasi diverse per paese guidato in `varianti/`), audio, mappa, ritratti, scenari, partite salvate e il service worker per giocare senza rete |
| `data/` | `worldbook.sqlite`: il CIA World Factbook 1990–2026 normalizzato ([data/README.md](data/README.md)) |
| `tools/` | strumenti Python: costruzione del database, esportazione degli scenari, carta, rilievo, ritratti, audio, reverse engineering |
| `docs/` | [MODELLO.md](docs/MODELLO.md) (il modello di simulazione), [MOTORE.md](docs/MOTORE.md) (motore e architettura), [STATO.md](docs/STATO.md) (diario dei lavori) |
| `re/` | [FORMATS.md](re/FORMATS.md): formati dati e formule del gioco di riferimento ricostruiti con il reverse engineering |

## Dati, fonti e crediti

- **CIA World Factbook** 1990–2026 (pubblico dominio, opera del governo USA), tramite l'archivio [MilkMp/CIA-World-Factbooks-Archive-1990-2025](https://github.com/MilkMp/CIA-World-Factbooks-Archive-1990-2025) e [factbook/factbook.json](https://github.com/factbook/factbook.json).
- **Natural Earth** 1:50m, confini degli stati e raster "Natural Earth I" con rilievo ombreggiato (pubblico dominio), per la carta politica e per il rilievo della vista ingrandita.
- **Grafica pixel-art**: rilievo della carta e ritratti dei consiglieri generati con [PixelLab](https://www.pixellab.ai/) e ridotti alla palette del gioco; i consiglieri italiani, britannici, cinesi e russi sono ricavati da altri candidati della stessa serie, ridisegnati in parte (`tools/build_portraits_it.py`, `tools/build_portraits_uk.py`, `tools/build_portraits_ch.py`, `tools/build_portraits_rs.py`).
- **Suoni e musiche**: composti e sintetizzati per il progetto (`tools/build_audio.py`).
- **Contingenti militari e arsenali nucleari** di partenza: stime pubbliche arrotondate, nelle regole di generazione.

## Reverse engineering e diritti

Il modello di simulazione è stato ricostruito studiando l'eseguibile di *Shadow President* con Ghidra e strumenti propri: formati dei file, formule, tabelle e regole sono documentati in [re/FORMATS.md](re/FORMATS.md), a scopo di studio e interoperabilità. Il repository **non contiene** l'eseguibile, gli asset, i testi o il manuale del gioco originale: restano fuori dal controllo di versione, e i test che li usano si saltano da soli se mancano. *Shadow President* è un marchio dei rispettivi titolari; questo progetto non è affiliato né approvato da loro.

## Stato

Il gioco è un **prototipo giocabile** completo nei sistemi principali. Fra i passi possibili: altri paesi giocabili, un'app Android. Le scelte di modello ancora provvisorie sono segnate con ◇ in [MODELLO.md](docs/MODELLO.md); il diario completo è in [STATO.md](docs/STATO.md).

## Licenza

Distribuito secondo i termini della [GNU General Public License v3.0](LICENSE) o successiva (GPL-3.0-or-later).
