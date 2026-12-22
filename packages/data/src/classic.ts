import { giocabili } from "./giocabili.js";
import { storia } from "./storia.js";
import { storiaItalia } from "./storia-italia.js";
import { storiaRegnoUnito } from "./storia-regno-unito.js";
import { storiaCina } from "./storia-cina.js";
import { storiaRussia } from "./storia-russia.js";
import { nascite } from "./nascite.js";
import type { Rules } from "@melchior/core";

/**
 * Profilo "classico": tabelle ed eccezioni ricavate dal gioco originale (re/FORMATS.md).
 * Le chiavi dei paesi sono quelle dell'elenco originale; il profilo "nuovo" le sostituirà con
 * codici ISO e regole generali.
 */
// Le eccezioni per paese compaiono due volte: col nome dei file originali (test di accettazione)
// e col codice Factbook (mondi generati dagli scenari).
export const classicRules: Rules = {
  influenceWeights: { 1: [1.0, 0.0], 2: [0.7, 0.3], 3: [0.6, 0.4], 4: [0.5, 0.5], 5: [0.3, 0.7], 6: [0.1, 0.9] },
  regionalWeights: { 1: [1.0, 0.0], 2: [1.0, 0.0], 3: [1.0, 0.0], 4: [0.9, 0.1], 5: [0.6, 0.4], 6: [0.3, 0.7] },
  belligerenceTable: [
    [50, 45, 45, 40, 40, 30, 50],
    [50, 41, 25, 17, 12.7, 9.3, 8],
    [30, 20, 15, 11, 8.5, 6.5, 5.5],
    [20, 13, 10, 7.7, 6, 4.5, 3.7],
    [15, 9.5, 8, 5.7, 4.3, 3, 2.4],
    [12, 7.3, 6, 4.3, 3.1, 2, 1.4],
    [10, 6, 4.6, 3.3, 2.5, 1.3, 0.6],
  ],
  coalition: { candidateMin: 5, maxCandidates: 15, winMin: 50, winMax: 65 },
  ideologies: [
    { letter: "A", name: "Capitalismo democratico" },
    { letter: "B", name: "Comunismo" },
    { letter: "C", name: "Socialismo democratico" },
    { letter: "D", name: "Fascismo" },
    { letter: "E", name: "Islam democratico" },
    { letter: "F", name: "Islam fondamentalista" },
    { letter: "G", name: "Sionismo" },
    { letter: "H", name: "Imperialismo" },
    { letter: "J", name: "Capitalismo in via di sviluppo" },
    { letter: "K", name: "Nazionalismo democratico" },
    { letter: "L", name: "Centralismo in via di sviluppo" },
    { letter: "M", name: "Islam centralizzato" },
  ],
  friends: { A: "AGJ", B: "", C: "C", D: "D", E: "E", F: "F", G: "A", H: "", J: "A", K: "K", L: "", M: "M" },
  enemies: {
    A: "BDF", B: "CAHJDEFM", C: "HB", D: "BGFA", E: "HFB", F: "EHADB", G: "DMKL",
    H: "KLBCJEF", J: "BH", K: "HG", L: "HG", M: "GB",
  },
  orientationAdjust: {
    byIdeology: { E: -2, H: -2 },
    byCountry: { "Saudi Arabia": -1, France: 2, SA: -1, FR: 2 },
    ruthlessAmbitious: 1,
  },
  relation: {
    bonusPairs: [{ a: "United States", b: "Israel", delta: 1 }, { a: "US", b: "IS", delta: 1 }],
    rivals: [
      { a: "India", b: "Pakistan", delta: -2 },
      { a: "Vietnam", b: "China", delta: -3 },
      { a: "India", b: "China", delta: -3 },
      { a: "Greece", b: "Turkey", delta: -3 },
      { a: "IN", b: "PK", delta: -2 },
      { a: "VM", b: "CH", delta: -3 },
      { a: "IN", b: "CH", delta: -3 },
      { a: "GR", b: "TU", delta: -3 },
    ],
    penaltyIdeology: "H",
    halvings: [
      { country: "Israel", asSmallVsBigIdeology: "L", asBigVsSmallIdeology: "K" },
      { country: "IS", asSmallVsBigIdeology: "L", asBigVsSmallIdeology: "K" },
    ],
  },
  regionalWeightOverrides: { "Soviet Union": 1 / 3, SUHH: 1 / 3 },
  aid: { minDonorInfluence: 2.5, classicBug: true },
  social: {
    stageChance: [
      [100, 90, 30, 12, 6, 3, 2, 1, 1, 1],
      [100, 100, 90, 36, 18, 9, 6, 3, 2, 1],
      [100, 100, 100, 100, 63, 27, 18, 9, 6, 3],
      [17, 14, 8, 4, 3, 18, 12, 6, 4, 2],
    ],
    ethicRange: {
      A: [4, 6], B: [1, 2], C: [3, 5], D: [1, 1], E: [3, 6], F: [2, 3],
      G: [2, 4], H: [1, 3], J: [1, 3], K: [2, 4], L: [1, 2], M: [1, 2],
    },
    reservedIdeologies: { G: ["Israel", "IS"] },
    islamicIdeologies: "EFM",
  },
  anxiety: { humanitarianReference: 3000, economicCap: 21000 },
  // tabelle locali di FUN_9aba_0000 (9aba:00ea–019e)
  disasters: {
    dailyChance: 0.05,
    cumulative: [10, 30, 50, 75, 100],
    damage: [0.01, 0.005, 0.002, 0.0005, 0.0005],
    casualties: [0.002, 0.0005, 0.0001, 0, 0],
    growth: [0.01, 0.005, 0.002, 0.0001, 0.0002],
    rogueAmbition: 5,
    rogueEthic: 1,
  },
  war: {
    tickEveryDays: 1,
    defenderLosses: [0.04, 0.035, 0.03, 0.025, 0.03, 0.035, 0.04, 0.045, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1, 0.11,
      0.12, 0.13, 0.14, 0.15, 0.16, 0.21],
    attackerLosses: [0.08, 0.05, 0.04, 0.03, 0.02, 0.015, 0.012, 0.009, 0.007, 0.004, 0.003, 0.002, 0.001, 0.0009,
      0.0008, 0.0007, 0.0006, 0.0005, 0.0004, 0.0003, 0.0001],
    projectionShare: 15,
    projectionCommitment: 0.2,
    mobilization: { populationShare: 0.03, times: 3, equipment: 0.5 },
    autoSurrenderAfter: 10,
  },
  // ◇ fronte, occupazione e storia con condizioni (revisione del 22 dicembre 2026, fase 3)
  front: {
    enabled: true, start: 5, quality: 0.85, speed: 0.13, exponent: 2.5, maxDaily: 8, noise: 0.5, sizeExponent: 0.35, supplyNear: 0.45, supplyFar: 0.6,
    reserveFlow: 0.02, conscription: [0.00001, 0.000025], conscriptionCap: 0.02, equipment: 0.4, collapse: 60,
    aims: { territory: 35, regime: 75, conquest: 100, liberation: 100 },
    sampleDays: 30, stallSamples: 4, stallMove: 8, truceChance: 0.1, truceDays: 1095, cession: 0.5, cessionMin: 10,
    offerCost: 8, reinforceCost: 10, offerDays: 30, reinforceShare: 0.15,
  },
  occupation: {
    enabled: true, start: 25, growth: 2, ideology: 1.5, war: 2, suppress: 3.5, garrison: 8, fade: 1.5, fadeYears: 6, losses: 0.004,
    outcry: 6, ler: 0.004, liberateAt: 55, liberateChance: 0.12, arms: 12, recover: 0.8, popularity: 0.4,
  },
  nations: giocabili,
  history: { enabled: true, events: [...storia, ...storiaItalia, ...storiaRegnoUnito, ...storiaCina, ...storiaRussia], newborns: nascite },
  // ◇ regole nostre per il presidente (audit del dicembre 2026): vedi Rules.player
  player: {
    minDefenseRepression: 0.5,
    coupCrisis: true,
    crisis: {
      15: { popularity: 15, ler: 0.7, outcry: 20 },
      16: { popularity: 10, ler: 0.85, outcry: 10 },
    },
    ciaWarningChance: 75,
    counterIntel: { enabled: true, securityBase: 30, securityPerLer: 50, securityCost: 1, exposeBase: 35, exposePerInfluence: 2 },
    unpopularityCheck: "warned",
    mailbag: { enabled: true, codes: [0, 1, 2, 3, 4, 5, 7] },
  },
  // ◇ generatore di crisi: la sequenza di QUEUE.0 (condanne, avviso CIA, truppe al confine, invasione)
  crises: {
    enabled: true,
    maxRelation: 2,
    minAmbition: 4,
    minStrengthRatio: 0.6,
    steps: { condemnation: [0, 3], second: [5, 9], warning: [9, 14], troops: [15, 20], invasion: [22, 30] },
    strikeChance: 0.5,
    appealMinRelation: 4,
    tripwire: 60,
  },
  // ◇ livelli di difficoltà: sceneggiatura, pace iniziale e ritmo delle crisi
  difficulty: {
    calm: { script: false, peaceShift: 0.5, quietDays: 70, chance: 0.3, invasionChance: 0.15, peacePivot: 5 },
    historical: { script: true, peaceShift: 0, quietDays: 28, chance: 0.6, invasionChance: 0.25, peacePivot: 4.5 },
    turbulent: { script: true, peaceShift: -0.6, quietDays: 21, chance: 0.7, invasionChance: 0.4, peacePivot: 3.5 },
  },
  // ◇ agenda presidenziale (modalità facoltativa)
  agenda: { terms: 2, endYear: 2026, minYears: 2, perTerm: 3, points: 100, growth: 0.025, popularity: 55, allies: 2 },
  // APPACT.FIL: per codice d'azione subita, tre righe (gravità della risposta) di cinque risposte
  retaliation: {
    responses: [
      [[3, 6, 0, 4, 1], [3, 6, 6, 1, 1], [12, 6, 18, 6, 1]],   // 0
      [[6, 6, 6, -1, -1], [18, 6, 6, 1, 13], [1, 6, 12, 18, 13]],   // 1
      [[5, 3, 4, 3, 1], [6, 4, 3, 5, 7], [6, 6, 13, 22, 18]],   // 2
      [[4, 5, 3, 2, 2], [6, 7, 0, 5, 4], [6, 13, 6, 4, 1]],   // 3
      [[2, 3, 4, 5, 7], [6, 3, 5, 7, 4], [6, 1, 13, 13, 3]],   // 4
      [[5, 8, 4, -1, -1], [4, 3, 5, 4, 6], [13, 4, 13, 6, 6]],   // 5
      [[6, 6, 4, 4, 2], [22, 6, 6, 4, 18], [6, 6, 14, 18, 4]],   // 6
      [[5, 5, 4, 2, -1], [1, 2, 5, 4, -1], [13, 6, 5, 4, 1]],   // 7
      [[5, 5, 4, 3, 3], [13, 5, 5, 3, 3], [13, 13, 5, 5, 3]],   // 8
      [[4, 4, 4, 5, 5], [4, 4, 5, 5, 6], [4, 5, 5, 6, 13]],   // 9
      [[4, 5, 5, 5, 6], [4, 5, 5, 6, 6], [4, 5, 13, 6, 13]],   // 10
      [[6, 6, 5, 4, 2], [6, 6, 6, 5, 4], [14, 4, 6, 13, 12]],   // 11
      [[6, 1, 13, 4, 12], [6, 6, 14, 12, 4], [6, 16, 12, 14, 12]],   // 12
      [[-1, 4, -1, -1, 3], [13, 6, -1, -1, -1], [13, 13, 12, -1, 6]],   // 13
      [[11, 14, 6, 2, 6], [11, 14, 20, 6, 14], [12, 14, 14, 20, 20]],   // 14
      [[11, 6, 12, 14, 2], [15, 12, 12, 14, 11], [15, 15, 14, 12, 16]],   // 15
      [[16, 11, 16, 14, 12], [16, 16, 12, 14, 15], [16, 16, 16, 20, 21]],   // 16
      [[17, 17, 17, 2, -1], [2, 4, 17, 13, -1], [17, 12, 13, -1, -1]],   // 17
      [[18, 4, 2, 18, -1], [6, 2, 4, 18, 13], [6, 6, 1, 13, 18]],   // 18
      [[2, 3, 4, 5, 4], [2, 4, 4, 5, 6], [1, 6, 13, 18, 4]],   // 19
      [[6, 6, 2, 12, 11], [16, 6, 14, 11, 12], [20, 16, 14, 21, 12]],   // 20
      [[14, 12, 2, 24, 21], [14, 12, 20, 21, 24], [14, 16, 20, 21, 24]],   // 21
      [[22, 2, 6, 4, 4], [22, 13, 3, 6, 1], [22, 13, 6, 1, 3]],   // 22
      [[3, 4, 2, 2, 6], [3, 6, 4, 2, 13], [6, 6, 3, 13, 13]],   // 23
      [[24, 24, 16, 15, -1], [24, 24, 24, 16, 15], [24, 24, 24, 24, 24]],   // 24
      [[2, 3, 4, 5, 8], [3, 2, 23, 4, 5], [23, 4, 2, 4, 19]],   // 25
    ],
    gravity: [0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 1, 2, 1, 1, 2, 2, 2, 0, 1, 1, 2, 2, 1, 1, 2, 2],
    failureChance: 33,
    afterwards: { 14: 6, 15: 6, 21: 11 },
  },
  // id 30, 51, 136, 155, 156 nell'originale; con i codici Factbook anche la Russia dopo l'URSS
  reaction: {
    vetoPowers: ["China", "France", "Soviet Union", "United Kingdom", "United States", "CH", "FR", "SUHH", "RS", "UK", "US"],
    // ◇ minacce credibili (revisione del 22 dicembre 2026)
    threats: {
      enabled: true,
      cap: 90,
      stake: { self: 1, friend: 0.8, other: 0.5 },
      military: { credibility: 0.85, days: 365 },
      nuclear: { credibility: 0.5, days: 1095 },
      bonus: { sanctions: 15, tradeCut: 15, militaryThreat: 45 },
      nuclearLer: 1.03,
      prevented: 2.5,
      ignored: 1.5,
      failed: { protest: 1, sanctions: 0.8, tradeCut: 0.8, militaryThreat: 0.6, nuclearThreat: 0 },
      popularity: { militaryThreat: 0.5, nuclearThreat: 5 },
      nuclearRisk: { militaryThreat: 0.05, nuclearThreat: 1.5 },
    },
  },
  // ◇ un mondo che ricorda: memoria, alleanze, economia collegata (fase 2, 22 dicembre 2026)
  memory: {
    enabled: true,
    actions: {
      0: [2, 0], 1: [-2, -3], 2: [3, 1], 3: [4, 1], 4: [5, 1], 5: [6, 1], 6: [-6, -3], 7: [8, 1], 8: [8, 8], 9: [2, 2], 10: [-6, -6],
      11: [-15, -15], 12: [-12, -18], 14: [-12, -20], 15: [0, -35], 16: [-20, -45], 17: [10, 0], 18: [1, -1], 19: [3, 0], 20: [-45, -30],
      21: [-80, -80], 22: [1, -1], 23: [3, 0], 24: [-100, -100], 26: [12, 12],
    },
    allyShare: 0.25,
    perLevel: 18,
    maxShift: 3,
    worstWeight: 0.65,
    trustFade: 0.98,
    grudgeFade: 0.985,
    regimeKeep: 0.3,
    events: {
      saved: 25, tried: 6, ignored: -15, opposed: -5, threatened: -15, accepted: 4, troopsSent: 25, condemned: 8, appealIgnored: -8,
      honored: 40, honoredOthers: 10, refused: -45, refusedOthers: -20, halfHearted: -10, fought: 25,
    },
  },
  alliances: {
    enabled: true, relation: 2, deterrence: 0.25, leaderHonor: 0.95, honorBase: 0.3, honorPerRelation: 0.08, nuclearFear: 0.85,
    leaderShare: 0.25, neighbourShare: 0.3, memberShare: 0.12, umbrella: 0.7, leaveOpinion: -50, honorPopularity: 3,
    support: { popularity: 2 }, refusal: { popularity: 7, ler: 0.9, leaveChance: 0.12 },
    member: { popularity: 0.6, trust: 0.5 }, coalition: { enabled: true, popularity: { honor: -2.5, support: -1, refuse: 1 } },
  },
  links: {
    enabled: true, embargo: 0.08, unEmbargo: 0.06, embargoSelf: 0.3, embargoCap: 0.08, embargoSelfCap: 0.006, embargoHabit: 0.2, embargoFloor: 0.4,
    limited: 0.4, aiDays: 730, cutDays: 365, unDays: 730,
    oilPrice: 10, oilMax: 3, oilSpeed: 0.35, oilAdapt: 0.06, oilShock: 1.3, oilLoss: 0.02, oilGain: 3, oilWar: 0.6, oilUn: 0.8, oilEmbargo: 0.5,
    refugeeFlow: 0.004, refugeeCap: 0.1, refugeeReturn: 0.08, refugeeOutcry: 150, refugeeOutcryMax: 15,
  },
  // ◇ capitale politico, risposta nucleare e bilancio stabile (revisione del 22 dicembre 2026)
  capital: {
    enabled: true,
    start: 60,
    max: 100,
    monthly: 8,
    perPopularity: 0.15,
    perLer: 6,
    cost: {
      0: 5, 1: 5, 2: 4, 3: 4, 4: 5, 5: 5, 6: 5, 7: 6, 8: 5, 9: 4, 10: 5, 11: 8, 12: 12, 13: 5, 14: 15, 15: 30, 16: 35,
      17: 8, 18: 8, 19: 8, 20: 20, 21: 40, 22: 8, 23: 8, 24: 40, 25: 12, 26: 3,
    },
    memoryDays: 180,
    repeatCost: 0.5,
    repeatChance: 0.7,
    repeatPopularity: 0.6,
  },
  secondStrike: { enabled: true, chance: 0.95, minorChance: 0.6, exchangeChance: 0.35, maxWarheads: 1000, playerHit: 10, playerProvoked: 25 },
  budget: {
    stable: true, reversion: 0.5, trendMin: 0.018, trendMax: 0.028, interest: 0.02, interestSlope: 0.02,
    expectedGrowth: 0.02, praiseCap: 62, defensePopularity: 20, defenseFloor: 0.6,
  },
  rally: { fade: 0.05 },
  ai: {
    turnEveryDays: 7,
    // tabelle locali di FUN_b442_0000 (inizializzate a b442:005d–02cd)
    groupByEthic: [
      [15, 50, 75, 95, 100], [10, 45, 70, 90, 100], [5, 35, 65, 80, 100],
      [2, 25, 60, 75, 100], [0, 15, 35, 70, 100], [0, 10, 30, 70, 100],
      [3, 3, 3, 3, 100],   // etica 6: lettura oltre la tabella, nei pesi della prima riga di BIGTABLE
    ],
    columnByPeace: [
      [1, 1, 2, 3, 4, 4, 5], [1, 2, 2, 3, 4, 4, 5], [1, 2, 3, 3, 4, 5, 5],
      [2, 3, 4, 4, 4, 5, 6], [3, 4, 4, 5, 5, 6, 6], [3, 4, 5, 5, 6, 6, 6],
    ],
    groupStart: [0, 7, 14, 19, 23, 28],
    // BIGTABLE.TXT: in ogni colonna i pesi di ciascun gruppo sommano a 100
    weights: [
      [3, 0, 0, 0, 0, 0], [7, 4, 2, 0, 0, 0], [10, 5, 0, 0, 0, 0], [10, 8, 0, 0, 0, 0],
      [55, 48, 43, 0, 0, 0], [15, 15, 0, 0, 0, 0], [0, 20, 55, 100, 100, 100],
      [10, 5, 2, 0, 0, 0], [15, 10, 3, 0, 0, 0], [25, 20, 15, 0, 0, 0], [20, 10, 5, 0, 0, 0],
      [30, 30, 25, 0, 0, 0], [0, 15, 25, 60, 50, 35], [0, 10, 25, 40, 50, 65],
      [0, 0, 1, 10, 20, 30], [30, 25, 15, 0, 0, 0], [5, 10, 15, 35, 40, 50],
      [25, 30, 35, 30, 25, 15], [40, 35, 34, 25, 15, 5],
      [64, 64, 50, 20, 10, 0], [31, 21, 20, 10, 0, 0], [5, 10, 20, 50, 60, 60], [0, 5, 10, 20, 30, 40],
      [0, 0, 0, 5, 10, 15], [0, 5, 10, 35, 50, 60], [5, 10, 25, 35, 30, 20], [10, 15, 20, 20, 10, 5],
      [85, 70, 45, 5, 0, 0],
    ],
    rowToCode: [24, 21, 25, 21, 20, -1, 2, 16, 20, 14, 15, 12, 6, 2, 7, 12, 4, 6, 13, 22, 18, 4, 3, -1, 5, 4, 0, 1],
    tradeDownRow: 5,
    tradeUpRow: 23,
    rogueFriendly: [22, 16, 24, 14],
    rogueOther: [26, 27, 6, 22, 16, 24, 12],
    rogueDie: 7,
    nuclearOnlyAtWar: true,
    nuclearOnlyWhenLosing: true,
    nuclearDeterrence: true,
    friendlyRestraint: true,
    democraticPeace: ["A", "C", "E", "K"],
    projectionNeedsTroops: true,
    nuclearAlertMaxRelation: 1,
  },
};
