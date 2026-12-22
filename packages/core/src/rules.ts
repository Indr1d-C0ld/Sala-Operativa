import type { HistoryEvent, Newborn } from "./systems/history.js";
import type { Nation } from "./systems/term.js";

/**
 * Regole e tabelle della simulazione. Il nucleo non contiene costanti di gioco "speciali":
 * tutto ciò che è una scelta di bilanciamento o un'eccezione per singoli paesi arriva da qui,
 * così che il profilo "classico" (fedele all'originale) e quello "nuovo" si scambino senza
 * toccare il codice, e che i mod possano cambiarle.
 */
/** ◇ Livelli di difficoltà (audit di dicembre 2026, sezione 7): tranquillo, storico, turbolento. */
export type Difficulty = "calm" | "historical" | "turbulent";

export interface Rules {
  /** Pesi [militare, economico] dell'influenza mondiale per livello di pace mondiale 1–6. */
  influenceWeights: Record<number, [number, number]>;
  /** Pesi [militare, economico] dell'influenza regionale per livello di pace regionale 1–6. */
  regionalWeights: Record<number, [number, number]>;
  /** % del PIL desiderata per la difesa, righe = pace 0–6, colonne = etica 0–6. */
  belligerenceTable: number[][];

  /** Soglie della coalizione minima vincente. */
  coalition: { candidateMin: number; maxCandidates: number; winMin: number; winMax: number };

  /** Ideologie: lettera e nome (italiano). */
  ideologies: { letter: string; name: string }[];
  /** Ideologie amiche e nemiche di ciascuna ideologia (lettere). */
  friends: Record<string, string>;
  enemies: Record<string, string>;

  /** Correzioni all'orientamento di politica estera. */
  orientationAdjust: {
    byIdeology: Record<string, number>;
    byCountry: Record<string, number>;
    /** Aggiunta per i paesi con etica < 2 e ambizione >= 5. */
    ruthlessAmbitious: number;
  };

  /** Regole del livello di relazione fra due paesi (1 ostile .. 7 alleato). */
  relation: {
    bonusPairs: { a: string; b: string; delta: number }[];
    rivals: { a: string; b: string; delta: number }[];
    /** Ideologia che costa 1 punto di relazione a chiunque la abbia (imperialismo). */
    penaltyIdeology: string;
    /** Dimezzamenti speciali: se `small` ha ideologia del grande `bigIdeology` (o viceversa). */
    halvings: { country: string; asSmallVsBigIdeology?: string; asBigVsSmallIdeology?: string }[];
  };

  /** Paesi che nelle somme militari ed economiche regionali contano per una frazione (URSS = 1/3). */
  regionalWeightOverrides: Record<string, number>;

  /** Aiuti esteri. */
  aid: {
    /** Influenza minima perché un donatore distribuisca aiuti (2,5). */
    minDonorInfluence: number;
    /** Riproduce l'errore dell'originale nel calcolo dell'importo (profilo classico). */
    classicBug: boolean;
  };

  /** Eventi sociali e cambio di regime. */
  social: {
    /** Probabilità % di ogni stadio 1–10, una riga per livello di repressione 1–4. */
    stageChance: number[][];
    /** Intervallo [min, max] dell'etica assegnata a un nuovo regime, per ideologia. */
    ethicRange: Record<string, [number, number]>;
    /** Ideologie riservate a certi paesi (il Sionismo a Israele). */
    reservedIdeologies: Record<string, string[]>;
    /** Ideologie islamiche: un nuovo regime le sceglie solo se lo era il precedente. */
    islamicIdeologies: string;
  };

  /** Ansie: costanti del calcolo. */
  anxiety: {
    humanitarianReference: number;   // PIL pro capite di riferimento per i bisogni umanitari (3000 $)
    economicCap: number;             // tetto del PIL pro capite mondiale per l'aiuto economico (21000 $)
  };

  /** Disastri (FUN_9aba_0000): tabelle per tipo (carestia, terremoto, alluvione, aereo, impianto chimico). */
  disasters: {
    /** ◇ Probabilità che un giorno porti un disastro da qualche parte. */
    dailyChance: number;
    cumulative: number[];
    damage: number[];
    casualties: number[];
    growth: number[];
    rogueAmbition: number;
    rogueEthic: number;
  };

