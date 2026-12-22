# Revisione della piattaforma, 22 dicembre 2026

Seconda revisione completa, dopo quella del 15 dicembre ([AUDIT-2026-12.md](AUDIT-2026-12.md)). Quella guardava errori e vivacità del mondo; questa guarda che cosa succede quando **il giocatore gioca per vincere**. Il codice del gioco non è stato modificato.

> **Aggiornamento, 22 dicembre 2026.** La fase 1 è fatta, insieme ai punti 8, 9 e 10 (CI esclusa): vedi [MODELLO.md](MODELLO.md), sezione 3.17. Anche la fase 2 è fatta (sezione 3.18), e così la fase 3 (sezione 3.19). Resta la fase 4. I numeri qui sotto descrivono il gioco **prima** delle modifiche.

Metodo: lettura del nucleo e dei punti principali dell'interfaccia, prova dal vivo nel browser, e un banco temporaneo che gioca con strategie diverse (4 partite per caso, modalità storica, partenze 1990 e 2026, alcune anche 2008).

## In breve

La base tecnica è solida: una partita salvata e ripresa dà lo stesso risultato di una mai interrotta, dieci anni si simulano in meno di un secondo, il salvataggio pesa circa 0,7 MB. Il limite è un altro: **le scelte del giocatore non costano quasi niente e il mondo non le ricorda.** Prima di aggiungere contenuti conviene sistemare questo.

## Problemi da correggere

### Critici

1. **Azioni senza limite né costo.** Si può ripetere la stessa azione quante volte si vuole nello stesso giorno.
   - Ogni scambio culturale dà +0,5 di popolarità anche se fallisce (`actionPopularity`). Provato nel gioco: 20 ordini il 1° gennaio 1990, popolarità da 55% a 65%. Con 90 si arriva al 100%.
   - Cinque scambi al mese bastano per tenere la popolarità al 100% e vincere ogni elezione.
   - 60 condanne in un giorno portano il LER dell'URSS da 0,49 a 0,05; 60 richieste di disarmo tagliano di un terzo la sua spesa militare.
   - Con spionaggio e golpe ripetuti cadono in un giorno 36 governi su 40 nel 1990 e 25 su 40 nel 2026. Nel 1990 la popolarità va a zero; nel 2026 resta fra 31 e 100.
   - I 50 milioni mostrati per spionaggio e aiuti non vengono mai tolti dal bilancio (`act`).

2. **Il primo colpo atomico non riceve mai risposta.** Cinque, cento o mille testate contro l'URSS (arsenale 37.000) o la Russia (4.300): zero atomiche subite in un anno, in tutte le 24 partite. Costa circa 30 punti di popolarità.
   - Causa: le ritorsioni del bersaglio sono solo condanna, sabotaggio e assassinio (`nuclearStrike`), e quelle atomiche degli alleati vengono trasformate in semplice allerta da `nuclearOnlyAtWar` e `nuclearOnlyWhenLosing` in `runAiAction`.

3. **La minaccia nucleare è sempre la scelta giusta.** Ferma il 93–98% delle aggressioni e porta il LER al massimo; le altre reazioni ne fermano fra l'1% e il 15%. La finestra mostra un «rischio atomico», ma fuori da una guerra quel lancio diventa un'allerta: in 217 minacce non è mai arrivata un'atomica.

### Alti

4. **Il bilancio premia chi non lo tocca.** Le spese restano ferme in dollari mentre il PIL cresce, e il saldo che migliora si somma ogni anno alla crescita.
   - Chi non fa nulla arriva a una crescita del 5–6% l'anno, senza che i cittadini protestino per lo stato sociale che si restringe.
   - Aumentare le spese del 3% l'anno fa perdere le elezioni in 7 partite su 8. Con il 10% in più di spesa sociale l'anno la crescita scende a −17% e il presidente viene sempre destituito.
   - Portare la difesa quasi a zero è un affare: popolarità 77–84, crescita 6%, debito in calo. L'unico prezzo è l'influenza (nel 1990 da 20,5 a 14,6 rispetto a chi non fa nulla): in 9 anni nessuno ne approfitta.
   - Il debito non ha effetti: conta solo per un obiettivo dell'agenda.

5. **Il mondo non ricorda.** La relazione fra due paesi dipende da influenza, squadra e ideologia (`relationLevel`), non da ciò che si fanno. Dopo 30 condanne e 30 embarghi a testa, le relazioni degli Stati Uniti con i sei paesi più influenti sono identiche a prima. Gli embarghi non toccano nessuna economia e si azzerano ogni 1° gennaio (`computeTrade`).

6. **Mancano le alleanze storiche.** Le squadre si formano a caso. All'avvio sta con gli Stati Uniti il 50% dei paesi NATO nel 1990 e il 29% nel 2026; con l'URSS il 31% del Patto di Varsavia. Regno Unito e Germania possono trovarsi neutrali o in un'altra squadra.

7. **La storia dura un anno.** Le sceneggiature esistono solo per chi parte nel 1990, nel 2008 e nel 2026. In una partita dal 1990 l'URSS è ancora lì nel 2026, i paesi scendono da 203 a 176 (una partita di 37 anni) e non ne nasce nessuno.

