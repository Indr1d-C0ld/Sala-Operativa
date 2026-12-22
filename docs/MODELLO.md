# Il modello di simulazione: sintesi per il nuovo gioco

Questo documento riassume il modello di simulazione del gioco originale (Shadow President, 1993), ricostruito con il reverse engineering, e indica come portarlo nel nuovo gioco.

L'originale serve solo da riferimento per le regole; nome, testi, grafica e suoni del nuovo gioco saranno originali. Il nuovo gioco sarà interamente in italiano. I dettagli tecnici (offset, funzioni, codice) sono in [`re/FORMATS.md`](../re/FORMATS.md); qui c'è il modello a livello di progetto.

Legenda della verifica:
- **✓** formula riprodotta esattamente sui sei scenari salvati del gioco;
- **≈** riprodotta in gran parte, con scarti spiegati (dati ritoccati a mano dagli autori, ordine dei passi);
- **◇** ricostruita dal codice ma non verificabile sui dati.

---

## 1. Struttura generale

Il mondo è fatto di **168 paesi** (165 attivi nel 1990), **17 regioni** che si sovrappongono e uno **stato mondiale** con totali, massimi e classifiche. Il giocatore guida gli Stati Uniti; tutti gli altri paesi sono IA.

Il tempo è un orologio in secondi. Il gioco avanza su tre scale:

| scala | cosa succede |
|---|---|
| **istante** (coda degli eventi) | azioni dei paesi, avvisi, eventi sociali, conseguenze nucleari, popolarità: ogni evento ha data, tipo, codice, chi agisce e il bersaglio |
| **fine mese** | economia USA, oscillazione della leadership, malcontento sociale, generazione degli eventi sociali |
| **fine anno** | 15 passi: crescita, informazioni mondiali, coalizioni, belligeranza, orientamento, regioni, World Team, commercio, bilanci, aiuti, spie, somma degli aiuti, ansie, controllo degli eventi |

Il modello è **deterministico, a parte i dadi**: tutto il caso passa per un solo generatore `rand(a,b)`. Con un seme fisso il nuovo gioco può essere riproducibile.

## 2. Lo stato di un paese

I nomi ufficiali tra parentesi vengono dal visualizzatore di debug interno all'originale.

**Economia**
- PIL (*Economic Power* = PIL/10⁵), crescita del PIL, popolazione e sua crescita;
- PIL pro capite, qualità della vita (*QOL*);
- spesa sociale, quote di PIL per istruzione e investimenti;
- riserve petrolifere (% mondiale), riserve strategiche.

**Forza**
- forza armata (truppe), spesa militare, *Military Capital* (qualità), potere militare = qualità × truppe;
- spesa nucleare, potere nucleare, livello nucleare 0–6, testate.

**Peso nel mondo**
- quote mondiali: militare, economica, nucleare;
- influenza totale (*TI*) e quelle regionali (*TRI*, *RMI*, *REI*);
- valore strategico (*Stratval*).

**Governo e società**
- ideologia (12 tipi), etica (1–6), ambizione (1–6);
- **LER**, l'efficacia della leadership (0–1);
- repressione (*Police State*, 0–4), malcontento (*Social Outcry*, 0–100);
- livello di pace (*Net Peace*, 1 guerra … 6 pace), belligeranza (% del PIL che il paese vuole spendere in difesa, media su 3 anni).

**Politica estera**
- orientamento (1 allineato al blocco dominante … 8 ostile);
- World Team (squadra di alleanza) e appartenenza alla coalizione mondiale;
- livello commerciale con ciascun donatore (1 bloccato … 4 nazione più favorita).

**Paure e bisogni**
- cinque **ansie** (nucleare, militare, politica, economica, sociale; 0–100);
- cinque **bisogni d'aiuto** (umanitario, economico, intelligence, militare, nucleare).

**Intelligence e aiuti**
- bilancio dell'intelligence e le sue parti: azioni coperte, aiuti all'intelligence, insurrezioni all'estero, spionaggio interno ed estero;
- bilanci d'aiuto per tipo;
- per ciascuno dei 15 donatori: aiuti ricevuti per tipo e spie presenti.

**Lo stato del mondo**
- totali (PIL, popolazione, potere militare e nucleare) e massimi (PIL pro capite, spesa militare e nucleare, crescita);
- livello di pace mondiale;
- coalizione mondiale, leader dei World Team, classifica delle ideologie, i 15 donatori.

Ogni regione tiene le stesse cose in piccolo: somme, medie, massimi, coalizione regionale, pace regionale.

## 3. I sistemi

### 3.1 Economia e crescita (fine anno, passo 1) ≈

- Il PIL cresce al proprio tasso; la popolazione pure.
- Ogni crescita sopra il 5% viene smorzata: ×0,2 sopra il 100%, ×0,3 sopra il 50%, altrimenti ×0,5, con un minimo del 5%. La crescita del PIL non scende sotto −15%.
- Gli aiuti economici ricevuti si sottraggono dalla base su cui si calcola la crescita.

Nel corso dell'anno la crescita cambia solo per eventi, azioni e (per gli USA) il bilancio.

### 3.2 Forza militare e nucleare ≈

- Spesa militare IA = PIL × belligeranza media / 100.
- Qualità = √(10·(spesa/truppe)/media mondiale); potere = qualità × truppe.
- Spesa nucleare = spesa militare × ambizione × 0,0027 × (livello nucleare + 1), ma zero per i paesi poco belligeranti.
- Potere nucleare = spesa nucleare / spesa militare × potere militare.

**Belligeranza** ✓: `(belligeranza precedente + T[pace][etica]) / 2`. La tabella 7×7 va dal 41% del PIL (spietato in guerra) allo 0,6% (onesto in pace).

### 3.3 Influenza e pace mondiale ✓

- Influenza = p_mil·quota militare + p_eco·quota economica.
- I pesi dipendono dalla pace mondiale: in guerra conta solo la forza (1/0), in piena pace soprattutto l'economia (0,1/0,9).
- Pace mondiale = Σ pace × influenza/100, in [1,6]; nel 1990 vale 3,92.
- Valore strategico = 5·[campo 144] + 100·riserve strategiche·(1 + influenza/10) − 100.

### 3.4 Coalizioni e World Team ✓

**Coalizione mondiale.** Le grandi potenze (quota militare ≥ 5%) formano la **coalizione minima vincente**: un egemone se supera il 50%, altrimenti la combinazione più piccola fra il 50% e il 65%. Nel 1990 sono USA + Cina.

**Regioni.** Lo stesso algoritmo vale per ogni regione, sull'influenza regionale (≥ 5%). L'influenza regionale usa pesi propri che dipendono dalla pace regionale: da 1/0 in guerra a 0,3/0,7.

**World Team.** I leader (quota militare o influenza ≥ 5%) si raggruppano per orientamento e ideologia. Gli altri paesi si uniscono a caso, con probabilità proporzionale all'influenza del leader.

### 3.5 Orientamento e relazioni ✓

**Orientamento.** Il gioco classifica le 12 ideologie per influenza totale. L'orientamento di un paese dipende dal posto della sua ideologia in classifica e dall'amicizia o inimicizia con quella dominante (tabella fissa), più alcune correzioni scritte a mano per singoli paesi.

**Relazione fra due paesi** (1 inimicizia … 7 armonia di interessi).
- Dipende da coalizione, squadra, influenza, etica e differenza di orientamento.
- Bonus per la stessa ideologia e per la coppia USA–Israele; malus per l'imperialismo.
- **Rivalità storiche scritte a mano**: India–Pakistan, Cina–Vietnam, Cina–India, Grecia–Turchia.

### 3.6 Ansie e bisogni (passo 13) ✓

Ogni paese confronta la propria situazione con un riferimento misto mondo/regione. Il peso dipende dalla taglia: le grandi potenze guardano al mondo per l'80%, i piccoli soprattutto alla regione.

| ansia | cosa la fa salire |
|---|---|
| nucleare | testate delle squadre rivali (per i leader); altrimenti ambizione, guerra, pochi armamenti propri, vicini nucleari (×3 senza squadra) |
| militare | quota militare piccola rispetto alla regione, guerra, ambizione |
| politica | LER basso, ambizione, repressione, guerra |
| economica | PIL pro capite e crescita sotto il riferimento |
| sociale | crescita demografica alta, repressione, ambizione, economia ferma |

I **bisogni d'aiuto** misurano quanto manca per arrivare al riferimento, moltiplicato per l'ansia corrispondente.

### 3.7 Aiuti esteri (passi 9, 10, 12) ✓/≈

- I **15 donatori** sono una lista fissa nello scenario.
- **Distribuzione:** ogni anno un donatore IA ridistribuisce tutto, ai paesi più poveri della metà e non nemici. Il 75% va agli alleati della propria squadra, il 25% ai paesi della stessa squadra o senza squadra. La quota di ciascuno è proporzionale al valore strategico, fino a coprire il bisogno.
- **Condizioni:** aiuti militari solo a orientamenti vicini; aiuti nucleari solo da potenze nucleari ambiziose a paesi meno armati.
- **Effetti degli aiuti ricevuti:**
  - economici → PIL;
  - umanitari → PIL pro capite e spesa sociale;
  - militari → spesa militare;
  - nucleari → spesa nucleare;
  - intelligence → spionaggio interno.

### 3.8 Commercio (passo 8) ✓

Il livello commerciale verso ogni donatore si ricalcola ogni anno dalle squadre: 4 se stessa squadra, 3 se una sola delle due ha una squadra, 2 se squadre diverse. Le misure commerciali scelte durante l'anno vengono quindi cancellate.

### 3.9 Bilanci (passo 9) ≈

Per ogni paese IA:
- bilancio dell'intelligence = 2% del PIL / media(pace, etica, 7 − ambizione);
- le sue parti: azioni coperte, aiuti all'intelligence (cresce con l'ambizione), insurrezioni, spionaggio interno, spionaggio all'estero (il resto);
- bilanci d'aiuto militari, economici, umanitari e nucleari, dalla spesa militare e dal PIL.

Ricevono i fondi per azioni coperte, insurrezioni e aiuti all'intelligence solo i paesi ricchi (PIL pro capite ≥ 4000 $) o influenti (almeno quanto il 15° donatore).

### 3.10 Spionaggio (passo 11) ≈

- I fondi per lo spionaggio all'estero si distribuiscono in proporzione al valore strategico dei paesi.
- Chi è in una squadra spia circa 3 volte di più le squadre rivali.
- La **posizione d'intelligence netta** di un paese è lo spionaggio interno meno le spie straniere che ospita.

### 3.11 Leadership, malcontento e cambio di regime (fine mese) ✓/◇

- **Repressione** = (5 − 0,9·etica)·3 / etica del leader dell'ideologia dominante, in [0,4]. ✓
- **Malcontento** = 25·repressione·min(3704/PIL pro capite, 1)·(0,03/(crescita + 0,002))². In pratica: povertà, repressione ed economia ferma. ✓
- **Eventi sociali:** con malcontento alto parte uno di dieci stadi (riunioni di protesta, dichiarazioni, manifestazioni, manifestazioni di massa, rivolte, attentato, violenza organizzata, insurrezione, colpo di stato, guerra civile). La tabella delle probabilità dipende dalla repressione. ◇
- **Esito:**
  - l'evento avviene o viene represso, secondo LER, repressione, etica, stadio e ansia sociale;
  - se avviene, il LER cala;
  - dalle manifestazioni di massa in su può seguire un **cambio di regime**: nuova ideologia e nuova etica nell'intervallo tipico dell'ideologia.
- **Recupero:** il LER risale lentamente se è sotto 0,5.

### 3.12 Azioni e probabilità ◇

Il catalogo comprende **26 azioni**, in cinque gruppi:
- **diplomatiche:** riforme, diritti umani, inviato di pace, scambio culturale, relazioni, legami economici, condanna, investimenti;
- **commerciali:** nazione più favorita … blocco;
- **coperte:** armi ai ribelli, spionaggio, sabotaggio, colpo di stato, assassinio;
- **militari:** negoziato di pace, pressioni sulla spesa militare, attacco chirurgico, invasione;
- **nucleari:** pressioni sulla spesa nucleare, attacco nucleare; più lo schieramento di truppe.

Ogni azione riesce se `rand(1,100)` resta sotto una soglia. La soglia dipende da diverse cose:
- affinità ideologica e relazione;
- leva economica: aiuti e investimenti del paese che agisce nel bersaglio, rispetto al PIL del bersaglio;
- divario d'influenza;
- ansie del bersaglio;
- LER: il tetto è 100 × LER, cioè il 50% all'inizio.

Le azioni coperte hanno un tetto fisso: sabotaggio 52%, colpo di stato 29%, assassinio 20,5%. Il commercio e l'invasione non tirano dadi: dipendono da requisiti (essere un donatore; avere truppe vicine o confini comuni).

Ogni azione riuscita sposta di poco la pace del bersaglio e di chi agisce (tra −20% e +10%), insieme a crescita, ambizione, etica e malcontento.

### 3.13 Eventi (coda) ◇

Oltre al tipo vuoto ci sono sei tipi di evento: azione IA, azione del giocatore (eseguita in differita), evento sociale, popolarità, conseguenze nucleari, avviso CIA. Gli scenari sono **sceneggiature scritte come eventi in coda**: per esempio la crisi del Golfo del 1990 con condanne, avvisi CIA e invasione del Kuwait il 2 agosto.

### 3.14 Guerra ◇

- I due lati sommano truppe, riserve, spesa e mobilitabili, e fanno la media di LER, ambizione e repressione. Chi difende in casa ha un piccolo vantaggio.
- **Potenza** = LER × ambizione × (truppe × spesa per soldato) × (1 − repressione/20).
- **Ogni tick:**
  1. il rapporto fra le potenze sceglie una riga nelle tabelle delle perdite;
  2. il gioco calcola morti militari e civili e il calo della forza %;
  3. il PIL del paese teatro perde lo 0,33% o il 2%;
  4. la leadership migliore infligge perdite extra.
- **Uscita:**
  - resa, quando la forza crolla;
  - annessione, se perdono i difensori;
  - escalation nucleare, se chi perde ha armi nucleari, ambizione alta e pace bassa.
- **Fine della guerra:** il teatro e i territori coinvolti restano belligeranti (pace 2,5–3), gli altri partecipanti tornano verso la pace.

### 3.15 Conseguenze nucleari ≈

Un attacco nucleare apre una sequenza di tre fasi:
1. **ricaduta regionale:** pace ×0,5 ed economia ×0,75 nella regione;
2. **spostamento delle alleanze;**
3. **effetti su tutti i paesi:** pace ×0,5, economia ×0,85, popolazione ×0,95, ansie nucleare e militare al massimo.