  /** Guerra (FUN_5825_0000). */
  war: {
    /** Ogni quanti giorni si combatte un tick (non ricavato dall'originale). */
    tickEveryDays: number;
    /** Tabelle T1 (morti dei difensori) e T2 (degli attaccanti) per riga 0–20, poi divise per 6. */
    defenderLosses: number[];
    attackerLosses: number[];
    /** ◇ Quota militare oltre la quale si invade anche senza confine comune. */
    projectionShare: number;
    /**
     * ◇ Quota dell'esercito in patria che porta chi invade oltremare grazie a `projectionShare`,
     * senza contingenti schierati presso il bersaglio. Prima l'invasione partiva con 0 soldati e
     * veniva respinta il giorno dopo. 0: l'invasione è rifiutata (`noTroops`) finché non si
     * schierano truppe vicine (azione 25).
     */
    projectionCommitment: number;
    /**
     * ◇ Mobilitazione generale del giocatore quando cede la difesa del suo paese: a ogni ordine
     * entrano nell'esercito `populationShare / times` abitanti, al più `times` volte per guerra.
     * Le reclute portano con sé `equipment` della spesa per soldato del loro lato. Prima la
     * scelta mandava al fronte le truppe "rimaste in patria", che erano già al fronte: 0 soldati.
     */
    mobilization: { populationShare: number; times: number; equipment: number };
    /**
     * ◇ Dopo quante volte la difesa del paese del giocatore cede senza che lui si arrenda (resa
     * chiesta e respinta, o mobilitazione) il paese si arrende da solo. 0: mai (la richiesta
     * tornerebbe ogni giorno, come prima).
     */
    autoSurrenderAfter: number;
  };

  /**
   * ◇ Guerra con un fronte (fase 3 della revisione del 22 dicembre 2026). Il fronte avanza di
   * `speed`·|ln(potenza di chi attacca/di chi difende)|^`exponent` punti al giorno, al più `maxDaily`, più o
   * meno `noise`, diviso per la grandezza del paese ((abitanti/10 milioni)^`sizeExponent`). Chi
   * attacca perde potenza più si allontana da casa: `supplyNear` a fondo paese se confina,
   * `supplyFar` se combatte oltremare. Ogni giorno arrivano al fronte riserve e reclute:
   * `reserveFlow` delle riserve, `conscription` della popolazione [chi attacca, chi difende] fino
   * a `conscriptionCap` in tutto, con `equipment` della spesa per soldato. Il lato a cui il fronte
   * è contrario oltre `collapse` può cedere di schianto. La guerra finisce a 0 (respinta) o quando
   * si raggiunge l'obiettivo (`aims`). Se in `stallSamples` campioni il fronte si sposta meno di
   * `stallMove` punti, ogni campione porta una tregua con probabilità `truceChance`: chi attacca
   * tiene `cession`·fronte del paese, se il fronte è almeno a `cessionMin`. enabled false: la resa
   * a caso dell'originale.
   */
  front: {
    enabled: boolean;
    start: number;
    /** Peso della qualità (spesa per soldato) sul fronte: 1 pieno, 0 contano solo i numeri. */
    quality: number;
    speed: number;
    exponent: number;
    maxDaily: number;
    noise: number;
    sizeExponent: number;
    supplyNear: number;
    supplyFar: number;
    reserveFlow: number;
    conscription: [number, number];
    conscriptionCap: number;
    equipment: number;
    collapse: number;
    aims: { territory: number; regime: number; conquest: number; liberation: number };
    sampleDays: number;
    stallSamples: number;
    stallMove: number;
    truceChance: number;
    truceDays: number;
    cession: number;
    cessionMin: number;
    /** Capitale politico di un'offerta di tregua e di un invio di rinforzi del giocatore, e giorni fra due offerte. */
    offerCost: number;
    reinforceCost: number;
    offerDays: number;
    /** Quota dell'esercito in patria in un invio di rinforzi del giocatore. */
    reinforceShare: number;
  };