### Medi

8. **Vite ha una falla critica** (versioni 8.3.0–8.3.6, [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)): riguarda il server di sviluppo esposto in rete. Il sito pubblico è fatto di file statici e non lo usa. Si risolve passando alla 8.4.5.
9. **Token in chiaro fuori da `.gitignore`.** `.codex/config.toml` contiene la chiave di PixelLab. Non è mai stato committato, ma un `git add .` la pubblicherebbe.
10. **Due test falliscono a computer carico.** Superano il limite di 5 secondi; con 30 secondi passano. Manca una CI su GitHub.
11. **Guerra poco leggibile.** La forza dei lati resta al 100% fino alla resa, e chi è già in guerra non può mandare rinforzi al fronte (`reinforce` li salta).
12. **Una sola partita salvata**, nel browser: niente esportazione, niente copia di sicurezza.
13. **La Francia entra in guerra il primo giorno.** I suoi soldati a Gibuti la trascinano, in 8 partite su 25, nella guerra fra Somalia ed Etiopia, e sulla carta diventa rossa come un paese comunista.

## Come renderla più potente

### Fase 1: scelte che pesano

- **Capitale politico.** Una riserva mensile, legata a popolarità e LER. Ogni azione la consuma, ripeterla sullo stesso paese rende sempre meno, e i fondi escono dal bilancio.
- **Deterrenza vera.** Chi ha un arsenale risponde al primo colpo; la minaccia nucleare perde credibilità se ripetuta e può portare davvero a un'escalation. Il rischio mostrato è quello reale.
- **Bilancio stabile.** La crescita torna verso un valore di fondo; le spese seguono il PIL; il debito costa interessi; una difesa troppo bassa incoraggia gli avversari e allontana gli alleati.
- **Banco delle strategie** nel repository, accanto a `npm run taratura`: nessuna strategia ripetitiva deve battere il gioco vario. Resta come controllo per ogni modifica futura.

### Fase 2: un mondo che ricorda

- **Memoria diplomatica.** Fiducia e rancore per ogni coppia di paesi, che si muovono con le azioni e sfumano negli anni. L'IA li usa per scegliere amici e bersagli.
- **Alleanze storiche per anno** (NATO, Patto di Varsavia) con difesa collettiva: attaccare un membro chiama gli altri.
- **Economia collegata.** Embarghi e sanzioni che colpiscono chi li subisce e chi li impone, petrolio, rifugiati.

### Fase 3: storia lunga e guerre più ricche

- **Storia per tutta la partita.** Eventi con condizioni, non solo date: fine dell'URSS, Jugoslavia, 11 settembre, crisi del 2008, primavere arabe, Ucraina. Il giocatore può cambiarne l'esito.
- **Paesi che nascono e rinascono:** dissoluzioni, occupazione con resistenza al posto dell'annessione secca, liberazione.
- **Guerra con fronte e rinforzi:** andamento visibile, linee di rifornimento, obiettivi e cessate il fuoco.

### Fase 4: piattaforma

- Più partite salvate, con esportazione e importazione su file.
- Gioco installabile e giocabile senza rete.
- CI su GitHub con test, tipi e build.
- Più avanti, altri paesi giocabili: serve prima il bilancio della fase 1. Piano: [PIANO-PAESI.md](PIANO-PAESI.md).

*Fatta il 22 dicembre 2026, salvo gli altri paesi giocabili: vedi [MOTORE.md](MOTORE.md), "Partite salvate, gioco senza rete e controlli".*

## Dati delle prove

| Strategia | 1990 | 2026 |
|---|---|---|
| Nessuna azione, 9 anni | pop. 52, PIL ×1,28 | pop. 70, PIL ×1,32 |
| 5 scambi culturali al mese | pop. 100, PIL ×1,31 | pop. 100, PIL ×1,31 |
| Difesa quasi a zero | pop. 77, PIL ×1,41 | pop. 84, PIL ×1,38 |
| Spese alla pari col PIL | pop. 53, PIL ×1,23 | pop. 58, PIL ×1,22 |
| Spese al +3% l'anno | 3 sconfitte elettorali su 4 | 4 su 4 |
| Spesa sociale al +10% l'anno | destituito 4 su 4 | destituito 4 su 4 |

| Reazione alle aggressioni | Fermate nel 1990 | Fermate nel 2026 |
|---|---|---|
| Protesta | 15% | 13% |
| Sanzioni ONU | 10% | 1% |
| Taglio commerciale | 4% | 4% |
| Minaccia militare | 6% | 2% |
| Minaccia nucleare | 93% | 98% |

Limiti: quattro partite per caso bastano per differenze così grandi, non per tarare i valori fini. I giocatori automatici seguono regole semplici. Il telefono è stato visto solo nella schermata principale, in orizzontale. La conquista a raffica è frenata dalla popolarità, tranne nel 1990 contro i soli paesi di ideologia nemica (popolarità 75, 9 anni completati in 4 partite su 4).