### 3.16 Il giocatore: bilancio USA e popolarità ≈

**Il bilancio.** Il giocatore regola quattro imposte (persone, società, vendite, dazi) e quattro spese (difesa, programmi sociali, assistenza estera, ricerca).
- Il gettito dipende dal PIL, dai profitti delle società e dalle importazioni.
- Il saldo si accumula nel debito.
- La **valutazione** calcola obiettivi di crescita, profitti, importazioni e popolarità, e l'economia vi converge in 12 mesi. Alzare le tasse pesa più che abbassarle.
- La difesa fissa anche gli aiuti esteri militari, nucleari e d'intelligence; l'assistenza estera quelli economici e umanitari.

**La popolarità.** Scende con le crisi, la crescita bassa e le guerre perse; sale con i successi.

**La fine della partita.** Arriva con l'assassinio del presidente, la destituzione (colpo di stato o insurrezione) o la guerra civile negli USA. ◇ Nel nuovo gioco il colpo di stato e l'assassinio riusciti di un paese IA aprono una crisi invece di chiudere la partita (vedi "Correzioni dell'audit di dicembre 2026" nella sezione 6).

### 3.17 ◇ Scelte che pesano (revisione del 22 dicembre 2026)

La [revisione](REVISIONE-2026-12-22.md) ha mostrato che le azioni erano gratuite e ripetibili, il primo colpo atomico restava senza risposta, la minaccia nucleare vinceva sempre e il bilancio premiava chi non lo toccava. Quattro gruppi di regole, ciascuno disattivabile (`packages/data/src/classic.ts`):