  /**
   * ◇ Occupazione al posto dell'annessione definitiva. La resistenza parte da `start`, ogni mese
   * sale di `growth` (più `ideology` se l'occupante ha un'altra ideologia, più `war` se combatte
   * altrove) e scende fino a `suppress` secondo i soldati dell'occupante per abitante (`garrison`:
   * soldati ogni mille abitanti che bastano) e di `fade` dopo `fadeYears` anni. Costa
   * all'occupante `losses`·resistenza dei soldati che servono, malcontento e LER. Oltre
   * `liberateAt` il paese può liberarsi, con probabilità mensile fino a `liberateChance`. Le armi
   * ai ribelli aggiungono `arms`. Chi torna libero riprende `recover` della sua economia.
   */
  occupation: {
    enabled: boolean;
    start: number;
    growth: number;
    ideology: number;
    war: number;
    suppress: number;
    garrison: number;
    fade: number;
    fadeYears: number;
    losses: number;
    outcry: number;
    ler: number;
    liberateAt: number;
    liberateChance: number;
    arms: number;
    recover: number;
    /** Popolarità mensile che costa al giocatore un'occupazione contestata. */
    popularity: number;
  };

  /** ◇ Paesi giocabili (systems/term.ts, `Nation`), per codice del Factbook. */
  nations: Record<string, Nation>;

  /** ◇ Storia con condizioni (systems/history.ts): eventi e stati che possono nascere. */
  history: { enabled: boolean; events: HistoryEvent[]; newborns: Newborn[] };

  /** Il presidente e il suo paese: regole nostre (◇) dall'audit del dicembre 2026, ognuna disattivabile. */
  player: {
    /**
     * ◇ Nella difesa contro sabotaggio, colpo di stato e assassinio (azioni 14–16) la
     * repressione del paese del giocatore vale almeno questo. Con etica 6 la repressione degli
     * Stati Uniti è 0, la difesa dell'originale vale 0 (`|| 1e-13`) e la soglia sale al tetto:
     * 29% per il golpe, 20,5% per l'assassinio. 0: regola spenta.
     */
    minDefenseRepression: number;
    /**
     * ◇ Un colpo di stato o un assassinio riuscito contro il giocatore apre una crisi invece di
     * chiudere la partita: il regime non cambia, e popolarità e LER calano mentre il malcontento
     * sale (`crisis`). false: regola classica, la partita finisce.
     */
    coupCrisis: boolean;
    /** Effetti della crisi per codice (15 golpe, 16 assassinio): punti di popolarità persi, fattore del LER, punti di malcontento. */
    crisis: Record<number, { popularity: number; ler: number; outcry: number }>;
    /**
     * ◇ Probabilità % dell'avviso CIA quando una campagna coperta (sabotaggio, golpe,
     * assassinio) prende di mira il giocatore. Fra paesi IA resta il 40% dell'originale.
     */
    ciaWarningChance: number;
    /**
     * ◇ Controspionaggio: all'avviso CIA di un'operazione contro di lui il giocatore sceglie
     * (`PendingChoice` "counterIntel", solo se l'interfaccia lo dichiara con l'opzione
     * `counterIntel` della simulazione):
     *  - "security", stretta sulla sicurezza: l'operazione è sventata se rand(1,100) ≤
     *    securityBase + securityPerLer·LER; costa `securityCost` punti di popolarità;
     *  - "expose", denuncia pubblica: chi prepara l'operazione rinuncia se rand(1,100) ≤
     *    exposeBase + exposePerInfluence·(influenza nostra − sua), fra 5 e 90; se rinuncia perde
     *    LER, altrimenti lo perde il giocatore;
     *  - "none": nulla.
     * enabled false: nessuna scelta.
     */
    counterIntel: {
      enabled: boolean;
      securityBase: number;
      securityPerLer: number;
      securityCost: number;
      exposeBase: number;
      exposePerInfluence: number;
    };
    /**
     * ◇ Controllo dell'impopolarità (sotto il 15%): "daily" ogni giorno, come lo si leggeva
     * prima (con il 10% si cade al 70% al giorno); "falling" quando la popolarità scende sotto
     * il 15%, come il messaggio dell'originale "has just fallen below", e poi una volta al mese
     * finché ci resta; "warned" (◇ profondità, dicembre 2026) come "falling", ma il giorno in cui
     * scende sotto il 15% arriva la notizia `popularityDanger` e il primo controllo aspetta la fine
     * del mese (mai lo stesso giorno): nessuna destituzione senza preavviso.
     */
    unpopularityCheck: "daily" | "falling" | "warned";
    /**
     * ◇ Posta diplomatica: le proposte minori rivolte al giocatore (`codes`: riforme, diritti
     * umani, inviati, scambi, relazioni, legami economici, investimenti) non fermano il tempo ma
     * si raccolgono e arrivano tutte insieme a fine mese (`PendingChoice` "mailbag", solo se
     * l'interfaccia lo dichiara con l'opzione `mailbag` della simulazione). enabled false: ogni
     * proposta ferma il tempo, come nell'originale.
     */
    mailbag: { enabled: boolean; codes: number[] };
  };

