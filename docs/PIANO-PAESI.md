# Piano: altri paesi giocabili

22 dicembre 2026. È l'ultimo punto della fase 4 di [REVISIONE-2026-12-22.md](REVISIONE-2026-12-22.md). Piano approvato; le tappe 1, 2, 3 e 4 sono fatte.

## In breve

- Il motore regge già un giocatore diverso dagli Stati Uniti: 14 paesi provati su tre anni di partenza, nessun errore. Manca quello che rende diverso guidarli: elezioni, eventi, consiglieri, obiettivi, equilibrio.
- Si comincia da **Italia, Regno Unito, Cina e Russia**: quattro modi diversi di stare al mondo. L'Italia fa da apripista.
- Cinque tappe, ognuna pubblicabile da sola. Le partite con gli Stati Uniti restano identiche (fino a fine piano: poi sono state ritarate di proposito, [MODELLO.md](MODELLO.md) 3.28).

## Che cosa si è visto

**Nel codice**, prima della tappa 1, gli Stati Uniti erano fissati in tre punti: la scelta del giocatore e la protezione del paese all'avvio (`gioco.ts`), e chi risponde agli eventi storici (`historyCheck`).

**Problemi che si vedrebbero subito con un altro paese:**

1. **Gli eventi storici premiano il paese sbagliato.** I punti di popolarità, il capitale politico e il debito degli eventi vanno a chi gioca, chiunque sia. Se gli Stati Uniti liberano il Kuwait, il governo italiano guadagna 6 punti e ne paga il debito.
2. **Le elezioni sono quelle americane:** novembre, ogni quattro anni, anche per la Cina.
3. **Nessuna scelta storica:** gli eventi con scelte (golfo, Kosovo, Iraq, Ucraina e altri) sono scritti dal punto di vista di Washington. Per gli altri si risolvono da soli.
4. **I testi.** Circa 60 testi per lingua parlano di Stati Uniti, CIA, Casa Bianca, Congresso, presidente o mandato; 14 sono negli eventi storici.
5. **I consiglieri** sono sette personaggi americani.

**L'equilibrio.** Banco delle strategie, 9 anni, 12 partite per caso, con le elezioni americane di oggi. Partite finite in carica, "fermo" → "prudente":

| paese | 1990 | 2008 | 2026 |
|---|---|---|---|
| Italia | 0 → 9 | 0 → 0 | 0 → 4 |
| Regno Unito | 4 → 10 | 0 → 11 | 0 → 4 |
| Francia | 8 → 12 | 0 → 0 | 0 → 3 |
| Germania | 12 → 12 | 0 → 1 | 0 → 2 |
| Giappone | 10 → 12 | 0 → 0 | 0 → 2 |
| Cina | 11 → 12 | 0 → 3 | 12 → 12 |
| Russia (URSS nel 1990) | 0 → 0 | 0 → 10 | 10 → 12 |
| India | 11 → 12 | 0 → 11 | 12 → 12 |
| Brasile | 8 → 12 | 7 → 12 | 12 → 12 |
| Israele | 0 → 0 | 0 → 8 | 0 → 2 |
| Iran | 0 → 6 | 2 → 12 | 12 → 12 |

- **Troppo facili:** le economie in crescita (Cina, India, Brasile, Iran nel 2026) restano in carica senza fare nulla.
- **Troppo dure:** le economie mature nel 2008 e nel 2026. In parte è giusto, in parte è la strategia "prudente", scritta per gli Stati Uniti.
- **URSS del 1990:** nessuna partita arriva in fondo, il PIL si dimezza e in media il governo cade dopo meno di tre anni. È una partita a sé.

Con 12 partite per caso, differenze di due o tre partite non significano nulla.

## I primi quattro paesi