- **Capitale politico** (`rules.capital`, `systems/capital.ts`): riserva 0–100, 60 all'inizio, con un'entrata mensile di 8 + 0,15·popolarità + 6·LER. Ogni azione ha un costo (scambio culturale 4, golpe 30, invasione 40). Per 180 giorni la stessa azione sullo stesso paese costa il 50% in più a ogni volta e riesce al 70%; la popolarità che porta si moltiplica per 0,6 contro chiunque, ed è zero se l'azione fallisce. I fondi di spionaggio e aiuti vanno nel debito. Le azioni militari e nucleari non costano contro chi è in guerra con noi o ci ha colpito con l'atomica negli ultimi 60 giorni; la condanna chiesta da un paese minacciato è gratuita.
- **Seconda risposta nucleare** (`rules.secondStrike`): chi è colpito e ha ancora testate risponde entro poche ore, al 95% con un arsenale di livello ≥ 4, al 60% sotto. Lancia quante testate ha ricevuto, almeno la sua ambizione. Una risposta del giocatore può riceverne un'altra (35%). Il giocatore colpito perde 10 punti di popolarità, 25 se aveva lanciato o minacciato per primo. Le atomiche degli alleati del bersaglio restano allerte.
- **Minacce credibili** (`rules.reaction.threats`): la soglia delle minacce si moltiplica per la posta (1 se l'aggredito siamo noi, 0,8 un amico, 0,5 chiunque altro) e per la credibilità, che cala a ogni minaccia (×0,5 la nucleare, per tre anni; ×0,92 la militare, per un anno; poi ×0,85: vedi 3.21). Sanzioni, tagli commerciali e minaccia militare guadagnano punti in proporzione al nostro peso. Un bluff costa popolarità (0,5 la militare, 5 la nucleare); fermare un'aggressione senza l'atomica ne porta fino a 1,5; non reagire per noi o per un amico ne costa altrettanta. Il rischio atomico mostrato ora è reale.
- **Bilancio stabile** (`rules.budget`): la crescita torna ogni anno per metà verso quella di fondo (1,8–2,8%). Le spese proposte seguono il PIL, e aumenti e tagli si misurano rispetto a quelle. Il debito oltre la quota iniziale costa il 2%, di più sopra il 100% del PIL. Gli elettori si aspettano una crescita del 2% (dalla 3.28 cambia con gli anni): sopra, la popolarità risale fino a 62. Tagliare la difesa costa consenso; sotto il 60% di quella iniziale calano il LER e gli alleati, e le crisi arrivano prima. L'esercito segue la difesa di metà ogni anno, quindi si può ricostruire.

I salvataggi di prima restano validi: il capitale parte da 60.

Misura del 22 dicembre 2026 (`npm run strategie`), 9 anni, 6 partite per caso, partenze 1990 / 2008 / 2026:

| strategia | in carica alla fine | popolarità | PIL × |
|---|---|---|---|
| **prudente** (reagisce, diplomazia varia, ritocchi al bilancio) | **6 / 6 / 6 su 6** | 65 / 68 / 69 | 1,29 / 1,21 / 1,26 |
| passivo | 2 / 2 / 2 | 39 / 42 / 39 | 1,16 / 1,11 / 1,16 |
| 5 scambi culturali al mese | 2 / 1 / 1 | 37 / 40 / 36 | 1,13 / 1,14 / 1,13 |
| minaccia militare sempre | 4 / 3 / 5 | 47 / 50 / 47 | 1,19 / 1,14 / 1,17 |
| minaccia nucleare sempre | 0 / 0 / 0 | 10 / 31 / 5 | 0,90 / 0,92 / 0,85 |
| difesa a zero | 0 / 0 / 0 | 24 / 25 / 20 | 1,06 / 1,06 / 1,06 |
| spesa sociale +3% l'anno oltre il PIL | 0 / 0 / 0 | 27 / 29 / 13 | 1,06 / 1,00 / 1,00 |
| tasse giù ogni anno | 0 / 0 / 0 | 11 / 39 / 14 | 0,98 / 1,01 / 0,94 |
| golpe a raffica | 0 / 1 / 0 | 26 / 37 / 40 | 1,12 / 1,08 / 1,13 |

Il presidente prudente del banco sceglie i ritocchi migliori al bilancio con un calcolo che un giocatore non fa a mano: è un limite alto, non la partita tipica. Il resto del mondo non cambia in modo sensibile (`npm run taratura`, 4 partite di 8 anni con e senza le regole: guerre l'anno 0,94 contro 1,06 nel 1990 e 1,25 contro 1,38 nel 2026, nessuna atomica fra paesi IA).

### 3.18 ◇ Un mondo che ricorda (fase 2 della revisione, 22 dicembre 2026)

Nell'originale i rapporti dipendono solo da ideologia, squadra e influenza: quello che un paese ha fatto a un altro si perde subito. Tre gruppi di regole, ciascuno disattivabile (`rules.memory`, `rules.alliances`, `rules.links` in `packages/data/src/classic.ts`). Senza questi dati nel mondo l'effetto è nullo, quindi gli scenari originali danno gli stessi risultati.

**Memoria diplomatica** (`systems/memory.ts`). Ogni paese ha un'opinione di ogni altro, da −100 (rancore) a 100 (fiducia).
- Ogni azione la sposta, con valori diversi se riesce o fallisce: scambio culturale riuscito +4, embargo −15, golpe scoperto −35, invasione −80, atomica −100. Gli alleati del bersaglio ne sentono un quarto.
- Contano anche le scelte del giocatore: aggressione fermata +25, minaccia −15, amico aggredito e ignorato −15, patto onorato +40, patto tradito −45 (−20 per gli altri alleati).
- Ogni mese la fiducia si moltiplica per 0,98 e il rancore per 0,985: si dimezzano in circa tre e quattro anni. Con un cambio di regime resta il 30%.
- Ogni 18 punti spostano di un livello la relazione (1–7), fino a 3 livelli; fra le due opinioni pesa di più la peggiore (65%). L'IA usa la relazione per scegliere amici e bersagli.

**Alleanze con difesa collettiva** (`systems/alliances.ts`, membri in `packages/data/src/generation.ts`). Conta chi era membro al 1° gennaio dell'anno di partenza.

| alleanza | guida | anni |
|---|---|---|
| NATO | Stati Uniti | tutti, con gli allargamenti dal 1999 al 2024 |
| Patto di Varsavia | URSS | 1990–1991 |
| OTSC | Russia | dal 1995 |
| Trattati del Pacifico (Giappone, Corea del Sud, Australia, Filippine) | Stati Uniti | tutti |
| Trattato sino-coreano | Cina | tutti |

- Nei trattati del Pacifico e in quello sino-coreano l'obbligo è solo fra il garante e ciascun firmatario.
- L'alleanza scoraggia l'aggressore già quando sceglie il bersaglio. Se l'invasione parte, chi onora il patto manda truppe, e il paese invaso non si arrende finché i rinforzi non sono arrivati tutti.
- Il giocatore sceglie: onorare il patto (popolarità +3), solo un embargo (−2), nessun aiuto (−7, LER −10%, e ogni alleato può uscire con probabilità del 12%). Un membro esce anche quando la sua opinione della guida scende sotto −50.
- Un'atomica contro un membro può ricevere risposta dall'arsenale della guida (70%).

**Economia collegata** (`systems/links.ts`).
- **Embarghi e sanzioni** durano nel tempo e tolgono PIL a chi li subisce, in proporzione al peso di chi li impone (tetto 8% l'anno), e in piccola parte a chi li impone (tetto 0,6%). Chi li subisce si adatta: il danno cala ogni anno fino al 40% di quello iniziale. Alcuni sono in vigore dall'inizio, per esempio contro Cuba, Iraq (1991–2003), Iran, Corea del Nord e Russia (dal 2023).
- **Petrolio.** Ogni produttore ha una quota della produzione mondiale. Guerre ed embarghi ne tolgono una parte dal mercato e il prezzo sale, fino a tre volte. Chi importa perde PIL, chi esporta guadagna, e il mercato si adatta in qualche anno. Sopra 1,3 volte il prezzo normale è una crisi del petrolio.
- **Rifugiati.** Guerre e disordini gravi spingono la gente nei paesi vicini, fino al 10% della popolazione; tornano quando finisce la crisi. Un paese che ne ospita almeno 50.000 può ricevere aiuti d'emergenza.

I salvataggi di prima ricevono alleanze, quote di petrolio ed embarghi dell'anno in cui si trovano, e una memoria vuota.

**Misure del 22 dicembre 2026.** `npm run strategie`, 9 anni, 10 partite per caso, partenze 1990 / 2008 / 2026:

| strategia | in carica alla fine | popolarità |
|---|---|---|
| **prudente** | **10 / 9 / 9 su 10** | 57 / 61 / 61 |
| passivo | 0 / 2 / 1 | 37 / 44 / 36 |
| 5 scambi culturali al mese | 1 / 2 / 2 | 38 / 39 / 36 |
| minaccia militare sempre | 3 / 1 / 7 | 39 / 40 / 39 |
| minaccia nucleare sempre | 0 / 0 / 0 | 7 / 19 / 11 |
| difesa a zero | 0 / 0 / 0 | 16 / 16 / 23 |
| golpe a raffica | 1 / 1 / 2 | 34 / 35 / 38 |

`npm run taratura`, 8 partite di 10 anni, con e senza le tre regole: guerre l'anno 0,89 contro 0,85 (1990), 0,81 contro 1,11 (2008), 1,19 contro 1,07 (2026); nessuna atomica. Nel 2026 una difesa collettiva scatta circa una volta ogni quattro anni.

Invasione forzata di un alleato, 6 partite per caso, quante volte il paese si salva:

| invasione | patto onorato | patto tradito |
|---|---|---|
| Russia → Polonia, 2026 | 6 | 0 |
| Russia → Lettonia, 2008 | 5 | 2 |
| Russia → Estonia, 2026 | 0 (cade dopo 10–23 mesi) | 0 (dopo 2–8 mesi) |
| Corea del Nord → Corea del Sud, 2026 | 4 | 1 |
| URSS → Germania Ovest, 1990 | 6 | 6 |

Limiti: l'Estonia cade anche con il patto onorato, perché la guerra è ancora un confronto di potenze senza fronte né nuovi rinforzi (risolto nella fase 3, sezione 3.19). Le quote di petrolio e l'elenco degli embarghi sono stime semplificate.

### 3.19 ◇ Storia lunga e guerre più ricche (fase 3 della revisione, 22 dicembre 2026)

Tre gruppi di regole, ciascuno disattivabile: `rules.front`, `rules.occupation`, `rules.history` (valori in `packages/data/src/classic.ts`, eventi in `packages/data/src/storia.ts`). Con `enabled: false` tornano la resa e l'annessione dell'originale.

**Guerra con il fronte** (`systems/war.ts`). Ogni guerra ha un fronte da 0 (respinta) a 100 (tutto il paese), che parte da 5 e si muove ogni giorno secondo il rapporto fra le forze, al più di 8 punti.
- **Obiettivi:**

| obiettivo | fronte da raggiungere | esito |
|---|---|---|
| territorio di confine | 35 | cede una quota di economia, abitanti e petrolio pari a metà del fronte |
| cambio di regime | 75 | governo amico, il paese resta indipendente |
| conquista totale | 100 | occupazione |
| liberazione | 100 | il paese occupato torna indipendente |

- Il giocatore sceglie l'obiettivo quando ordina l'invasione. Le democrazie guidate dall'IA mirano al cambio di regime, mai alla conquista.
- **Rifornimenti.** Chi attacca perde potenza via via che avanza, di più se combatte oltremare.
- **Rinforzi.** Ogni giorno arrivano al fronte riserve e reclute, entro il 2% della popolazione. Chi non ha più truppe non recluta. Il giocatore può mandare il 15% dei soldati che ha in patria (10 di capitale).
- **Tregua.** Un fronte fermo da quattro mesi porta una tregua con probabilità del 10% al mese; chi attacca tiene ciò che ha preso, da 10 punti in su. Nelle sue guerre il giocatore può proporla (8 di capitale). Dura tre anni, in cui i due paesi non si attaccano.
- **Atomica.** Chi combatte per liberare un paese, o segue in coalizione chi guida l'invasione, non la usa.

**Occupazione** (`systems/occupation.ts`). Il mondo ricorda com'era il paese conquistato.
- La resistenza parte da 25 su 100. Sale ogni mese, di più se l'ideologia è diversa o se l'occupante combatte altrove; scende con un presidio di 8 soldati ogni mille abitanti e, dopo sei anni, col tempo.
- Costa all'occupante soldati, malcontento e leadership. Da 55 in su il paese può liberarsi da solo.
- Un paese occupato si può aiutare armando la resistenza (+12), trattando il ritiro o combattendo per liberarlo. Quando torna libero riprende abitanti, petrolio, governo e l'80% dell'economia.

**Storia con condizioni** (`systems/history.ts`). 34 eventi dal 1990 al 2023: unificazione tedesca, crisi del Golfo, fine dell'URSS e della Jugoslavia, Bosnia, Ruanda, crisi asiatica, Kosovo, 11 settembre, Iraq, atomica nordcoreana, crisi del 2008, primavere arabe, Libia, Crimea, pandemia, Ucraina e altri.
- Un evento avviene solo se valgono le sue condizioni (il paese esiste, è libero, è occupato, un altro evento ha avuto un certo esito). Se il Kuwait non è occupato, la crisi del Golfo non c'è.
- Quando tocca a noi il tempo si ferma: ogni scelta ha un costo in capitale politico e sposta le probabilità degli esiti, senza garantirli.
- Guidare la coalizione del Golfo, o ottenere il ritiro con le sanzioni, cancella le altre invasioni che la sceneggiatura del 1990 affida all'Iraq (Arabia Saudita, Giordania).
- **Paesi che nascono.** 27 stati (`nascite.json`, dal Factbook) entrano con le quote vere di economia, abitanti e soldati. L'erede tiene il posto dello stato sciolto e la carta cambia confini e nomi.

Dove il Factbook tace sul numero dei soldati, prima del 2020 circa, 32 paesi usano una tabella di stime per anno (`gen.troops`): senza, l'Iraq del 1990 veniva respinto dal Kuwait.

I salvataggi di prima si aprono: ricevono la storia da oggi in poi, e le guerre già in corso finiscono con le regole vecchie.

**Misure del 22 dicembre 2026.** `npm run strategie`, 9 anni, 10 partite per caso, partenze 1990 / 2008 / 2026:

| strategia | in carica alla fine | popolarità |
|---|---|---|
| **prudente** | **10 / 7 / 8 su 10** | 62 / 52 / 57 |
| passivo | 9 / 0 / 5 | 52 / 32 / 38 |
| storia, sempre la scelta decisa | 6 / 0 / 6 | 42 / 38 / 40 |
| storia, mai un intervento | 0 / 0 / 6 | 32 / 31 / 40 |
| 5 scambi culturali al mese | 8 / 0 / 3 | 51 / 31 / 36 |
| minaccia militare sempre | 9 / 0 / 9 | 57 / 34 / 45 |
| minaccia nucleare sempre | 0 / 0 / 0 | 12 / 22 / 16 |
| difesa a zero | 2 / 0 / 0 | 30 / 17 / 24 |
| golpe a raffica | 1 / 0 / 2 | 30 / 34 / 34 |

`npm run taratura`, 8 partite di 10 anni, con e senza le tre regole: guerre l'anno 1,34 contro 0,71 (1990), 0,69 contro 0,94 (2008), 1,54 contro 1,14 (2026); nessuna atomica. Durata mediana di una guerra 62, 50 e 42 giorni.

`npm run guerre`, invasioni forzate, 8 partite per caso:

| invasione | patto onorato | patto tradito |
|---|---|---|
| Iraq → Kuwait, 1990 | conquista 8 | (nessun patto) |
| Russia → Lettonia, 2008 | respinta 6, tregua 1, conquista 1 | conquista 8 |
| Russia → Estonia, 2026 | respinta 2, tregua 3, conquista 3 | conquista 8 |
| Russia → Polonia, 2026 | respinta 7, tregua 1 | respinta 6, tregua 1, conquista 1 |
| Russia → Ucraina, 2026 | tregua 5, territorio 3 (circa 10 mesi) | (nessun patto) |
| Stati Uniti → Iraq da soli, 2008 | regime 3, respinta 5 | (nessun patto) |

Limiti:
- Nel 1990 e nel 2026 anche chi non fa quasi nulla resta spesso in carica, più che nella fase 2 (per il 1990 corretto dopo: vedi 3.20).
- Partendo dal 2008 la crisi finanziaria rende la rielezione difficile per quasi tutti.
- Nel 2026 le guerre sono un po' più del voluto (0,5–1,5 l'anno), e Israele conquista spesso i vicini.
- Le probabilità degli esiti storici sono scelte nostre, non stime.

### 3.20 ◇ Memoria corta degli elettori (22 dicembre 2026)

Nel 1990 sembrava che stare fermi bastasse: 9 riconferme su 10. Le cause erano due, trovate scomponendo la popolarità per anno.
- Il presidente "passivo" del banco non era fermo: negli eventi storici faceva la scelta vera, quindi guidava la guerra del Golfo. Anche nel gioco la prima voce della finestra, già selezionata, era spesso quella più impegnativa.
- I punti di una vittoria restavano per sempre, e con un'economia stabile nulla li consumava.

**La regola** (`rules.rally`). I punti presi o persi con guerre, patti onorati ed eventi storici si contano a parte e sfumano del 5% al mese: si dimezzano in poco più di un anno. Vale nei due sensi, quindi si dimenticano anche le colpe. Economia, azioni e amici abbandonati non sfumano. Il capo di gabinetto (1) dice quanti punti sono passeggeri.

**La finestra degli eventi** si apre sulla scelta gratuita: un Invio distratto non impegna il paese.

**Misure.** `npm run strategie`, 9 anni, 20 partite per caso, partenze 1990 / 2008 / 2026:

| strategia | in carica alla fine | popolarità |
|---|---|---|
| **prudente** | **14 / 15 / 17 su 20** | 55 / 52 / 59 |
| fermo (non fa nulla, si tira indietro dalla storia) | 1 / 0 / 8 | 37 / 31 / 38 |
| segue la storia (solo le scelte vere) | 5 / 0 / 8 | 39 / 36 / 38 |
| storia, sempre la scelta decisa | 1 / 0 / 12 | 29 / 36 / 40 |
| storia, mai un intervento | 0 / 0 / 12 | 33 / 32 / 40 |
| 5 scambi culturali al mese | 3 / 0 / 6 | 39 / 32 / 38 |
| minaccia militare sempre | 10 / 0 / 19 | 39 / 36 / 45 |
| minaccia nucleare sempre | 0 / 0 / 0 | 8 / 24 / 11 |
| difesa a zero | 0 / 0 / 0 | 20 / 17 / 25 |
| golpe a raffica | 1 / 0 / 4 | 28 / 35 / 34 |

Senza la regola, sulle stesse partite (16 per caso), nel 1990 chi seguiva la storia restava in carica 14 volte e il prudente 13; con la regola al 4% al mese, 4 e 11.

Limiti: nel 2026 minacciare sempre con l'esercito riconferma quanto governare bene, anche se con meno popolarità e meno PIL (corretto dopo: vedi 3.21). Partendo dal 2008 quasi solo chi governa con cura viene rieletto.

### 3.21 ◇ Gli elettori guardano il risultato (22 dicembre 2026)

Nel 2026 minacciare sempre con l'esercito riconfermava 19 volte su 20, ma non era la minaccia il problema: anche protestare sempre, o chiedere sempre sanzioni, riconfermava 20 volte su 20 fermando solo il 5–25% delle aggressioni. Tacere quando un amico era attaccato costava 1,2 punti; dire qualcosa a vuoto, niente.

**La regola** (`rules.reaction.threats`). Se un'aggressione contro di noi o un amico avviene lo stesso, chi ha reagito perde una quota (`failed`) di quello che costa tacere: tutta con una protesta, l'80% con sanzioni o tagli commerciali, il 60% con la minaccia militare, oltre al mezzo punto del bluff. La minaccia nucleare costava già 5 punti e resta così. Fermare un'aggressione vale di più: fino a 2,5 punti invece di 1,5 (2 per un amico). La minaccia militare si logora prima: ogni minaccia dell'ultimo anno ne moltiplica la credibilità per 0,85, prima 0,92. La finestra mostra guadagno e perdita di ogni reazione prima della scelta.

**Misure.** `npm run strategie`, 9 anni, 30 partite per caso, partenze 1990 / 2008 / 2026:

| strategia | in carica alla fine | popolarità |
|---|---|---|
| **prudente** | **23 / 22 / 30 su 30** | 55 / 53 / 60 |
| fermo | 1 / 0 / 9 | 36 / 31 / 38 |
| segue la storia | 9 / 0 / 10 | 39 / 35 / 39 |
| storia, sempre la scelta decisa | 0 / 1 / 8 | 32 / 36 / 36 |
| storia, mai un intervento | 0 / 0 / 8 | 29 / 33 / 36 |
| protesta sempre | 13 / 0 / 17 | 41 / 37 / 41 |
| sanzioni sempre | 8 / 0 / 17 | 38 / 35 / 41 |
| minaccia militare sempre | 7 / 0 / 20 | 38 / 35 / 38 |
| minaccia nucleare sempre | 0 / 0 / 0 | 9 / 27 / 11 |
| 5 scambi culturali al mese | 5 / 0 / 9 | 39 / 32 / 38 |
| difesa a zero | 0 / 0 / 0 | 21 / 16 / 24 |
| tasse giù ogni anno | 0 / 0 / 0 | 16 / 26 / 14 |
| golpe a raffica | 1 / 0 / 7 | 29 / 33 / 35 |

Limiti: nel 2026 una reazione fissa riconferma ancora più della metà delle volte, ma con circa 20 punti di popolarità in meno del prudente, quindi al voto decide il dado. Partendo dal 2008 viene rieletto quasi solo chi governa con cura.

### 3.22 ◇ Schede dei paesi giocabili (22 dicembre 2026)

Prima tappa di [PIANO-PAESI.md](PIANO-PAESI.md): il motore smette di dare per scontato che si guidino gli Stati Uniti. Il gioco offre ancora solo quelli.

- **La scheda** (`rules.nations`, dati in `packages/data/src/giocabili.ts`): anni disponibili, elezioni o congresso, calendario, pesi del giudizio, obiettivi possibili dell'agenda. Ci sono Stati Uniti, Italia, Regno Unito, Cina e Russia; dalla tappa 4 si possono scegliere tutti e cinque (`ready`). Un paese senza scheda vota come gli Stati Uniti.
- **Il calendario.** Si parte dall'ultimo voto vero prima dell'inizio e si conta la cadenza: 5 anni per Italia, Regno Unito e Cina; per la Russia 5 dal 1991, 4 dal 1996, 6 dal 2012. Gli Stati Uniti tengono il martedì di novembre degli anni multipli di 4.
- **Il giudizio.** Le soglie restano 40 e 50. Il punteggio è la popolarità, o una media pesata con il LER: metà e metà per la Cina, 70 e 30 per la Russia. Erano pesi provvisori: quelli finali sono in 3.25 e 3.26.
- **Gli eventi storici** hanno un paese che decide (`decides`, senza: gli Stati Uniti). Popolarità, capitale politico e debito degli esiti vanno solo a lui; guerre, embarghi, opinioni ed economia restano per tutti.
- **I salvataggi** ricordano il paese e l'ultimo voto vero. Quelli di prima valgono come americani.

**Controllo.** 96 partite americane (6 anni di partenza, 16 semi, 6 anni l'una) sono identiche a prima della modifica; sei sono rimaste nei test (`impronta.test.ts`). Se una regola cambia di proposito, quei valori si aggiornano.

**Misure di partenza**, 9 anni, 20 partite per caso, con i calendari veri. Partite finite in carica, "fermo" → "prudente":

| paese | 1990 (Russia 1992) | 2008 | 2026 |
|---|---|---|---|
| Italia | 0 → 15 | 0 → 0 | 0 → 4 |
| Regno Unito | 12 → 19 | 0 → 11 | 0 → 3 |
| Cina | 19 → 20 | 12 → 13 | 20 → 18 |
| Russia | 0 → 6 | 20 → 20 | 18 → 20 |

L'equilibrio era quindi ancora da fare (è arrivato con le tappe seguenti e con la 3.27): Italia troppo dura nel 2008, Cina e Russia quasi sempre al sicuro anche senza fare nulla.

### 3.23 ◇ L'Italia giocabile (22 dicembre 2026)

Seconda tappa di [PIANO-PAESI.md](PIANO-PAESI.md). Le regole valgono solo per chi ha la voce corrispondente nella scheda (`giocabili.ts`); le partite americane restano identiche.

- **Alleata, non capofila** (`rules.alliances.member`, `coalition`). Se un membro è invaso si risponde come prima, ma chi non guida impegna la quota di un membro e guadagna o perde il 60% dei punti. Se chi guida l'alleanza attacca qualcuno, chiede di seguirlo: truppe (-2,5 punti, si combatte al suo fianco), solo basi (-1 e un embargo di un anno), fuori (+1, ma l'alleato si fida meno). Chi ha deluso gli alleati ne trova meno il giorno in cui è invaso.
- **La fiducia** (`confidence`). A fine mese, sotto il 38% di popolarità, c'è il 20% di probabilità di una crisi di governo. Chiedere la fiducia costa 25 di capitale politico; altrimenti si vota dopo 60 giorni e la legislatura di cinque anni riparte da lì. Dopo una crisi non se ne apre un'altra per un anno, e non se ne aprono negli ultimi quattro mesi prima del voto.
- **Gli elettori.** Sono abituati a una crescita dell'1,6% (`expects`; agli americani serve il 2%; dalla 3.27 l'attesa cambia negli anni). Le crisi degli altri pesano sul governo il 75% (`burden`).
- **Niente atomica.** Senza testate la minaccia nucleare non è fra le reazioni.
- **Il programma di governo** non chiede di allargare la propria squadra di alleati, e vuole una crescita dell'1,8% (`growthGoal`; gli americani il 2,5%).
- **Dieci eventi** (`storia-italia.ts`, `decides: "IT"`): Golfo 1990, lira 1992, Albania 1997, Kosovo 1999, Iraq 2003, Libia 2011, spread 2011, naufragi 2013, pandemia 2020, Ucraina 2022. Quelli che seguono una scelta americana avvengono solo se Washington l'ha fatta. Gli effetti e i pesi degli esiti sono nostri.
- **I testi** (`packages/app/src/varianti.ts`, `testi/varianti/IT.*.json`): al catalogo di base si sovrappongono solo le frasi diverse. I test controllano che le due lingue coincidano, che le frasi stiano nelle finestre e che non resti nulla della Casa Bianca.

**Misure**, 9 anni, 20 partite per caso. Partite finite in carica:

| strategia | 1990 | 1999 | 2008 | 2026 |
|---|---|---|---|---|
| fermo | 1 | 8 | 0 | 0 |
| prudente | 19 | 20 | 10 | 20 |

Prima della taratura il prudente ne finiva 0 su 20 nel 2008 e 4 nel 2026. Il 2008 resta l'anno più duro: la crisi arriva quando l'Italia cresce già poco, e tagliare lo stato sociale costa più voti che altrove. La strategia "prudente" del banco ora, sotto il 48% di popolarità, mette il consenso prima dei conti; negli Stati Uniti il risultato cambia poco.

**Controllo.** 96 partite americane, le stesse della 3.22, sono identiche.

### 3.24 ◇ Il Regno Unito giocabile (22 dicembre 2026)

Terza tappa di [PIANO-PAESI.md](PIANO-PAESI.md). Il Regno Unito usa le regole dell'Italia (membro della NATO, crisi di governo, elettori propri) con altri numeri, e ne ha due nuove. Le partite americane restano identiche.

- **Elezioni quando conviene** (`snap`). Il governo può indire il voto da due anni dopo l'ultimo e fino a quattro mesi prima della scadenza. Costa 20 di capitale politico e si vota dopo 40 giorni. La campagna sposta la popolarità a caso fra -8 e +4 punti: un vantaggio piccolo non basta. Chi vince comincia una legislatura intera. Il programma di governo di una legislatura accorciata vale in proporzione ai giorni fatti, così votare spesso non fa punti.
- **Il partito sfida il suo capo** (`confidence`). A fine mese, sotto il 35% di popolarità, c'è il 25% di probabilità. Affrontare il voto del partito costa 30 di capitale politico; altrimenti si va alle urne dopo 40 giorni. Dopo una sfida non ce n'è un'altra per un anno.
- **In guerra solo per scelta.** Il copione storico e gli eventi americani portano il Regno Unito in guerra nel Golfo, in Afghanistan e in Iraq. Se a guidarlo è il giocatore, decide lui: con un evento suo quando c'è (Golfo, Iraq), altrimenti con la domanda della coalizione. Se il giocatore guida un altro paese non cambia nulla.
- **Gli elettori.** L'attesa di crescita ora può cambiare negli anni (`expects` come elenco): 2,65% dal 1990, 1,3% dal 2010 (ritoccate nella 3.27). Le crisi degli altri pesano il 90%. Il programma di governo chiede una crescita del 2%.
- **L'atomica c'è**, con le testate vere: la minaccia nucleare è fra le reazioni.
- **Dodici eventi** (`storia-regno-unito.ts`): tassa per testa 1990, Golfo 1990, sterlina 1992, Irlanda del Nord 1998, Sierra Leone 2000, Iraq 2003, banche 2008, Scozia 2014, Brexit 2016, pandemia 2020, Ucraina 2022, bilancio del 2022. Effetti e pesi degli esiti sono nostri.

**Misure**, 9 anni, 20 partite per caso. Partite finite in carica:

| strategia | 1990 | 1999 | 2008 | 2026 |
|---|---|---|---|---|
| fermo | 1 | 6 | 0 | 0 |
| prudente | 18 | 19 | 16 | 17 |
| prudente, e vota al momento buono | 17 | 19 | 18 | 17 |
| minaccia atomica sempre | 0 | 0 | 0 | 0 |

Indire il voto quando la popolarità è alta non rende più del buon governo: è una scelta, non una scorciatoia. Con un'attesa sola per tutti gli anni (1,8%) chi stava fermo arrivava in fondo 20 volte su 20 nel 1999, e il prudente solo 7 su 20 nel 2026.

**Corretto anche per l'Italia.** Se a fine mese arrivava la posta diplomatica, la crisi di governo non veniva nemmeno valutata. Ora si valuta prima, e la posta aspetta il mese dopo. Succedeva in non più di un mese su sei; le misure della 3.23, rifatte, sono uguali.

### 3.25 ◇ La Cina giocabile (22 dicembre 2026)

Prima metà della quarta tappa di [PIANO-PAESI.md](PIANO-PAESI.md). È il primo paese guidato senza elezioni e senza Washington come amica. Le regole nuove stanno in tre campi della scheda, che la Russia potrà riusare. Le partite americane restano identiche.

- **Il congresso del Partito** (`judge.growth`). Ogni cinque anni il giudizio pesa popolarità (40%), LER (30%) e crescita (30%). La crescita attesa vale 50 punti, ogni punto percentuale in più o in meno ne sposta 25. Sotto 40 punti si perde, da 50 si vince. Il Partito si aspetta il 3% dal 1990, il 2% dal 2004 e il 2,8% dal 2016 (ritoccate nella 3.27): sono le attese tarate sulla crescita del modello, non quelle vere. Contano i risultati del governo: il danno di embarghi e petrolio si toglie dal conto.
- **Il Partito mormora** (`confidence.judged`). Fra un congresso e l'altro i dirigenti guardano il giudizio intero, non la sola popolarità. Sotto 40 punti, a fine mese, c'è il 20% di probabilità: si convince il Comitato centrale con 30 di capitale politico, o si accetta un congresso straordinario dopo 90 giorni.
- **La piazza** (`protests`). Chi non può votare protesta. Con il malcontento da 45 in su o la popolarità sotto 45, ogni mese c'è il 12% di probabilità, al massimo una volta l'anno. Tre risposte:
  - trattare: 20 di capitale politico, popolarità +3, LER -3%, un po' di debito;
  - aspettare: popolarità -2, LER -6%;
  - la forza: popolarità -6, LER +2%, da 20 a 600 morti, e le democrazie si fidano meno (-12).
- **Washington avversaria** (`rival`). La fiducia degli Stati Uniti parte dalla loro memoria e cala quando il nostro peso si avvicina al loro. A -35 limitano il commercio, a -60 lo fanno anche Giappone, Regno Unito, Germania, Francia e Australia. Si sale un gradino alla volta, e si scende quando la fiducia risale di 12 punti. Mentre stringono non offrono amicizia, e fra due loro proposte passano almeno 120 giorni. Non bombardano una potenza nucleare: al posto dell'attacco chirurgico fanno manovre.
- **Quattordici eventi** (`storia-cina.ts`), dall'anno dopo Tienanmen alla crisi delle case: il viaggio al sud, lo Stretto nel 1996, Hong Kong nel 1997, Belgrado, l'ingresso nell'OMC, la SARS, lo stimolo del 2008, gli scogli contesi, i dazi, Hong Kong nel 2019, il virus, l'Ucraina. I testi dicono i morti e gli arresti. Tacere o reprimere costa consenso, presa sul paese o fiducia. Effetti e pesi degli esiti sono nostri.

**Misure**, 9 anni, 20 partite per caso. Partite finite in carica:

| strategia | 1990 | 1999 | 2008 | 2026 |
|---|---|---|---|---|
| fermo | 0 | 0 | 0 | 0 |
| segue la storia | 20 | 0 | 6 | 3 |
| prudente | 19 | 19 | 12 | 19 |
| prudente, ma in piazza sempre la forza | 20 | 18 | 4 | 19 |
| minaccia atomica sempre | 0 | 0 | 0 | 0 |

Prima di questa tappa chi stava fermo arrivava in fondo 19 volte su 20 nel 1990 e 20 su 20 nel 2026. La forza in piazza non conviene mai: nel 2008 fa perdere due partite su tre fra quelle vinte dal prudente, negli altri anni non cambia il risultato, perché chi governa bene ha poche proteste.

**Washington**, 8 semi per caso: con una politica mite nel 1990 e nel 1999 non stringe mai, con una dura arriva al primo gradino in circa metà delle partite del 1990, dopo anni, e quasi sempre nel 1999. Nel 2008 il primo gradino arriva verso il sesto anno anche a chi è mite; nel 2026, con la Cina già grande, entro un anno.

### 3.26 ◇ La Russia giocabile (22 dicembre 2026)

Seconda metà della quarta tappa di [PIANO-PAESI.md](PIANO-PAESI.md). Si parte dal 1992. Le guerre che per gli altri paesi sono notizie qui sono scelte del giocatore: nessuna parte da sola, la scelta già pronta è sempre la meno violenta, e aggredire non conviene. Le partite americane restano identiche.

- **Il voto** (`judge`). Pesa la popolarità (60%) e la LER, cioè la presa sul paese (40%). Si vota nel 1996, ogni quattro anni, e ogni sei dal 2012. Gli elettori si aspettano una crescita dello 0,2% nel 1992, del 3,5% nel 2000, del 3,3% nel 2008 e del 3,9% nel 2024 (tarate sulla crescita del modello, ritoccate nella 3.27).
- **I vicini guardano a ovest** (`orbit`). Dieci paesi dell'ex Unione Sovietica sentono il richiamo dell'Occidente, da 30 punti per l'Ucraina a 4 per il Tagikistan, che si toglie dalla loro fiducia in noi. Chi scende sotto -15 può chiedere di andare per la sua strada: 12% di probabilità al mese, al massimo una volta ogni 500 giorni. Tre risposte:
  - gas e crediti a buon prezzo: 15 di capitale politico, un po' di debito, fiducia +25; resta, ma per qualche anno;
  - lasciarlo andare in amicizia: popolarità -4, LER -2%, fiducia +15 e l'Occidente +6;
  - minacce: riescono 45 volte su 100. Popolarità -1, o -6 e LER -4% se falliscono; fiducia -35, gli altri vicini -8, l'Occidente -12.
- **La guerra raffredda tutti** (`orbit.war`, `rival.war`). Finché invadiamo qualcuno i vicini si fidano 25 punti di meno e Washington 40, e non allenta i limiti al commercio. Una vittoria militare porta un quinto della popolarità che darebbe altrove (`glory`).
- **I rancori già maturati** (`grudges`). Chi parte dal 2009, dal 2015 o dal 2023 trova la fiducia che le guerre in Georgia e in Ucraina hanno lasciato.
- **Piazza e Washington** sono le regole della Cina (3.25) con altri numeri: la forza costa 8 punti di popolarità e da 5 a 120 morti; con Washington si muovono Regno Unito, Francia, Germania, Polonia, Giappone e Canada. Lo stadio dei limiti si ricava dagli embarghi già in vigore: nel 2026 si parte dal secondo.
- **Sedici eventi** (`storia-russia.ts`): i prezzi liberi, il parlamento del 1993, le due guerre in Cecenia, il rublo del 1998, il Kursk, la NATO sul Baltico, il gas ucraino, la Georgia, il petrolio del 2008, i brogli del 2011, la Crimea, la Siria, l'Ucraina, la mobilitazione, il fronte nel 2026. Sostituiscono gli eventi generali su Crimea e Ucraina (`except`), e le reazioni scritte per il 2008 non partono se la guerra non c'è (`because`). I testi dicono i morti. Una guerra si può fermare con una tregua o con un ritiro (`truce`, `withdraw`). Effetti e pesi degli esiti sono nostri.

**Misure**, 9 anni, 20 partite per caso. Partite finite in carica:

| strategia | 1992 | 2000 | 2008 | 2026 |
|---|---|---|---|---|
| fermo | 0 | 1 | 7 | 4 |
| segue la storia | 0 | 6 | 4 | 3 |
| prudente | 13 | 17 | 10 | 16 |
| prudente e pacifico | 12 | 17 | 12 | 16 |
| pugno di ferro | 5 | 15 | 10 | 11 |
| minaccia atomica sempre | 0 | 0 | 0 | 0 |

Il «pugno di ferro» è il prudente che manda la polizia in piazza e minaccia i vicini; il «pacifico» evita guerre, annessioni e stragi. La violenza non dà mai un vantaggio, e ripetere le scelte vere è il modo più sicuro per perdere il posto. Il caso più stretto è il 2008: chi sta fermo resta in 7 partite su 20, appena sopra il terzo cercato. Con 60 partite per caso il prudente del 2008 ne finisce 42. Il 1992 è duro: il prudente ci arriva 13 volte su 20, a un soffio dai due terzi.

**Difetto trovato e corretto.** In una guerra di anni la LER di un lato poteva scendere sotto zero; il fronte diventava «non un numero» e l'invasore risultava conquistato. Ora la LER di chi combatte non scende sotto l'1%. Poteva capitare in ogni partita con guerre lunghe, non solo in Russia.

### 3.27 ◇ Equilibrio finale dei paesi giocabili (22 dicembre 2026)

Quinta tappa di [PIANO-PAESI.md](PIANO-PAESI.md). I cinque paesi sono stati rimisurati, anche negli anni di partenza intermedi che le tappe precedenti non avevano guardato. Le partite americane restano identiche (`impronta.test.ts`).

- **Difetto trovato: le spese non seguivano una recessione.** Quando un evento abbassa il PIL di colpo (la pandemia, il 2008), le spese dello stato restavano quelle di prima. Dove lo stato pesa molto il disavanzo si allargava ogni anno e la crescita non tornava più: chi partiva dal 2020 con l'Italia o il Regno Unito perdeva sempre, anche governando bene. Ora le spese in vigore e quelle proposte si muovono insieme al PIL (`Nation.absorb`): del tutto in Italia, Regno Unito e Cina, a metà in Russia. Negli Stati Uniti la regola non c'è.
- **Attese che seguono i tempi.** Con i conti più sani stare fermi rendeva troppo. Le attese di crescita (`expects`) ora cambiano più spesso, tarate sulla crescita del modello:

| paese | crescita attesa, per anno da cui vale |
|---|---|
| Italia | 2,35% dal 1990, 1,8% dal 1994, 1,7% dal 2001, 1,4% dal 2008, 0,9% dal 2012, 1,5% dal 2016 |
| Regno Unito | 2,65% dal 1990, 2,9% dal 1997, 2,35% dal 2003, 1,2% dal 2010 |
| Cina | 3,2% dal 1990, 2% dal 1995, 2,3% dal 2000, 2,1% dal 2008, 1,6% dal 2016, 2,8% dal 2024 |
| Russia | 0,2% dal 1992, 3,5% dal 2000, 3,95% dal 2008, 3,1% dal 2014, 1,8% dal 2021, 3,75% dal 2024 |

**Obiettivo:** chi sta fermo finisce in carica in meno di un terzo delle partite, chi governa con cura in almeno due terzi; nel 2008 basta metà.

**Misure sugli anni obiettivo**, 9 anni, 60 partite per caso. Partite finite in carica, "fermo" → "prudente":

| paese | 1990 (Russia 1992) | 2008 | 2026 |
|---|---|---|---|
| Italia | 17% → 93% | 0% → 95% | 0% → 100% |
| Regno Unito | 3% → 87% | 0% → 100% | 0% → 90% |
| Cina | 23% → 95% | 18% → 58% | 2% → 87% |
| Russia | 0% → 85% | 20% → 65% | 32% → 82% |

**Anni intermedi**, 20 partite per caso:

| paese | partenze |
|---|---|
| Italia | 1994: 0% → 80% · 1999: 25% → 100% · 2003: 0% → 75% · 2013: 0% → 80% · 2020: 0% → 75% |
| Regno Unito | 1999: 25% → 100% · 2003: 0% → 70% · 2013: 0% → 55% · 2020: 0% → 70% |
| Cina | 1995: 0% → 65% · 1999: 0% → 95% · 2003: 10% → 100% · 2013: 5% → 75% · 2020: 0% → 85% |
| Russia | 1996: 0% → 90% · 2000: 5% → 85% · 2004: 0% → 75% · 2013: 25% → 70% |

Due partenze intermedie restano sotto i due terzi: il Regno Unito del 2013 e, di un soffio, la Cina del 1995. La Russia del 2020 dipende dalla guerra: il «prudente», che non la evita, finisce in carica una volta su cinque (20 partite); il «prudente e pacifico» 49 su 60, chi sta fermo 2 su 60.

**La violenza non rende.** 20 partite per caso: in Russia il «pugno di ferro» finisce in carica nel 65, 45 e 65% delle partite (1992, 2008, 2026), il «prudente e pacifico» nel 90, 55 e 95%. In Cina la forza in piazza porta il 2008 al 35%; nel 1990 e nel 2026, con poche proteste, non cambia il risultato. Chi minaccia sempre con l'atomica non arriva mai in fondo.

**Gli Stati Uniti** avevano lo stesso difetto negli anni Novanta e Duemila: corretto nella 3.28.

### 3.28 ◇ Gli elettori americani cambiano con i tempi (22 dicembre 2026)

Chiude il punto aperto della 3.27. Negli anni Novanta e Duemila l'economia americana del modello parte con una crescita dal 2,4 al 3,9%, ma agli elettori bastava il 2% in ogni epoca: la popolarità restava alta da sola, e chi non faceva nulla veniva rieletto. Nel 2020 succedeva il contrario: dopo la pandemia il 2% era troppo.

Ora anche la scheda degli Stati Uniti ha attese per epoca (`expects`): 2% dal 1990, 2,65% dal 1994, 2,5% dal 1997, 1,4% dal 2001, 2,65% dal 2004, 2% dal 2008, 2,2% dal 2012, 1,2% dal 2020, 2% dal 2026. Sono tarate sulla crescita del modello, non prese da sondaggi veri.

**Misure**, 9 anni, stesse partite prima e dopo, con semi mai usati per scegliere i valori: 120 partite per caso, 60 per il 2008, il 2013 e il 2020. Partite finite in carica, prima → dopo:

| partenza | fermo | prudente |
|---|---|---|
| 1990 | 8% → 2% | 58% → 51% |
| 1994 | 92% → 42% | 100% → 98% |
| 1997 | 12% → 8% | 67% → 65% |
| 1999 | 98% → 98% | 87% → 88% |
| 2003 | 54% → 25% | 99% → 97% |
| 2008 | 0% → 0% | 48% → 47% |
| 2013 | 25% → 17% | 93% → 90% |
| 2020 | 0% → 0% | 45% → 77% |
| 2026 | 27% → 27% | 98% → 98% |

Una percentuale può ancora sbagliare di qualche punto, fino a una decina con 60 partite.

- **Il 1994 migliora molto ma resta sopra il terzo cercato, e il 1990 diventa un po' più duro.** Le due cose si tirano: tenere il 2% fino al 1995 e chiedere di più dal 1997 lascia il 1990 com'era, ma porta il prudente del 1997 al 45%.
- **Il 1999 resta facile.** Chi eredita il boom viene rieletto comunque: nessuna attesa per epoca lo corregge senza rovinare il 1997, che attraversa gli stessi anni crescendo meno. Un giudizio sulla crescita ereditata migliorava il 1999, ma nel 1990 lasciava in carica il prudente solo nel 30–55% delle partite.
- **Salvataggi.** Le partite americane già iniziate restano valide e seguono le nuove attese da quando si riprendono.
- **Controllo.** È la prima modifica voluta alle partite americane dalla 3.22: in `impronta.test.ts` cambiano tre valori su sei, due del 2008 e uno del 1990; quelli del 2026 sono identici.

## 4. Difetti e stranezze dell'originale

Da correggere, o da tenere solo come scelta voluta:

| difetto | effetto |
|---|---|
| bonus di popolarità per crescita > 3% confrontato con `3` invece di `0,03` | non scatta mai |
| aiuto assegnato `x − richiesta` invece della richiesta quando la quota supera il bisogno | aiuti sballati per i paesi con bisogni piccoli |
| saldo del bilancio USA mai positivo | gli avanzi spariscono |
| commercio ricalcolato ogni anno dalle squadre | le misure commerciali del giocatore durano un anno |
| il campo `LastEconDif` viene scritto prima del ricalcolo | contiene il valore del paese precedente |
| scenari con pace e coalizioni regionali ritoccati a mano | i dati salvati non rispettano le formule |
| eccezioni per singoli paesi nel codice (Francia, Arabia Saudita, USA–Israele, URSS al 33%, rivalità) | il modello non è generale |
| tabella degli eventi sociali con la riga di repressione 4 irregolare | probabilmente un errore di inserimento |
| alcune scale capovolte rispetto al manuale (etica, relazione) | confusione nell'interfaccia |

## 5. I dati 1990–2026

Il database [`data/worldbook.sqlite`](../data/worldbook.sqlite) contiene 37 edizioni del CIA World Factbook, con 33 indicatori e le successioni fra stati (URSS, Jugoslavia, Cecoslovacchia, le due Germanie, i due Yemen…).

| campo del modello | fonte |
|---|---|
| popolazione, crescita della popolazione | `population`, `pop_growth_pct` |
| PIL, crescita, PIL pro capite | `gdp_usd`, `gdp_growth_pct`, `gdp_per_capita_usd` |
| bilancio (entrate/uscite), debito | `budget_revenues_usd`, `budget_expenditures_usd`, `public_debt_pct_gdp`, `external_debt_usd` |
| commercio | `exports_usd`, `imports_usd` |
| spesa militare, truppe | `military_exp_usd`, `military_exp_pct`, `military_personnel`, `military_manpower_fit` |
| petrolio (riserve → quota mondiale) | `oil_production_bbl_day` (approssimazione) |
| qualità della vita (componenti) | `life_exp`, `infant_mortality`, `literacy_pct`, `unemployment_pct`, `inflation_pct` |
| modernità (nuova dimensione) | `internet_users`, `electricity_production_kwh` |

Mancano nel Factbook, e vanno **derivati o generati**:
- ideologia, etica, ambizione, repressione: da una classificazione dei regimi, oppure procedurali con una deriva;
- testate e livello nucleare: tabella storica esterna;
- squadre, coalizioni, relazioni, orientamento: si calcolano già dal modello;
- regioni e confini: da costruire una volta, in modo simile a `REGIONS.DAT` e `CONTIG.FIL`.

## 6. Indicazioni per il nuovo gioco

**Da tenere**
- La catena **economia → forza → influenza → pace mondiale → pesi dell'influenza**. È il cuore elegante del modello: in un mondo in pace conta l'economia, in guerra la forza.
- Le **coalizioni minime vincenti**, mondiali e regionali, e i **World Team**: danno al mondo una struttura che si riorganizza da sola.
- **Ansie → bisogni → aiuti → crescita e stabilità**: rende sensato l'aiuto estero.
- **LER come risorsa di governo**: limita le azioni, cala con i disordini, si recupera lentamente.
- **Malcontento → eventi sociali a stadi → cambio di regime**: produce storia in modo procedurale.
- La coda degli eventi con timestamp e le "sceneggiature" degli scenari.

**Da cambiare**
- **Generalità.** Togliere le eccezioni per singoli paesi (rivalità, Francia, Israele, URSS al 33%). Sostituirle con dati, per esempio una matrice di rivalità storica caricata dallo scenario, e con regole valide per tutti.
- **Donatori dinamici.** I 15 donatori diventano i primi N paesi per PIL o influenza, ricalcolati ogni anno.
- **Qualunque paese giocabile.** Il bilancio "alla USA" diventa un modello di bilancio pubblico generale, con dati Factbook (entrate, spese, debito), e il giocatore può guidare qualunque paese.
- **Scale coerenti.** Una sola convenzione per etica (alta = onesta), relazione (alta = amicizia) e percentuali.
- **Correggere i difetti** della sezione 4, conservando come opzione "classica" solo quelli che danno carattere al gioco.
- **Casualità con seme.** Il seme di partita va salvato, così ogni simulazione è ripetibile e verificabile.
- **Partenza da qualunque anno 1990–2026.** Stato iniziale dal Factbook di quell'anno. Le grandezze del modello senza dato (etica, ambizione, LER, ansie) vanno inizializzate facendo girare il modello per qualche anno "a vuoto" fino all'equilibrio.
- **Deriva procedurale.** Dopo l'avvio il mondo diverge dalla storia reale secondo le regole, senza copioni fissi; le sceneggiature storiche diventano opzionali.
- **Interfaccia e testi originali, in italiano**: nomi dei campi, consiglieri, eventi e messaggi riscritti da capo.

**Stato del nuovo gioco (15/11/2026)**
Il ciclo di gioco gira in `packages/core` (classe `Simulation`): i sistemi delle sezioni 3.1–3.11 sono portati e testati, quelli ✓ contro gli scenari originali. Le azioni (3.12) sono portate in `systems/actions.ts`: le soglie coincidono con `tools/sp_odds.py` su quattro coppie dello scenario 1990 (test di accettazione), e gli effetti sulla pace sono quelli estratti dagli esecutori. Alcuni effetti secondari non documentati sono scelte nostre, marcate nel codice:
- riforma sociale: malcontento ×0,9;
- condanna: LER del bersaglio −0,02;
- investimenti: crescita +0,2 punti;
- armi ai ribelli: malcontento +10;
- sabotaggio: PIL ×0,99;
- assassinio: LER del nuovo capo 0,5;
- pressioni sulla spesa militare e nucleare: spesa ×0,9 o ×1,1;
- attacco chirurgico: qualità militare ×0,9.

Il colpo di stato riuscito usa il cambio di regime degli eventi sociali. Negoziato, invasione e attacco nucleare aspettano il modulo guerra; lo spionaggio costa per ora 50 M$ fissi, senza bilancio del giocatore. L'azione del giocatore si esegue subito, non in differita come nell'originale.

Il turno dei paesi IA è in `systems/ai.ts`. Viene da `FUN_b442_0000` (overlay 36), che legge `BIGTABLE.TXT`: 28 righe, una per codice d'azione, e 6 colonne di ostilità; in ogni colonna i pesi di ciascun gruppo sommano a 100.

- **Chi agisce.** Tre fasi:
  1. un donatore, scelto se `rand(1,100) ≤ 2·ambizione + 10`;
  2. se `rand(1,6) ≥ pace mondiale`, un paese influente di una regione agitata: le regioni in ordine di pace regionale arrotondata, dalla meno pacifica, e si prende la prima con `rand(1,6) > pace + 2` e `rand(1,25) ≤ 10`, altrimenti una a caso fra le quattro meno pacifiche;
  3. con la stessa condizione, un leader di squadra.
- **Bersaglio.** Le grandi potenze cercano in una regione agitata, le medie nella regione di casa, le minori fra i vicini; si preferiscono i paesi di valore strategico alto.
- **Azione.** Con l'etica si sceglie uno di 5 gruppi di righe di BIGTABLE, dal più ostile al più mite; con pace mondiale e relazione la colonna, dalla più ostile (1) alla più mite (6); con i pesi la riga dentro il gruppo. Un ramo "fuori tabella" (`rand(1,7) < etica`) pesca fra righe di diplomazia: lo prendono i paesi etici.
- **Dalla riga al codice.** Le 28 righe di BIGTABLE non sono codici d'azione: una tabella locale (b442:022b, letta a b442:1f0d) li traduce, per esempio la riga 0 è l'attacco nucleare, la 7 l'assassinio, le ultime riforme e diritti umani. Le righe 5 e 23 spostano di un passo il livello commerciale verso l'embargo o verso la nazione più favorita, solo per i donatori (`rowToCode`, `tradeDownRow`, `tradeUpRow`).
- **Correzioni dopo la scelta.** L'attacco nucleare senza livello nucleare 4 diventa un assassinio; attacchi, invasioni e truppe contro un paese più forte diventano armi ai ribelli.
- **Esecuzione.** Dopo `rand(0,23)` ore più `rand(0,2)` giorni. Sabotaggio, colpo di stato e assassinio sono invece una campagna (b442:21f6): spionaggio (49%, solo i donatori), armi ai ribelli entro 4 giorni (40%), una condanna fra 3 e 6 giorni (80%), un avviso CIA fra 7 e 14 giorni (40%) e l'operazione fra 15 e 25 giorni (◇ colpo di stato e assassinio seguono lo stesso schema con piccole differenze non trascritte).
- **Frequenza.** Una volta a settimana, il martedì (1000:2bb4): `turnEveryDays` = 7.

**Le scale non sono al contrario.** Fino a novembre 2026 il modello trattava le righe di BIGTABLE come codici d'azione. Ne usciva un'IA che sembrava leggere al contrario relazione, etica e pace mondiale, e che sceglieva per metà operazioni coperte; l'opzione `originalScales` capovolgeva le tre scale per rimediare. Con la tabella di traduzione le scale dell'originale sono coerenti con il resto del gioco, e l'opzione è stata tolta. La tabella dei gruppi per etica ha 6 righe ma l'originale usa la riga `int(etica + 0,5)`: la riga 0 non serve mai, e con etica 6 si legge oltre la tabella, nei pesi della prima riga di BIGTABLE. Ne esce 3% di gruppo ostile e altrimenti il gruppo più mite, che è la settima riga di `groupByEthic`.

**Ritorsioni** (`systems/retaliation.ts`, da `FUN_976b_044d` e `FUN_976b_0ef2`). Chi subisce un'azione risponde a chi l'ha fatta, sempre se è riuscita e una volta su tre se è fallita; con lui il leader della sua squadra, con l'etica e l'ambizione del paese colpito. Non succede quando il bersaglio è il giocatore, che decide da sé, né dopo un'atomica, che ha le sue ritorsioni. La risposta viene da APPACT.FIL: per il codice subito tre righe di cinque risposte, e la riga è `trunc(gravità + ambizione/4 − etica)` fra 0 e 2. Poi i filtri:
- l'atomica solo con livello nucleare ≥ 4;
- attacco, invasione e truppe da un paese di quota militare < 2,3 solo contro un confinante;
- se `rand(1,2) < ambizione` la risposta si riduce a una condanna, per le azioni ostili, o a niente;
- la condanna resta solo se `rand(0,8) ≥ etica`, lo spionaggio solo se `rand(0,8) ≤ ambizione`;
- commercio e spionaggio solo da un donatore.

Dopo un sabotaggio o un colpo di stato riuscito si aggiunge una condanna, dopo un'invasione un embargo. ◇ Manca il tiro di deterrenza dei paesi poco ambiziosi protetti dalle truppe del leader della loro squadra (044d:06dd–0dbb). ◇ Il ritardo della risposta è quello del turno IA.

**Operazioni coperte** (c638 per sabotaggio, colpo di stato e assassinio, dc78 per le armi ai ribelli). La soglia è la stessa per l'IA e per il giocatore e dipende dalle spie che chi agisce paga nel bersaglio: chi non è un donatore non ne ha, e riesce di rado. È fedele all'originale.
- Prima del tiro: etica di chi agisce ×(1 − D/100), pace dei due paesi ×0,99 (D = 2, 4, 8).
- Fallimento: LER di chi agisce ×(1 − 0,01·D), etica ancora ×(1 − 0,01·D), LER del bersaglio ×(1 + 0,01·D).
- Riuscita, per tutti: controspionaggio del bersaglio ×1,01, ambizione di chi agisce ×(1 + L70/10), LER ×(1 + 0,025·D).
  - Sabotaggio: malcontento ×1,05, crescita ×0,97, economia ×0,95 (o −5000 se grande), pace ×0,99, ambizione e repressione del bersaglio ×(1 + L70/10).
  - Colpo di stato: pace ×0,95; con probabilità LER di chi agisce fino a 10·LER tentativi di un regime amico, altrimenti un regime a caso; il paese esce dalla sua squadra (malcontento 100) ed entra in quella di chi agisce se ne prende l'ideologia. ◇ Mancano l'inviato di pace del nuovo regime e le contromosse del vecchio leader della squadra.
  - Assassinio: LER del bersaglio ×0,67, pace ×0,8, pace di chi agisce ×0,99; con probabilità LER di chi agisce il successore prende la media delle due etiche.
  - Contro gli Stati Uniti un colpo di stato o un assassinio riuscito chiude la partita. ◇ Con `rules.player.coupCrisis` apre invece una crisi, e nella difesa la repressione degli Stati Uniti vale almeno 0,5 (`minDefenseRepression`): vedi le correzioni dell'audit più sotto.
- Armi ai ribelli, con k = 7 − pace mondiale: etica di chi agisce ×0,95; riuscita: malcontento ×(1 + k/100), LER di chi agisce ×(1 + k/200), del bersaglio ×(1 − k/100); fallimento: LER del bersaglio ×(1 + k/300), di chi agisce ×(1 − k/300).
- Il giocatore rischia lo scandalo, con qualsiasi esito: se `rand(1,100) > min(100·LER + 25, 90)` la stampa scopre l'operazione. La pace degli Stati Uniti scende, il malcontento sale, la popolarità cambia tre volte (subito, dopo 3–10 giorni e dopo 15–20) secondo affinità e influenza del bersaglio, e il bersaglio esce dalla squadra guidata dagli Stati Uniti. Senza scandalo la popolarità non cambia. ◇ Per le armi ai ribelli la formula della popolarità non è decifrata: vale quella delle altre azioni ostili.

**Taratura (◇, novembre 2026).** `npm run taratura` (`tools/taratura_ia.ts`) simula molte partite senza interfaccia, con un giocatore automatico che non reagisce, respinge le proposte e alla resa mobilita. Conta azioni IA per tipo ed esito, guerre, annessioni, atomiche, allerte, cambi di regime, pause per il giocatore, PIL e paesi rimasti. Le opzioni (anni, durata, semi, deriva, regole da sovrascrivere) passano nella variabile `TARATURA`.

Prima della taratura, in 8 partite di 10 anni per anno di partenza:
- nel 2026 c'erano 3–4 attacchi atomici a partita e il PIL mondiale finiva a ×0,54;
- nel 2008 la Cina annetteva in media 5 paesi a partita (Germania, Brasile, Messico, Iran);
- il Regno Unito annetteva l'Irlanda, l'Italia San Marino e l'Austria, la Francia il Lussemburgo.

Le atomiche venivano quasi tutte da guerre fra potenze nucleari (Cina–Russia, India–Cina), dove il ramo estremo sceglie l'azione 24 una volta su quattro. Le conquiste lontane venivano da `war.projectionShare`, che lasciava invadere ovunque la prima potenza militare dopo gli Stati Uniti. Le guerre fra europei nascevano dalla generazione: parte delle democrazie parlamentari ricche diventa socialismo democratico (C), che nelle tabelle originali non è amico del capitalismo democratico (A).

Regole aggiunte, tutte in `rules.ai` e disattivabili:
- **`nuclearOnlyWhenLosing`:** anche in guerra l'IA lancia per prima solo se il suo lato è sotto il 50% di forza; altrimenti minaccia;
- **`nuclearDeterrence`:** nessuno invade un paese con livello nucleare ≥ 4 e testate; al posto dell'invasione, esercitazioni militari al confine;
- **`projectionNeedsTroops`:** oltre i confini l'IA invade solo dove ha truppe schierate vicino al bersaglio, come l'originale che legge i contingenti TROOPS; la soglia `war.projectionShare` vale ora solo per il giocatore;
- **`friendlyRestraint`:** niente attacchi chirurgici né invasioni contro un paese amico (relazione ≥ 5);
- **`democraticPeace`:** due paesi con ideologia democratica (A, C, E, K) non si attaccano né si invadono;
- **`nuclearAlertMaxRelation`** (1): l'allerta nucleare, cioè l'atomica trattenuta, scatta solo fra nemici; altrimenti l'azione cade;
- **`rogueDie`** (7, come l'originale): il dado del ramo fuori tabella. Provato a 10 e 14, cambia poco: le operazioni coperte vengono soprattutto da BIGTABLE.

Dopo la taratura (8 partite di 10 anni, deriva 0, valori per anno):

| partenza | guerre | annessioni | atomiche | allerte | PIL dopo 10 anni | allarmi / proposte al giocatore |
|---|---|---|---|---|---|---|
| 1990 | 0,42 | 0,14 | 0 | 4,6 | ×1,33 | 2,5 / 5,5 |
| 2008 | 0,07 | 0,01 | 0 | 1,0 | ×1,28 | 0,7 / 0,7 |
| 2026 | 0,39 | 0,16 | 0,01 | 1,7 | ×1,34 | 2,5 / 0,8 |

Su partite di 20 anni e con deriva 0,35 o 1 i valori restano simili, e il PIL mondiale circa raddoppia. Il 2008 è quieto perché parte con la pace mondiale più alta. Le azioni IA restano in maggioranza operazioni coperte (45–60%), quasi sempre fallite: è la tabella originale, e non l'ho toccata.

**Dopo la tabella di traduzione delle righe (18 novembre 2026).** Le misure sopra valgono per l'IA che leggeva le righe come codici. Con la traduzione, le ritorsioni e le campagne coperte, nelle stesse condizioni (6 partite di 10 anni, deriva 0, valori per anno):

| partenza | azioni IA | diplomazia | coperte | guerre | annessioni | PIL dopo 10 anni | allarmi / proposte al giocatore |
|---|---|---|---|---|---|---|---|
| 1990 | 69 | 72% | 17% | 0,03 | 0 | ×1,24 | 1,6 / 10,5 |
| 2008 | 59 | 86% | 4% | 0 | 0 | ×1,20 | 0,1 / 1,7 |
| 2026 | 101 | 86% | 3% | 0 | 0 | ×1,39 | 0,1 / 1,9 |

L'IA dell'originale è soprattutto diplomatica, e i conflitti dipendono dalla pace mondiale: con pace alta (2008, 2026) le colonne miti e il ramo fuori tabella dei paesi etici lasciano poco spazio alle azioni ostili. Le regole ◇ della taratura restano attive ma ora intervengono di rado.

Il giocatore non è mai bersaglio, perché nell'originale decide lui l'esito e quella finestra non c'è ancora. L'invasione dà solo la notizia di manovre militari; negoziato e attacco nucleare restano senza effetto fino al modulo guerra.

La reazione del giocatore è in `systems/reaction.ts`. In una partita interattiva (`interactive: true`) le azioni IA possono prendere di mira gli Stati Uniti e il tempo si ferma in due casi:
- **prima di un attacco chirurgico o di un'invasione**, ovunque nel mondo: il giocatore sceglie fra nessuna reazione, protesta, sanzioni ONU, tagli commerciali, minaccia militare e minaccia nucleare. Se la reazione riesce, l'azione non avviene. Soglie ed effetti sono in `re/FORMATS.md`;
- **quando un paese propone agli USA un'azione diplomatica o economica** (codici 0–5, 7, 18, 19, 22, 23): il giocatore accetta o respinge, come nell'originale dove la soglia diventa 101 o 0.

Le azioni ostili contro gli USA (condanne, operazioni coperte) tirano i dadi normalmente.

Nel ramo della minaccia nucleare, dopo la soglia l'ambizione dell'aggressore sale di 1 (così la sua risposta atomica, `rand(1,100) ≤ ambizione`, diventa un po' più probabile). Se la minaccia riesce la pace mondiale scende di 0,5 e quella dei due paesi di 1; se fallisce la pace mondiale scende di 1, quella dell'aggressore di 2 e quella degli Stati Uniti di 1 (a482:4771–4ae8). Il fattore c dei tagli commerciali è 25, come già usato (a482:3942).

Resta fuori la condanna dell'aggressore dopo sanzioni riuscite.

La guerra (3.14) è in `systems/war.ts`. Composizione dei lati, potenza, rumore sul rapporto, righe e tabelle delle perdite, civili, danni al PIL, perdite da leadership, resa e annessione seguono `re/FORMATS.md`. Il tick è giornaliero. ◇ Nell'originale è settimanale, il giovedì (1000:2c66), tranne nella "Sala della guerra", dove il tempo avanza a passi di ore e il tick è giornaliero. Il nuovo gioco tiene il ritmo della Sala della guerra; il tick settimanale è un'opzione "classica" della partita (`classicWarTick`), e la Sala della guerra leggera (tasto W) mostra lati, forze e perdite e fa avanzare fino alla svolta.

Composizione dei lati (`FUN_5178_3c7c`), sulla zona del bersaglio e dei suoi confinanti:
- chi attacca impegna tutto l'esercito in patria se confina col bersaglio, altrimenti solo i contingenti schierati nella zona; chi difende tutto l'esercito in patria;
- entrano i terzi con almeno 1000 soldati nella zona, dalla parte del compagno di squadra, e il leader della squadra del bersaglio con i suoi contingenti;
- un paese può combattere su più fronti, e chi invade un paese già in guerra si unisce agli attaccanti;
- se chi attacca guida la squadra del bersaglio, il bersaglio ne esce e chi attacca diventa spietato (etica 1, ambizione +2).

Scelte nostre (◇), dove l'originale non è decifrato:
- **fattibilità dell'invasione:** confine comune, truppe schierate presso il bersaglio, oppure una quota militare ≥ 15 (oggi solo gli Stati Uniti), che porta il 20% dell'esercito in patria (`projectionCommitment`); senza soldati da portare l'invasione è rifiutata (`noTroops`);
- **ingresso dei terzi:** senza i tiri dell'originale; i contingenti senza squadra già nel paese invaso lo difendono;
- **negoziato di pace:** soglia `min(100·LER, 10 + 10·relazione + (100 − forza minore)/2)`.

Un'invasione IA oltre i confini senza truppe vicine non parte: l'IA schiera prima le truppe e ritenta l'invasione dopo 14 giorni (`FUN_854f_246c`); se ancora non ha truppe sul posto, restano le manovre militari. Il giocatore reagisce una volta sola, all'inizio: lo schieramento che prepara l'invasione e il nuovo tentativo non glielo chiedono più.

Annessione (`annex`): PIL, spesa militare e popolazione passano al conquistatore, che il paese conquistato riconosce come governo (`controlledBy`). Sulla carta il territorio prende il colore del conquistatore. ◇ Il paese annesso si azzera del tutto (esercito, potere militare e nucleare, testate, quote, influenza, squadra); i suoi contingenti all'estero si arrendono, quelli stranieri sul suo suolo tornano a casa, ed esce dalle altre guerre: quelle rimaste senza attaccanti finiscono come invasioni respinte. Un attaccante già annesso non vince più una guerra (prima "rinasceva" prendendo il PIL del vinto).

In tre anni del 2026 l'IA apre qualche guerra l'anno fra vicini; finiscono in vittorie, invasioni respinte e paci negoziate, e durano da pochi giorni a più di un anno. Restano fuori l'escalation nucleare (`rand(1,6) < ambizione` e `rand(1,6) > pace` per chi ha livello nucleare ≥ 4 e forza < 50%), gli alleati che entrano in guerra, lo schieramento di truppe (codice 25) e la decisione del giocatore quando il teatro sono gli Stati Uniti.

Il Factbook scriveva le truppe a volte come intervalli ("1.1-1.2 million", "40-50,000"). Il parser ora prende l'estremo inferiore con l'unità del secondo, come faceva il gioco originale con la forza lavoro; prima la Russia del 2026 risultava con 1,1 soldati. Nel 1990 e nel 2008 il Factbook non dà le truppe e resta la stima dello 0,3% della popolazione.

Le armi nucleari (3.15) sono in `systems/nuclear.ts`. Servono livello nucleare ≥ 1 e almeno una testata. Un attacco lancia n testate: il turno IA 0 (come l'originale), l'escalation in guerra l'ambizione, la risposta atomica di una ritorsione l'ambizione al cubo, il giocatore quante ne indica (◇ almeno una; l'interfaccia per ora ne lancia una). Gli effetti:
- **diretto, subito:** pace 1 per il mondo e per i due paesi, malcontento e ansie militare e nucleare al massimo; il bersaglio perde `min(1,5 M·n + 3% della popolazione, 95%)` abitanti e `min(60.000·n, 90% dell'esercito)` soldati. Chi lancia spende n testate, il bersaglio ne perde n; se n ≥ 3·livello nucleare (livello 1–4) il bersaglio scende di un livello, e dopo questo calo di un altro se è ≤ 3 (prima il secondo calo scattava a ogni attacco);
- **ricaduta sulla regione del bersaglio, dopo 4–18 ore:** economia ×0,75, pace ×0,5, popolazione ×0,95, militare ×0,8 e il resto della tabella;
- **reazioni dei donatori, dopo un'ora:** ciascun donatore, con probabilità 15·influenza %, reagisce contro chi ha colpito. I compagni di squadra del bersaglio con livello nucleare ≥ 5 possono rispondere con l'atomica (`rand(1,5) < ambizione`); gli altri compagni di squadra con una condanna o un inviato se etici, un colpo di stato o un assassinio se no (◇ la soglia d'etica 3,5), poi con un'azione tirata contro etica, ambizione e pace mondiale; i donatori di altre squadre con condanna, colpo di stato, spionaggio, inviato o embargo;
- **effetti su tutto il mondo, dopo 7–14 giorni, solo con più di 8 testate e `rand(1,20) < n`:** economia ×0,85, pace ×0,5, popolazione ×0,95.

Poi il bersaglio mette in coda condanna, sabotaggio e assassinio contro l'attaccante, e si arriva all'atomica anche in altri due modi:
- **escalation in guerra:** il lato sotto il 50% di forza, se ha livello nucleare ≥ 4, colpisce quando `rand(1,6) < ambizione` e `rand(1,6) > pace`. Il giocatore è escluso: l'atomica parte solo per suo ordine;
- **risposta a una minaccia:** dopo una minaccia militare o nucleare del giocatore, l'aggressore lo colpisce se `rand(1,100) ≤ ambizione`.

Scelte nostre (◇):
- **`rules.ai.nuclearOnlyAtWar`** (attivo): fuori da una guerra contro il bersaglio l'IA non lancia, ma dà un'allerta nucleare. Senza questo freno, con il turno settimanale, le potenze nucleari sceglievano l'azione 24 una decina di volte l'anno e in cinque anni azzeravano il PIL mondiale. Con il solo freno restavano 3–4 attacchi a partita in dieci anni, tutti in guerre fra potenze nucleari; con la taratura dell'IA (sopra) sono quasi spariti.

Il bilancio del giocatore (3.16) è in `systems/budget.ts`. Segue la valutazione di `FUN_5f0c_1842`, l'applicazione di fine anno e il mese di `FUN_5f0c_308e`. Valori iniziali:
- l'aliquota sulle persone è quella che fa tornare le entrate del Factbook (per il 2026: 4,9 T$ di entrate, 6,9 T$ di uscite, aliquota 18,2%);
- la difesa è la spesa militare, gli aiuti esteri sono quelli calcolati per gli USA, la ricerca è il 3% delle uscite e i programmi sociali il resto;
- profitti 10% e importazioni 12% del PIL, debito pari al 60% del PIL, popolarità 55%.

Scelte nostre (◇):
- le costanti in dollari del 1990 diventano rapporti con i valori iniziali della partita: aiuti / aiuti iniziali, ricerca / ricerca dell'anno prima, (saldo/PIL − saldo/PIL iniziale)/1,92;
- (decifrato a novembre 2026) i dazi: se salgono, la popolarità attesa cambia di `0,6·(Δdazi − saldo) + 0,1·(13·(crescita − 0,03) + 0,2 − dazi)`, dove "saldo" è il termine del saldo già scalato; se scendono, di `20·Δdazi`, cioè abbassarli scontenta (5f0c:2773–289f);
- il calo mensile per crescita sotto il 3% è `(crescita − 0,03)·50` punti per cento invece che un fattore, altrimenti la popolarità si dimezzerebbe ogni mese;
- la popolarità per azione: l'invasione segue l'originale (stessa ideologia `−(infl + 4)·pace mondiale`, al massimo −40; amico la metà). Le altre azioni sono stime: atomica −30, azioni ostili verso amici −3, diplomazia +0,5;
- la vittoria in guerra vale +10 (originale), la sconfitta −10.

L'originale punisce i tagli molto più degli aumenti: tagliare del 10% la spesa sociale porta la popolarità attesa da 55 a 7, mentre la crescita attesa sale al 4%. Lo lascio così. Senza shock, il bilancio invariato tiene crescita e popolarità stabili per anni; un crollo del PIL (per esempio una guerra nucleare) invece allarga il deficit e frena ancora la crescita, finché il giocatore non taglia la spesa.

Il mandato è in `systems/term.ts`:
- **elezioni:** ogni quattro anni dal 1988, il primo martedì dopo il primo lunedì di novembre (l'originale cerca il primo martedì dal 1° novembre: differisce solo quando il 1° novembre è un martedì). Con popolarità ≥ 50 si vince, sotto 40 si perde, in mezzo si vince con probabilità `(popolarità − 40)·10` %. Dopo 25 mandati la partita è vinta. Le elezioni si possono disattivare (`elections: false`), come nel menu della simulazione dell'originale;
- **impopolarità:** sotto il 15% di popolarità (`FUN_5000_11cd`) il presidente cade con probabilità `100 − 3·popolarità` %: assassinato se `rand(1,50) > 15·etica + popolarità + 5`, altrimenti destituito. L'etica è quella degli Stati Uniti, quindi con etica ≥ 3 il presidente è sempre destituito. ◇ Il controllo scatta quando la popolarità scende sotto il 15% (il messaggio dell'originale è "has just fallen below") e poi una volta al mese finché ci resta (`rules.player.unpopularityCheck` = "falling"); con "daily" torna ogni giorno, e al 10% si cade al 70% al giorno.

**Correzioni dell'audit di dicembre 2026 (◇).** L'audit ([AUDIT-2026-12.md](AUDIT-2026-12.md)) ha trovato che nel 1990 un golpe o un assassinio sovietico chiudeva la presidenza in 10 partite su 12, senza preavviso, più altri errori di guerra, annessione e coda. Le regole nuove stanno in `rules.player` e `rules.war`, con un'opzione per spegnerle:
- **difesa minima** (`player.minDefenseRepression` 0,5): nella difesa contro sabotaggio, golpe e assassinio la repressione degli Stati Uniti vale almeno 0,5. Con etica 6 la repressione è 0, la difesa dell'originale valeva 0 (`|| 1e-13`) e la soglia saliva al tetto: 29% per il golpe, 20,5% per l'assassinio. Con il minimo scende sotto il 5%;
- **crisi invece della fine** (`player.coupCrisis`, `player.crisis`): un golpe riuscito costa 15 punti di popolarità, LER ×0,7 e +20 di malcontento; un assassinio riuscito (il presidente sopravvive all'attentato) 10 punti, LER ×0,85 e +10 di malcontento. Il regime non cambia. La notizia è `aiActionSucceeded` con `outcome: "crisis"` e i punti persi in `value`. Con `coupCrisis: false` la partita finisce come nell'originale;
- **avviso CIA più frequente** (`player.ciaWarningChance` 75): nelle campagne coperte contro il giocatore l'avviso arriva al 75% invece che al 40%;
- **controspionaggio** (`player.counterIntel`): l'avviso CIA apre la scelta `counterIntel` (solo se l'interfaccia la dichiara con l'opzione `counterIntel` della simulazione). Con una stretta sulla sicurezza l'operazione è sventata se `rand(1,100) ≤ 30 + 50·LER` e costa un punto di popolarità; con una denuncia pubblica chi trama rinuncia se `rand(1,100) ≤ 35 + 2·(influenza nostra − sua)`, fra 5 e 90, e perde LER, altrimenti lo perde il giocatore. L'operazione sventata esce dalla coda con la notizia `aiActionFailed` e `outcome: "foiled"`;
- **invasioni oltremare del giocatore** (`war.projectionCommitment` 0,2): prima partivano con 0 soldati e venivano respinte il giorno dopo; ora portano il 20% dell'esercito in patria, e con 0 sono rifiutate (`noTroops`) finché non si schierano truppe vicine;
- **resa sul suolo USA** (`war.mobilization`, `war.autoSurrenderAfter`): la mobilitazione generale chiama ogni volta l'1% della popolazione (3% in tre ordini), con metà della spesa per soldato del lato; prima mandava al fronte le truppe "rimaste in patria", che erano già al fronte, e la richiesta tornava ogni giorno (163 richieste in 163 giorni). Dopo 10 cedimenti senza resa il paese si arrende da solo. Mentre il giocatore decide, le altre guerre continuano;
- **atomica:** l'escalation in guerra non lancia mai per il giocatore, e il nucleo non esegue azioni in coda che abbiano il giocatore come autore;
- **annessione:** vedi `annex` nella guerra, sopra;
- **reazione una volta sola** e solo dopo i controlli (deterrenza, fattibilità, truppe): un'invasione impossibile non disturba il giocatore e non gli costa nulla. Prima una sola invasione Cina→Giappone faceva tre richieste e finiva in esercitazioni;
- **contingenti:** un paese che ospita già un contingente se lo vede crescere, invece di riceverne un secondo (125 doppioni su 300 schieramenti);
- **coda degli eventi:** gli eventi nati oggi con un ritardo di qualche ora si eseguono oggi stesso; elezioni e disastri aspettano la risposta a una scelta in sospeso, e `act()` non agisce con una scelta in attesa.

Il banco di taratura conta ora anche le notizie significative (le guerre, le atomiche, i regimi, gli avvisi CIA, gli scandali e le notizie sul presidente; i disordini dal quinto stadio; i disastri con almeno mille vittime; le altre solo se toccano gli Stati Uniti; mai il calendario, i disordini repressi e le risposte alle proposte), i mesi con almeno una, gli attentati e le crisi del presidente, e le fini della partita per causa. Misura del 15 dicembre 2026, 12 partite di 10 anni per anno, deriva 0, giocatore passivo; "spente" sono le regole di `rules.player` riportate all'originale (le altre correzioni restano):

| partenza | regole del presidente | fini: golpe / assassinio | fini: elezioni | anni giocati | crisi (con avviso CIA) | notizie significative l'anno | mesi con almeno una | allarmi / controspionaggio l'anno |
|---|---|---|---|---|---|---|---|---|
| 1990 | spente | 6 / 1 | 0 | 6,1 | — | 27,6 | 87% | 1,3 / — |
| 1990 | nuove | 0 / 0 | 3 | 8,5 | 5 (5) | 38,6 | 87% | 1,6 / 1,0 |
| 2008 | nuove | 0 / 0 | 8 | 7,2 | 0 | 7,2 | 45% | 0,04 / 0 |
| 2026 | nuove | 0 / 0 | 0 | 10,0 | 0 | 8,4 | 50% | 0,08 / 0,03 |

Nel 2008 e nel 2026 le regole nuove non cambiano nulla: lì nessuno trama contro gli Stati Uniti. Nel 1990 le 82 operazioni contro il presidente (golpe e assassinii tentati) ne fanno riuscire 5, tutte annunciate dalla CIA; nessuna partita finisce per golpe o assassinio. Il giocatore passivo del 2008 perde le elezioni in 8 partite su 12: è il bilancio, non le regole nuove.

**Profondità del gioco (◇, audit di dicembre 2026, sezione 7).** Il mondo era calmo (nel 2026 nessuna guerra in dieci anni, poco più di metà dei mesi con una notizia che conti) e mancava uno scopo. La tabella dell'IA e BIGTABLE restano quelle dell'originale: la vivacità viene da sceneggiature storiche e da crisi generate, come nell'originale veniva dalla coda degli eventi degli scenari. Tutte le regole nuove stanno in `rules` e si spengono.

- **Sceneggiature storiche** (`systems/scripts.ts`; i dati in `packages/data/src/sceneggiature.ts`, con i codici del Factbook). Guerre già in corso all'avvio (`startWar` con la data d'inizio vera e, se serve, un fattore sulla spesa dei lati) ed eventi in coda: azioni IA, avvisi CIA, truppe al confine, manovre. Passano dalla stessa coda del turno IA, quindi tirano i dadi, rispettano deterrenza, fattibilità e truppe vicine, e prima di un'invasione o di un attacco il giocatore può reagire.
  - 1990: tutta la coda di QUEUE.0 dell'originale (31 eventi iracheni in 17 mesi, alle stesse date: condanne, avvisi CIA, Kuwait il 3 agosto, poi Arabia Saudita, Giordania e Israele, che con l'atomica resta alle manovre; operazioni contro gli Stati Uniti nel 1991) e la guerra fra Somalia ed Etiopia di CONFLICT.0, già in corso. Nostri: le condanne e gli embarghi dopo l'invasione del Kuwait e un avviso CIA dieci giorni prima di ogni operazione irachena contro gli Stati Uniti, che apre il controspionaggio.
  - 2008: la Georgia (condanne da aprile, armi ai ribelli, avviso CIA, truppe al confine, invasione russa l'8 agosto, mediazione francese la sera stessa perché qui la guerra corre più in fretta), e a dicembre l'attacco israeliano su Gaza.
  - 2026: la guerra fra Russia e Ucraina, cominciata il 24 febbraio 2022. La spesa ucraina del Factbook (7,6 mld $) non conta gli aiuti militari esteri e con quella l'Ucraina cedeva in dieci mesi; con la spesa del lato ×8 la guerra diventa di logoramento e finisce, in 4 partite, fra 1 e 2,7 anni, a volte con la vittoria russa e a volte respinta (una volta con un'atomica russa quando la Russia perde: è l'escalation del modulo guerra).
- **Generatore di crisi** (`systems/crises.ts`, `rules.crises`). Al turno IA, se da `quietDays` giorni non arriva una notizia di tensione (guerre, avvisi CIA, truppe al confine, manovre, atomiche, regimi caduti, scandali: non i disastri né le elezioni), con probabilità `chance` comincia una crisi. La quiete richiesta cresce del 100% per ogni punto di pace mondiale sotto `peacePivot` del livello, perché un mondo già agitato (il 1990, pace 3,5) non ha bisogno di aiuto. La coppia: chi agisce non è il giocatore, ha ambizione ≥ 4 e almeno il 60% della forza militare del bersaglio; il bersaglio confina, non è un territorio dipendente, ha relazione ≤ 2; nessuno dei due è in guerra; pace democratica, amicizia e deterrenza nucleare escludono la coppia, e una potenza nucleare non minaccia gli alleati del giocatore (la crisi resta regionale). Se non c'è nessuna coppia si scende di un punto d'ambizione, poi si sale di un punto di relazione. Peso: ambizione² × (quanto la relazione è bassa). La sequenza è quella di QUEUE.0: condanna (giorni 0–3), una seconda condanna o armi ai ribelli (5–9), avviso CIA di un attacco (9–14), truppe al confine (15–20), e alla fine (22–30) l'invasione con probabilità `invasionChance`, altrimenti un attacco chirurgico (`strikeChance` 50%) o manovre al confine. Truppe al confine e manovre abbassano del 3% la pace dei due paesi e alzano di 20 l'ansia militare del bersaglio.
- **Richiesta d'aiuto e filo d'inciampo.** Il giorno dopo l'avviso CIA il paese minacciato, se ha con gli Stati Uniti relazione ≥ 4 (`appealMinRelation`), chiede aiuto (`PendingChoice` "appeal"): nessun impegno, condanna dell'aggressore (azione 6) o truppe (azione 25, il paese le accoglie senza tiro). Chi sta per invadere un paese dove ci sono truppe del giocatore rinuncia al 60% (`tripwire`) e restano le manovre.
- **Livelli di difficoltà** (`rules.difficulty`): sceneggiatura sì o no, pace iniziale di ogni paese spostata di `peaceShift`, ritmo delle crisi. La sceneggiatura è anche un'opzione a sé ("storia scritta").

  | livello | sceneggiatura | pace iniziale | quiete (giorni) | probabilità a turno | invasione | soglia di pace |
  |---|---|---|---|---|---|---|
  | tranquillo | no | +0,5 | 70 | 30% | 15% | 5 |
  | storico | sì | = | 28 | 60% | 25% | 4,5 |
  | turbolento | sì | −0,6 | 21 | 70% | 40% | 3,5 |

- **Notizie per importanza** (`systems/news.ts`, `newsLevel`). "Crisi": guerre, atomiche, regimi, avvisi CIA, truppe al confine, scandali, elezioni, la fine della partita, tutto ciò che tocca il giocatore, disastri con almeno mille vittime (dove gli aiuti d'emergenza sono una scelta vera). "Mondo": azioni ostili fra terzi, disordini dal quinto stadio in su (se il regime cade arriva anche il cambio di regime, che è di crisi: un'insurrezione a Tuvalu non ferma più il mese), disastri minori, schieramenti e manovre. "Rumore": calendario, disordini repressi o fino al quarto stadio, diplomazia di routine fra terzi, risposte alle proposte. Le notizie di crisi fermano l'avanzamento di un mese e sono le "significative" del banco.
- **Posta diplomatica** (`rules.player.mailbag`): le proposte minori (riforme, diritti umani, inviati, scambi, relazioni, legami economici, investimenti: nessun effetto se respinte, piccoli effetti sulla pace se accettate) non fermano più il tempo e arrivano insieme a fine mese. Quelle sulla spesa militare e nucleare restano scelte immediate.
- **Probabilità delle reazioni** (`reactionOdds`): le soglie di `resolveReaction` senza dadi, mediate sui quattro tiri della relazione, con il veto, gli effetti sul LER, sulla pace mondiale e sull'etica e il rischio di risposta atomica. Un test controlla che coincidano con le soglie vere.
- **Preavviso dell'impopolarità** (`player.unpopularityCheck` = "warned"): quando la popolarità scende sotto il 15% arriva la notizia `popularityDanger` e il primo controllo aspetta la fine del mese. Prima ("falling") il controllo era immediato, e nel 1990 turbolento 1 partita su 12 finiva così in pochi giorni.
- **Annali** (`systems/annals.ts`): ogni 1° gennaio un rapporto dell'anno chiuso (popolarità e le sue cause: economia, azioni, guerre, scandali, crisi; PIL nostro e mondiale; pace mondiale; guerre iniziate, finite, vinte e perse; regimi caduti; atomiche; amici e nemici, cioè relazione ≥ 5 e ≤ 2, con i nuovi e i perduti), e a fine partita il consuntivo (`summary`).
- **Agenda presidenziale** (`systems/agenda.ts`, `rules.agenda`, facoltativa): tre obiettivi per mandato fra crescita media del PIL ≥ 2,5%, popolarità ≥ 55, pace mondiale non più bassa e nessuna guerra persa, due paesi in più nella nostra squadra, debito/PIL non più alto, influenza del rivale in calo. Si valutano il giorno delle elezioni: 100 punti per obiettivo più la popolarità. La partita finisce vinta alle seconde elezioni, o alla fine del 2026 se lascia almeno due anni di gioco, altrimenti alle prime elezioni.
- **Tick di guerra classico**: con l'opzione `classicWarTick` le guerre si combattono ogni 7 giorni, come nell'originale fuori dalla Sala della guerra; di base resta giornaliero.

Misura del 15 dicembre 2026 (`npm run taratura`), 12 partite di 10 anni per anno, deriva 0, giocatore passivo (non reagisce, non accetta proposte, non risponde alle richieste d'aiuto). Le decisioni vere sono le pause che chiedono una scelta: reazioni, proposte sulla spesa militare e nucleare, controspionaggio, richieste d'aiuto e rese; la posta diplomatica è a parte. "Prima" è il gioco senza profondità (niente crisi né sceneggiature, ogni proposta ferma il tempo, notizie significative contate con la definizione nuova). Obiettivi in modalità storica: 6–12 decisioni vere l'anno, almeno una notizia significativa nel 70–80% dei mesi, 0,5–1,5 guerre l'anno, nessuna fine senza preavviso.

| partenza | modalità | guerre l'anno | annessioni | decisioni vere | posta | notizie significative | mesi con almeno una | pace media | fini senza preavviso |
|---|---|---|---|---|---|---|---|---|---|
| 1990 | prima | 0,01 | 0,01 | 18,2 (13 proposte) | — | 20,9 | 78% | 3,44 | 0 |
| 1990 | tranquillo | 0,17 | 0,12 | 5,2 | 8,1 | 19,5 | 74% | 4,00 | 0 |
| 1990 | **storico** | **0,97** | 0,59 | **10,2** | 6,9 | 30,9 | **86%** | 3,50 | **0** |
| 1990 | storico senza sceneggiatura | 0,68 | 0,50 | 9,8 | 8,0 | 29,1 | 85% | 3,48 | 0 |
| 1990 | turbolento | 2,08 | 1,34 | 14,3 | 7,1 | 40,2 | 94% | 3,05 | 0 |
| 2008 | prima | 0 | 0 | 3,1 | — | 5,2 | 35% | 4,68 | 0 |
| 2008 | tranquillo | 0,38 | 0,24 | 4,1 | 2,1 | 11,7 | 55% | 5,15 | 0 |
| 2008 | **storico** | **1,18** | 0,93 | **8,0** | 1,9 | 19,1 | **78%** | 4,76 | **0** |
| 2008 | turbolento | 1,78 | 1,33 | 9,1 | 2,1 | 23,8 | 85% | 4,19 | 0 |
| 2026 | prima | 0 | 0 | 2,3 | — | 8,4 | 50% | 5,05 | 0 |
| 2026 | tranquillo | 0,35 | 0,28 | 4,4 | 1,6 | 15,2 | 66% | 5,32 | 0 |
| 2026 | **storico** | **1,30** | 0,98 | **7,8** | 1,7 | 23,3 | **82%** | 5,03 | **0** |
| 2026 | turbolento | 1,58 | 1,14 | 7,4 | 1,7 | 21,7 | 80% | 4,52 | 0 |

In modalità storica le guerre, le decisioni e le fini rispettano gli obiettivi in tutti e tre gli anni. I mesi vivi superano di poco l'80% nel 1990 (86%, ma erano già il 78% prima: il 1990 è agitato di suo) e nel 2026 (82%). Nel 2026 storico si contano 5,5 crisi generate l'anno, una ogni 9,5 settimane. Il livello turbolento del 2026 non dà più decisioni dello storico perché le coppie ostili sono poche (Corea del Nord e del Sud, Russia e i vicini non alleati, qualche coppia africana) e restano a lungo in guerra; dà più guerre. Nessuna atomica nelle partite storiche del 2008 e del 2026; una ogni cento anni nel 1990.

I consiglieri sono in `systems/advisors.ts`. Ruoli e argomenti seguono il manuale dell'originale (sette consiglieri, ciascuno con il suo rapporto, più il parere sulle azioni del "Cabinet Briefing"), ma nomi, testi e criteri dei giudizi sono nostri:
- **rapporti:** il nucleo produce righe con chiave e numeri, e l'interfaccia le traduce dal catalogo italiano. Un test verifica che ogni chiave abbia il suo testo;
- **riunione di gabinetto:** un parere per consigliere, da −2 a +2.
  - La Segretaria di Stato guarda la coerenza con la politica estera (relazione e affinità ideologica).
  - Il Portavoce guarda la popolarità.
  - L'esperto del settore guarda la probabilità di riuscita: la Difesa per le azioni militari, la CIA per le operazioni coperte, l'Economia per commercio e investimenti.
  - Il Capo di gabinetto riassume, o mette in guardia quando la popolarità è sotto il 40%.

Il generatore di scenari parte da qualsiasi anno fra il 1990 e il 2026. Ha un seme del mondo e una deriva procedurale (`systems/drift.ts`, opzione `drift` di `worldFromPack`), che va da 0 (storica) a 1 (alternativa). In proporzione alla deriva cambiano:
- economia, popolazione ed eserciti (fattori log-normali);
- crescita, etica, ambizione, pace e LER;
- i regimi: nuova ideologia con probabilità 0,15·deriva per paese;
- gli arsenali: nuove potenze nucleari fra i paesi ricchi.

La deriva usa un flusso casuale separato, quindi con deriva 0 il mondo è identico a quello storico. Il giocatore è protetto: conserva ideologia e arsenale. Tutti i 37 anni si generano e reggono un anno di gioco (test). Partendo nel 1992 la recessione del 1991 fa perdere le elezioni di novembre, come nella storia vera.

Truppe all'estero e alleati sono in `systems/troops.ts`. Nell'originale (TROOPS, azione 25 `FUN_5db5_0000`) una guerra la combatte chi ha truppe sul teatro. Qui:
- **all'inizio:** i principali contingenti noti, da una tabella delle regole di generazione interpolata per anno, come per gli arsenali. Per esempio USA in Germania, Giappone e Corea del Sud, URSS nei paesi del Patto di Varsavia fino al ritiro, Turchia a Cipro;
- **schieramento (azione 25, `FUN_5db5_0000`):** se c'è già un contingente nel bersaglio se ne alza il livello ordinato. Altrimenti si chiede prima al bersaglio stesso, poi ai confinanti: accetta il primo per cui chi schiera è etico (> 3) o della stessa squadra e `rand(1,100) ≤ ansia militare − 0,6·(8 − rel)²·pace − 15·(8 − rel) + 15·rel`; chi rifiuta diventa più ansioso e meno pacifico. Il contingente nasce subito, vuoto, e cresce ogni settimana di `min(120.000, 62.000·spesa militare/esercito/100.000)` soldati fino al livello ordinato (`FUN_5825_4af0`; ◇ un quinto dell'esercito in patria). Il bersaglio reagisce sempre se lo schieramento riesce, altrimenti con `rand(1,100) < 33 + 5·ambizione`. Prima di un ammassamento ostile il giocatore può reagire, come per attacchi e invasioni; ◇ gli Stati Uniti non fanno da ospite;
- **guerra:** chi ha truppe arrivate presso il bersaglio può invaderlo anche senza confine comune. I contingenti presenti nel paese invaso lo difendono, anche se arrivano a guerra iniziata, e le perdite si ripartiscono in proporzione alle truppe portate. A fine guerra i contingenti degli sconfitti si arrendono e i loro soldati sono perduti; gli altri tornano a casa;
- **difesa degli Stati Uniti:** quando cede, la guerra non finisce e decide il giocatore, come nell'originale: chiedere la resa al nemico (◇ con la soglia del negoziato di pace), mandare al fronte le truppe rimaste in patria, o arrendersi, e allora il paese viene annesso e la partita finisce. L'originale non ha una mobilitazione generale; quella delle versioni precedenti (il 2% della popolazione al fronte, la forza al 60%, −5 punti di popolarità) era un'invenzione ed è stata tolta.

I disastri sono in `systems/disasters.ts` e seguono `FUN_9aba_0000` (tabelle in `re/FORMATS.md`): carestie, terremoti, alluvioni, disastri aerei ed esplosioni chimiche. Quelli provocati dall'uomo hanno un colpevole fra i paesi "canaglia", e prendono di mira volentieri gli Stati Uniti o i nemici del colpevole. Scelte nostre (◇):
- la frequenza: probabilità giornaliera 1/20, circa 18 disastri l'anno;
- i danni tolti subito al PIL;
- il malcontento che sale di 10·gravità;
- gli **aiuti d'emergenza** (azione 26, 50 M$): si possono mandare entro 60 giorni dal disastro. Riducono di 10 malcontento e ansia sociale, contano come aiuti umanitari e valgono un punto di popolarità.

I disastri si disattivano dalla schermata iniziale, come nell'originale.

`Simulation.load` migra i salvataggi delle versioni precedenti, aggiungendo i campi nati dopo (contingenti, disastri, contributi nelle guerre).

Mancano gli altri eventi (3.13), guerra (3.14), conseguenze nucleari (3.15) e il bilancio del giocatore (3.16). Il mondo costruito dal Factbook (`worldFromPack`) genera all'avvio, con un seme e le regole modificabili di `packages/data/src/generation.ts`, le grandezze che il Factbook non contiene:

- **ideologia**: prima regola che corrisponde al tipo di governo, con condizioni su quota musulmana, reddito pro capite (soglie in dollari 2026, deflazionate con un indice dei prezzi) e spesa militare; eccezioni per codice (Israele, Russia dal 2000, Bielorussia); i territori prendono l'ideologia di chi li amministra; il fascismo (D) non si assegna mai all'avvio;
- **etica**: centro dell'intervallo dell'ideologia ±1 casuale, +1 alle democrazie ricche, −1 ai regimi autoritari;
- **ambizione e pace**: dalla quota di PIL spesa per la difesa e dal livello nucleare;
- **LER**: 0,5 ± 0,1, un po' più alto nei regimi autoritari;
- **nucleare**: testate interpolate per anno da una tabella di stime pubbliche (anche Ucraina, Kazakistan e Bielorussia nei primi anni Novanta);
- **regioni**: 17 regioni da area geografica e coordinate (con eccezioni per codice: URSS e Russia in Europa orientale); i confinanti di un'altra regione ne diventano membri adiacenti, al massimo 4 regioni per paese; chi non ha un'area riconosciuta prende la regione del paese più vicino;
- **squadre**: dopo i leader, ogni paese aderisce con probabilità 0,6 a un leader di ideologia uguale o amica, con peso la radice dell'influenza, ×2 per la stessa ideologia e ×3 per una regione in comune.

Limiti noti: la spesa militare dell'URSS nel 1990 manca nel Factbook ed è fissata al 12% del PIL; le squadre risultano ancora molto sbilanciate verso gli Stati Uniti.

**Prossimi passi tecnici**
1. Scegliere motore e linguaggio (vedi README).
2. Scrivere il nucleo della simulazione come libreria testabile. Il primo test è riprodurre i risultati ✓ di questo documento sugli scenari originali, attraverso un modulo di conversione dei dati del 1990 che si usa solo durante lo sviluppo.
3. Costruire il generatore di scenari dal Factbook e le tabelle derivate (regioni, confini, ideologie).