  /**
   * ◇ Generatore di crisi (audit di dicembre 2026, sezione 7.3). Se per `quietDays` giorni (dal
   * livello di difficoltà) non arriva nessuna notizia di crisi, al turno IA una coppia ostile —
   * confinanti, relazione ≤ `maxRelation`, chi agisce con ambizione ≥ `minAmbition` e forza
   * militare ≥ `minStrengthRatio` di quella del bersaglio — segue la sequenza dell'originale
   * (QUEUE.0 del 1990): condanne, avviso CIA, truppe al confine e, con probabilità
   * `invasionChance` del livello, l'invasione; altrimenti manovre militari al confine. I passi
   * sono giorni [min, max] dall'inizio della crisi. Le regole dell'IA restano quelle: la pace
   * democratica, la deterrenza nucleare e l'amicizia escludono la coppia. enabled false: spento.
   */
  crises: {
    enabled: boolean;
    maxRelation: number;
    minAmbition: number;
    minStrengthRatio: number;
    steps: { condemnation: [number, number]; second: [number, number]; warning: [number, number]; troops: [number, number]; invasion: [number, number] };
    /**
     * ◇ Se la crisi non finisce in un'invasione, con questa probabilità finisce in un attacco
     * chirurgico (prima del quale il giocatore può reagire); altrimenti in manovre militari.
     */
    strikeChance: number;
    /**
     * ◇ Richiesta d'aiuto: il giorno dopo l'avviso CIA il paese minacciato, se ha con il giocatore
     * relazione ≥ `appealMinRelation`, gli chiede aiuto (`PendingChoice` "appeal", solo con
     * l'opzione `appeals` della simulazione): nessun impegno, condanna dell'aggressore o truppe
     * schierate nel paese minacciato. 8: mai.
     */
    appealMinRelation: number;
    /**
     * ◇ Il "filo d'inciampo": chi sta per invadere un paese dove sono arrivate truppe del
     * giocatore rinuncia con questa probabilità (%), e restano le manovre al confine. 0: mai.
     */
    tripwire: number;
  };

  /**
   * ◇ Livelli di difficoltà: sceneggiatura storica (`script`, se c'è per l'anno), spostamento
   * della pace di ogni paese all'avvio (`peaceShift`), e il ritmo del generatore di crisi:
   * giorni di quiete prima di una crisi (`quietDays`), probabilità a ogni turno IA dopo la quiete
   * (`chance`), probabilità che la crisi finisca in un'invasione (`invasionChance`). Sotto la
   * pace mondiale `peacePivot` il mondo è già agitato da sé: la quiete richiesta cresce del 100%
   * per ogni punto di pace in meno (nel 1990 la pace è 3,5, nel 2026 5,1; 0: mai). La tabella
   * dell'IA non cambia.
   */
  difficulty: Record<Difficulty, { script: boolean; peaceShift: number; quietDays: number; chance: number; invasionChance: number; peacePivot: number }>;

  /**
   * ◇ Agenda presidenziale (modalità facoltativa): `perTerm` obiettivi per mandato, `points`
   * punti ciascuno, più la popolarità di fine mandato. La partita finisce, vinta, alle elezioni
   * del mandato numero `terms` o alla fine di `endYear` se viene prima; se così restassero meno
   * di `minYears` anni di gioco, alle prime elezioni dopo l'avvio. Soglie degli obiettivi: crescita
   * media annua del PIL (`growth`), popolarità (`popularity`), paesi in più nella nostra squadra
   * (`allies`).
   */
  agenda: {
    terms: number;
    endYear: number;
    minYears: number;
    perTerm: number;
    points: number;
    growth: number;
    popularity: number;
    allies: number;
  };

  /**
   * Ritorsioni (FUN_976b_044d e FUN_976b_0ef2): chi subisce un'azione risponde, sempre se è
   * riuscita e con probabilità `failureChance`% se è fallita; con lui il leader della sua squadra.
   */
  retaliation: {
    /** APPACT.FIL: per codice subito, 3 righe (0 mite … 2 dura) di 5 risposte; −1 nessuna. */
    responses: number[][][];
    /** Gravità del codice subito (0, 1, 2), che si somma ad ambizione/4 − etica per la riga. */
    gravity: number[];
    failureChance: number;
    /** Azione in più del bersaglio dopo un'azione riuscita (codice subito → risposta). */
    afterwards: Record<number, number>;
  };