| paese | la partita | come si resta in carica |
|---|---|---|
| **Italia** | media potenza dentro la NATO: poca forza, molto debito, il peso viene dagli amici | elezioni politiche ogni 5 anni; con popolarità bassa il governo può cadere prima |
| **Regno Unito** | potenza nucleare, veto all'ONU, legame con Washington | elezioni ogni 5 anni |
| **Cina** | crescere senza farsi troppi nemici | nessun voto: congresso del partito ogni 5 anni, che guarda crescita e tenuta del paese (LER) |
| **Russia** (dal 1992) | grande arsenale, economia fragile, vicini che si allontanano | voto ogni 4 anni, 6 dal 2012; pesa di più la tenuta del paese |

Le date vere non sono sempre regolari: si usa la cadenza, partendo dall'ultimo voto reale prima dell'anno scelto.

**Dopo, se piace:** Francia, Germania, Giappone, India, Brasile, Israele, Iran. Costano poco codice, ma ognuno chiede testi, eventi ed equilibrio.

**URSS 1990–91:** rimandata. Serve decidere che cosa succede quando il paese guidato si scioglie. La proposta è continuare con la Russia.

## Le tappe

### Tappa 1: fondamenta (nessuna novità visibile)

*Fatta il 22 dicembre 2026: vedi [MODELLO.md](MODELLO.md) 3.22, con le misure rifatte sui calendari veri.*

- Una scheda per paese (`packages/data/src/giocabili.ts`): anni disponibili, tipo di governo, calendario del voto, eventi su cui decide, pesi dell'agenda. Gli Stati Uniti diventano la prima scheda.
- Popolarità, capitale e debito degli eventi storici vanno solo al paese a cui appartengono.
- Il calendario del voto e il giudizio finale leggono la scheda.
- I salvataggi registrano il paese guidato; quelli di oggi continuano a funzionare.
- Il banco delle strategie accetta un paese.
- **Controllo:** a parità di seme, le partite americane danno risultati identici a prima.

### Tappa 2: Italia, dall'inizio alla fine

- Scelta del paese nella schermata iniziale, con due righe che spiegano la partita.
- Testi neutri dove basta, con varianti per paese dove serve: cariche, servizi segreti, parlamento.
- Sette consiglieri italiani: nomi inventati, ritratti con PixelLab. La spesa in crediti te la dico prima di generarli.
- **Alleato e non capofila.** Quando la NATO chiama, o Washington guida una coalizione, si sceglie: mandare truppe, dare solo appoggio, restare fuori. Conta per la fiducia degli alleati e per gli elettori.
- Circa 6 eventi storici con scelte italiane, per esempio golfo 1990, Kosovo 1999, Iraq 2003, crisi del 2008, Libia 2011, Ucraina 2022.
- Agenda, annali, guida e aiuto adattati.

Fatta il 22 dicembre 2026, con dieci eventi invece di sei e in più la crisi di governo in Parlamento. I **ritratti** non sono costati crediti: vengono dai candidati PixelLab mai usati per i consiglieri americani, con altre pose, ricolorati e in parte ridisegnati (`tools/build_portraits_it.py`). Restano 98 candidati, utili anche per la tappa 3. Regole e misure in [MODELLO.md](MODELLO.md) 3.23.

### Tappa 3: Regno Unito

Verifica che la seconda scheda costi molto meno della prima. Se non è così, si corregge la struttura prima di andare avanti.

Fatta il 22 dicembre 2026. Regole e misure in [MODELLO.md](MODELLO.md) 3.24. **La verifica:** il codice del gioco (`core` e `app`, senza testi ed eventi) è cresciuto di 167 righe, contro le 335 dell'Italia: la metà. E quasi tutte servono a regole nuove che altri paesi possono riusare con una riga della scheda: elezioni anticipate, attese che cambiano negli anni, nessuna guerra senza il consenso di chi gioca. Non sono calati invece testi ed eventi: circa 200 righe per lingua, più la variante delle cariche. È il lavoro che ogni paese chiederà. La struttura regge, non serve cambiarla prima della tappa 4.