  /**
   * Reazione del giocatore: membri permanenti del Consiglio di sicurezza (veto alle sanzioni).
   *
   * ◇ `threats` (revisione del 22 dicembre 2026): le minacce valgono quanto sono credibili. Con le
   * formule dell'originale la minaccia nucleare fermava il 93–98% delle aggressioni e le altre
   * reazioni quasi nessuna. enabled false: formule dell'originale. Altrimenti:
   *  - la soglia delle minacce (al più `cap`) si moltiplica per la posta in gioco (`stake`: il
   *    nostro paese, un amico, chiunque altro) e per la credibilità, che cala a ogni minaccia dello
   *    stesso tipo fatta negli ultimi `days` giorni;
   *  - `bonus`: punti in più a sanzioni, taglio commerciale e minaccia militare, in proporzione al
   *    nostro peso rispetto all'aggressore;
   *  - `nuclearLer`: fattore del nostro LER se la minaccia nucleare riesce (1,1 nell'originale);
   *  - `popularity`: punti persi se la minaccia cade nel vuoto (un bluff);
   *  - `ignored`: punti persi se non si reagisce quando l'aggredito è il nostro paese o un amico;
   *  - `failed`: quota di `ignored` persa lo stesso se si è reagito per noi o per un amico, ma
   *    l'aggressione è avvenuta: gli elettori guardano il risultato, non le parole;
   *  - `prevented`: punti guadagnati se una reazione qualsiasi ferma l'aggressione, per la posta;
   *  - `nuclearRisk`: fattore della probabilità che l'aggressore risponda davvero con l'atomica.
   */
  reaction: {
    vetoPowers: string[];
    threats: {
      enabled: boolean;
      cap: number;
      stake: { self: number; friend: number; other: number };
      military: { credibility: number; days: number };
      nuclear: { credibility: number; days: number };
      bonus: { sanctions: number; tradeCut: number; militaryThreat: number };
      nuclearLer: number;
      prevented: number;
      ignored: number;
      failed: { protest: number; sanctions: number; tradeCut: number; militaryThreat: number; nuclearThreat: number };
      popularity: { militaryThreat: number; nuclearThreat: number };
      nuclearRisk: { militaryThreat: number; nuclearThreat: number };
    };
  };

  /**
   * ◇ Memoria diplomatica (fase 2 della revisione del 22 dicembre 2026). `actions[codice]`:
   * punti d'opinione del bersaglio verso chi agisce, se l'azione riesce e se fallisce;
   * `allyShare`: la parte che ne ricordano gli alleati del bersaglio, per le azioni ostili da
   * almeno 10 punti. La relazione si sposta di un livello ogni `perLevel` punti (al più
   * `maxShift`), pesando `worstWeight` la peggiore delle due opinioni. Ogni mese la fiducia si
   * moltiplica per `trustFade` e il rancore per `grudgeFade`; un cambio di regime ne lascia
   * `regimeKeep`. `events`: i fatti che non sono azioni.
   */
  memory: {
    enabled: boolean;
    actions: Record<number, [number, number]>;
    allyShare: number;
    perLevel: number;
    maxShift: number;
    worstWeight: number;
    trustFade: number;
    grudgeFade: number;
    regimeKeep: number;
    events: Record<"saved" | "tried" | "ignored" | "opposed" | "threatened" | "accepted" | "troopsSent" | "condemned" | "appealIgnored" | "honored" | "honoredOthers" | "refused" | "refusedOthers" | "halfHearted" | "fought", number>;
  };

  /**
   * ◇ Alleanze con difesa collettiva. `relation`: livelli di relazione in più fra alleati;
   * `deterrence`: quanto resta della voglia di attaccare un membro se i suoi alleati sono più
   * forti; onorano il patto chi guida con probabilità `leaderHonor`, gli altri con `honorBase +
   * honorPerRelation·relazione` (× `nuclearFear` contro una potenza nucleare), mandando una quota
   * dell'esercito in patria; `umbrella`: probabilità che chi guida risponda con l'atomica a un
   * attacco nucleare contro un membro; si esce con un'opinione di chi guida sotto `leaveOpinion`.
   * `refusal`: il prezzo per il giocatore che non onora il patto; `support`: sanzioni e basta;
   * `honorPopularity`: quanto piace mantenere la parola.
   */
  alliances: {
    enabled: boolean;
    relation: number;
    deterrence: number;
    leaderHonor: number;
    honorBase: number;
    honorPerRelation: number;
    nuclearFear: number;
    leaderShare: number;
    neighbourShare: number;
    memberShare: number;
    umbrella: number;
    leaveOpinion: number;
    honorPopularity: number;
    support: { popularity: number };
    refusal: { popularity: number; ler: number; leaveChance: number };
    /**
     * Il giocatore membro e non capofila: quota di popolarità e LER in gioco nelle chiamate, e quanto
     * la sfiducia degli alleati (opinione −100) toglie alla probabilità che accorrano se è invaso.
     */
    member: { popularity: number; trust: number };
    /**
     * Chi guida l'alleanza attacca un paese e chiede al giocatore di seguirlo: punti di popolarità
     * per chi manda truppe, dà solo le basi (con un embargo) o resta fuori.
     */
    coalition: { enabled: boolean; popularity: { honor: number; support: number; refuse: number } };
  };

  /**
   * ◇ Economia collegata. Embargo: danno annuo al PIL di chi lo subisce `embargo`·quota economica
   * di chi lo impone (sanzioni ONU: `unEmbargo`), al più `embargoCap`, e a chi lo impone
   * `embargoSelf` volte la quota del bersaglio (al più `embargoSelfCap` in tutto); cala di `embargoHabit` l'anno fino a
   * `embargoFloor`. `limited`: peso del commercio limitato; `aiDays`, `cutDays`, `unDays`: durata
   * degli embarghi dell'IA, dei tagli commerciali e delle sanzioni ONU. Petrolio: il prezzo tende
   * a 1 + `oilPrice`·produzione mancante (al più `oilMax`), ma ogni mese altri
   * produttori ne coprono la quota `oilAdapt`; costa `oilLoss` di PIL l'anno per
   * ogni punto di prezzo a chi importa. Rifugiati: ogni mese lascia un paese invaso la quota
   * `refugeeFlow` degli abitanti, fino a `refugeeCap`; a guerra finita ne torna `refugeeReturn`.
   */
  links: {
    enabled: boolean;
    embargo: number;
    unEmbargo: number;
    embargoSelf: number;
    embargoCap: number;
    embargoSelfCap: number;
    embargoHabit: number;
    embargoFloor: number;
    limited: number;
    aiDays: number;
    cutDays: number;
    unDays: number;
    oilPrice: number;
    oilMax: number;
    oilSpeed: number;
    oilAdapt: number;
    oilShock: number;
    oilLoss: number;
    oilGain: number;
    oilWar: number;
    oilUn: number;
    oilEmbargo: number;
    refugeeFlow: number;
    refugeeCap: number;
    refugeeReturn: number;
    refugeeOutcry: number;
    refugeeOutcryMax: number;
  };

  /**
   * ◇ Capitale politico (revisione del 22 dicembre 2026): il giocatore parte con `start`, ne
   * riceve ogni mese `monthly + perPopularity·popolarità + perLer·LER` fino a `max`, e ogni azione
   * ne costa `cost[codice]`. Per `memoryDays` giorni un'azione ripetuta sullo stesso paese costa
   * `repeatCost` in più a ogni volta e riesce `repeatChance` volte tanto; la popolarità che porta
   * si moltiplica per `repeatPopularity` a ogni ripetizione, contro chiunque. In guerra contro il
   * bersaglio, e contro chi ci ha colpito con l'atomica, le azioni militari e nucleari non
   * costano. enabled false: azioni libere e gratuite, come nell'originale.
   */
  capital: {
    enabled: boolean;
    start: number;
    max: number;
    monthly: number;
    perPopularity: number;
    perLer: number;
    cost: Record<number, number>;
    memoryDays: number;
    repeatCost: number;
    repeatChance: number;
    repeatPopularity: number;
  };

  /**
   * ◇ Seconda risposta nucleare (revisione del 22 dicembre 2026): chi è colpito e ha ancora
   * testate risponde con l'atomica, con probabilità `chance` se il suo arsenale è credibile
   * (livello ≥ 4) o `minorChance`, e `exchangeChance` se il colpo era già una risposta. Lancia
   * tante testate quante ne ha ricevute, fra la sua ambizione e `maxWarheads`. `playerHit`: punti
   * di popolarità persi dal giocatore colpito, `playerProvoked` se aveva lanciato per primo o
   * minacciato. enabled false: come nell'originale, solo condanna, sabotaggio e assassinio.
   */
  secondStrike: {
    enabled: boolean;
    chance: number;
    minorChance: number;
    exchangeChance: number;
    maxWarheads: number;
    playerHit: number;
    playerProvoked: number;
  };