I sette ritratti vengono ancora dai candidati PixelLab mai usati (`tools/build_portraits_uk.py`, che riusa le funzioni di quello italiano): nessun credito speso, 91 candidati rimasti. Molti però sono pose simili fra loro, quindi per Cina e Russia, che vogliono volti diversi, probabilmente serviranno crediti.

### Tappa 4: Cina e Russia

- Il giudizio senza elezioni: il congresso del partito per la Cina, un voto in cui pesa la tenuta del paese per la Russia.
- Gli eventi visti dall'altra parte: per la Russia, Crimea e Ucraina diventano scelte del giocatore, con costi e conseguenze veri; per la Cina, Hong Kong, la crisi del 2008, la pandemia.
- Reazioni e proposte riviste: gli Stati Uniti sono un avversario guidato dal computer, e deve comportarsi in modo credibile.

**Cina fatta** il 22 dicembre 2026. Regole e misure in [MODELLO.md](MODELLO.md) 3.25. Congresso del Partito, proteste di piazza e Washington avversaria sono campi della scheda: la Russia può usarli con altri numeri. Quattordici eventi cinesi.

I sette ritratti vengono ancora dai candidati mai usati (`tools/build_portraits_ch.py`), senza spendere crediti: ne restano 84, quasi tutti in pose già viste.

**Russia fatta** il 22 dicembre 2026. Regole e misure in [MODELLO.md](MODELLO.md) 3.26. Di suo ha i vicini che guardano a ovest e sedici eventi, in cui le guerre degli ultimi trent'anni sono scelte da prendere e da pagare. Anche i suoi ritratti vengono dai candidati (`tools/build_portraits_rs.py`), senza crediti: ne restano 77. Per altri paesi, con volti diversi, serviranno crediti PixelLab.

### Tappa 5: equilibrio e pubblicazione completa

- Obiettivo per ogni paese e per 1990 (Russia 1992), 2008 e 2026: chi sta fermo finisce in carica in meno di un terzo delle partite, chi governa con cura in almeno due terzi. Fa eccezione il 2008, dove basta metà.
- Le strategie automatiche si adattano ai paesi, altrimenti misurano la strategia e non il gioco.
- README, MODELLO, immagini, card e bot aggiornati.

**Equilibrio fatto** il 22 dicembre 2026. Regole, attese e misure in [MODELLO.md](MODELLO.md) 3.27. Le misure comprendono anche gli anni di partenza intermedi. Il difetto più grosso era nelle spese dello stato, che non seguivano una recessione. Nello stesso giorno lo schermo è passato a 960×540 e 256 colori ([MOTORE.md](MOTORE.md)).

**La parte più lunga è la tappa 2**, perché scrive testi, eventi e consiglieri per la prima volta. La più incerta è la 4.

## Rischi

- **Rompere la partita americana.** Rimedio: il confronto a parità di seme della tappa 1, che resta fra i test.
- **Troppo testo.** Ogni paese aggiunge testi in due lingue. Rimedio: varianti solo dove cambia il senso, e il controllo automatico che le due lingue coincidano.
- **Paesi tutti uguali.** Se cambiano solo i nomi, non vale la pena. Ogni scheda deve avere almeno una regola e una scelta che gli altri non hanno.
- **Storia recente e dolorosa.** Le scelte su guerre in corso si scrivono con tono sobrio, mostrando i costi umani, senza premiare l'aggressione.

## Da decidere

1. **I primi paesi.** Proposta: Italia, Regno Unito, Cina, Russia.
2. **Ordine di uscita.** Proposta: pubblicare a ogni tappa dalla 2 in poi, invece di aspettare che siano pronti tutti.
3. **Ritratti.** Proposta: sette consiglieri nuovi per ogni paese. In alternativa si riusano i ritratti di oggi con nomi e cariche nuovi: costa meno, ma si nota.