  /**
   * ◇ Bilancio stabile (revisione del 22 dicembre 2026). enabled false: formule dell'originale,
   * dove le spese restano ferme in dollari e ogni avanzo si somma per sempre alla crescita.
   *  - la crescita torna ogni anno verso quella di fondo (`trendMin`–`trendMax`, dal valore di
   *    partenza) di una quota `reversion`;
   *  - le spese proposte seguono il PIL, e i tagli si misurano rispetto a quelle;
   *  - il debito oltre la quota iniziale costa `interest`, più `interestSlope` per ogni 100% di PIL
   *    oltre il 100%;
   *  - gli elettori si aspettano una crescita di `expectedGrowth`: sotto la popolarità cala, sopra
   *    risale, fino a `praiseCap`;
   *  - una difesa sotto `defenseFloor` volte quella iniziale costa popolarità (`defensePopularity`
   *    punti per ogni 100% di taglio), LER e alleati, e rende le crisi più frequenti.
   */
  budget: {
    stable: boolean;
    reversion: number;
    trendMin: number;
    trendMax: number;
    interest: number;
    interestSlope: number;
    expectedGrowth: number;
    praiseCap: number;
    defensePopularity: number;
    defenseFloor: number;
  };

  /**
   * ◇ Memoria corta degli elettori: i punti presi o persi con le guerre e con gli eventi storici
   * sfumano di `fade` ogni mese. Con 0 restano per sempre, come nell'originale.
   */
  rally: { fade: number };

  /** Turno dei paesi IA (originale: FUN_b442_0000, overlay 36, e BIGTABLE.TXT). */
  ai: {
    /**
     * Ogni quanti giorni gira il turno IA. L'originale lo chiama una volta a settimana, il
     * martedì (1000:2bb4).
     */
    turnEveryDays: number;
    /**
     * Per etica: soglie cumulative (su 100) dei 5 gruppi di righe, dal più ostile al più mite.
     * L'originale usa la riga int(etica + 0,5): la riga 0 non serve mai, e l'etica 6 legge oltre
     * la tabella (i pesi della prima riga di BIGTABLE), cioè 3% gruppo ostile e altrimenti il più
     * mite. La settima riga lo riproduce.
     */
    groupByEthic: number[][];
    /** Per pace mondiale 1–6 e relazione 1–7: colonna (1–6) della tabella dei pesi. */
    columnByPeace: number[][];
    /** Prima riga di ogni gruppo nella tabella dei pesi (6 valori, l'ultimo è la fine). */
    groupStart: number[];
    /**
     * Pesi delle 28 righe di BIGTABLE.TXT nelle 6 colonne, dalla più ostile (1) alla più mite
     * (6). Le righe non sono codici d'azione: li dà `rowToCode`.
     */
    weights: number[][];
    /**
     * Codice d'azione di ogni riga (tabella locale di b442:022b); −1 per le due righe del
     * commercio, `tradeDownRow` (un passo verso l'embargo) e `tradeUpRow` (verso la nazione più
     * favorita), che valgono solo per i donatori.
     */
    rowToCode: number[];
    tradeDownRow: number;
    tradeUpRow: number;
    /**
     * Righe "fuori tabella" se rand(1, rogueDie) < etica: con relazione > 4 / altrimenti. Sono
     * righe miti (diplomazia): il ramo lo prendono i paesi etici.
     */
    rogueFriendly: number[];
    rogueOther: number[];
    /** Dado del ramo fuori tabella; l'originale usa 7. */
    rogueDie: number;
    /**
     * ◇ Fuori da una guerra l'IA non lancia l'atomica ma la minaccia (allerta nucleare). Senza
     * questo freno, con il turno settimanale, le potenze nucleari scelgono l'azione 24 più di
     * dieci volte l'anno e in pochi anni azzerano l'economia mondiale.
     */
    nuclearOnlyAtWar: boolean;
    /**
     * ◇ Anche in guerra l'IA lancia per prima solo se il suo lato sta perdendo (forza < 50%),
     * come nell'escalation del modulo guerra; altrimenti minaccia (allerta nucleare). Senza,
     * le guerre fra potenze nucleari finiscono quasi sempre con più attacchi atomici.
     */
    nuclearOnlyWhenLosing: boolean;
    /**
     * ◇ Deterrenza: l'IA non invade un paese con un arsenale credibile (livello nucleare ≥ 4 e
     * testate); al posto dell'invasione conduce esercitazioni militari al confine.
     */
    nuclearDeterrence: boolean;
    /**
     * ◇ L'IA non conduce attacchi chirurgici né invasioni contro un paese amico (relazione ≥ 5).
     * Le tabelle dell'originale lasciano un po' di peso all'invasione anche nelle colonne miti,
     * e i paesi europei finivano per annettersi fra loro.
     */
    friendlyRestraint: boolean;
    /**
     * ◇ Pace democratica: due paesi con queste ideologie non si attaccano né si invadono (vuoto:
     * regola spenta). Le tabelle dell'originale non rendono amiche fra loro le democrazie
     * (capitalismo e socialismo democratico sono neutrali), e senza questa regola Regno Unito,
     * Germania o Turchia invadevano i vicini europei.
     */
    democraticPeace: string[];
    /**
     * ◇ Oltre i confini l'IA invade solo dove ha già truppe schierate vicino al bersaglio, come
     * nell'originale che legge i contingenti TROOPS; la soglia `war.projectionShare` vale solo
     * per il giocatore. Senza, la prima potenza militare dopo gli Stati Uniti conquista paesi in
     * ogni continente.
     */
    projectionNeedsTroops: boolean;
    /**
     * ◇ L'allerta nucleare (l'atomica trattenuta da `nuclearOnlyAtWar` o `nuclearOnlyWhenLosing`)
     * scatta solo se la relazione è al massimo questo livello; altrimenti l'azione cade (7: sempre).
     */
    nuclearAlertMaxRelation: number;
  };
}

/** Regole della generazione all'avvio (packages/data/src/generation.ts). */
export interface GenerationRules {
  /** Prima regola che corrisponde al tipo di governo; `chance` < 1 la applica solo a una parte dei paesi. */
  ideologyByGovernment: {
    pattern: string;
    ideology: string;
    muslimMin?: number;
    minPc?: number;
    maxPc?: number;
    minMilitaryPct?: number;
    chance?: number;
  }[];
  ideologyOverrides: { code: string; ideology: string; from?: number; to?: number }[];
  /** Indice dei prezzi per anno (2026 = 1): le soglie di reddito sono in dollari 2026. */
  priceIndex: [number, number][];
  /** Spesa militare in % del PIL dove il Factbook non la dà. */
  militaryPct: { code: string; pct: number; from?: number; to?: number }[];
  /** ◇ Soldati per anno (interpolati) dove il Factbook non li dà; per gli altri il 3 per mille degli abitanti. */
  troops: { code: string; men: [number, number][] }[];
  democracyPattern: string;
  authoritarianPattern: string;
  /** Regioni: prima regola che corrisponde all'area geografica del Factbook ("Map references") e alle coordinate. */
  regions: { name: string; mapRef: string[]; lat?: [number, number]; lon?: [number, number] }[];
  /** Regione imposta per codice, quando area e coordinate centrali ingannano (Russia). */
  regionByCode: Record<string, string>;
  /** Arsenali nucleari: livello e testate per anno (interpolate fra gli anni dati). */
  nuclear: { code: string; level: number; from?: number; to?: number; warheads: [number, number][] }[];
  teams: { joinChance: number; sameRegionBonus: number; sameIdeologyBonus: number };
  /** ◇ Alleanze: anni in cui esistono e in cui ogni membro ne fa parte (al 1° gennaio). */
  alliances: { id: string; leader: string; hub?: boolean; from?: number; to?: number; members: { code: string; from?: number; to?: number }[] }[];
  /** ◇ Embarghi e sanzioni (from "UN") già in vigore: anni interi, `until` compreso. */
  embargoes: { from: string[]; to: string; since: number; until?: number; weight?: number }[];
  /** ◇ Quote % della produzione mondiale di petrolio per anno (stime arrotondate). */
  oil: { code: string; share: [number, number][] }[];
  /** Contingenti all'estero all'inizio: soldati per anno, interpolati (stime pubbliche arrotondate). */
  deployments: { owner: string; location: string; from?: number; to?: number; troops: [number, number][] }[];
}
