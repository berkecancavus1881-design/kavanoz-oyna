import type {
  CourtshipCandidate,
  Faction,
  FactionId,
  GoodId,
  NamedVeteran,
  OriginDef,
  PortraitConfig,
  Settlement,
  ShipTypeDef,
  ShipTypeId,
  TraitDef,
  UnitTypeDef,
  UnitTypeId,
} from './types';
import { findNearestTileOfDomain, geoToMap, type WorldMapData } from '../map/worldMap';

export const COMPASS_LABELS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
export const COMPASS_ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

export const GOODS: Record<GoodId, { name: string; basePrice: number; icon: string }> = {
  grain: { name: 'Tahıl & Erzak', basePrice: 14, icon: '🌾' },
  timber: { name: 'Gemi Kerestesi', basePrice: 28, icon: '🪵' },
  iron: { name: 'Demir Külçe', basePrice: 44, icon: '⚒' },
  wine: { name: 'Akdeniz Şarabı', basePrice: 36, icon: '🍷' },
  silk: { name: 'Doğu İpeği', basePrice: 82, icon: '🧵' },
  spices: { name: 'Baharat', basePrice: 95, icon: '✦' },
};

export const ORIGINS: OriginDef[] = [
  {
    id: 'peasant',
    name: 'Topraksız Köylü',
    desc: 'Kuraklık yüzünden köyünü terk ettin. Cebinde tek akçe yok ama halkın dilinden anlıyorsun.',
    bonusText: '+3 Liderlik, +2 Ticaret, Köylerde hızlı güven',
    stats: { leadership: 3, trade: 2, tactics: 1 },
  },
  {
    id: 'shipwright',
    name: 'Tersane Çırağı',
    desc: 'Akdeniz tersanelerinde kürek ve halat arasında büyüdün. Rüzgarı ve dalgayı okuyabiliyorsun.',
    bonusText: '+4 Denizcilik, +2 Ticaret, Gemi tamirinde indirim',
    stats: { seamanship: 4, trade: 2 },
    startRelationDelta: { venice: 10 },
  },
  {
    id: 'fallen_knight',
    name: 'Düşkün Şövalye',
    desc: 'Ailenin kalesi borç yüzünden elinden alındı. Paslı bir kılıç ve onurunla sıfırdan yüksel.',
    bonusText: '+4 Savaş Taktiği, +2 Liderlik, +15 Başlangıç Onuru',
    stats: { tactics: 4, leadership: 2 },
    startRelationDelta: { empire: 8, franks: 6 },
  },
  {
    id: 'urchin',
    name: 'Sokak Kaçağı',
    desc: 'Liman hanlarında ve karanlık orman yollarında hayatta kaldın. Kanunsuzlara yabancılık çekmezsin.',
    bonusText: '+4 Kurnazlık, +2 Denizcilik, Haydut & Korsan saygısı +20',
    stats: { guile: 4, seamanship: 2 },
    startRelationDelta: { bandits: 22, pirates: 22 },
  },
  {
    id: 'merchant_clerk',
    name: 'Kervan Kâtibi',
    desc: 'Efendinin kervanı haydutlarca basılınca beş parasız kaldın. Hangi malın nerede para ettiğini biliyorsun.',
    bonusText: '+4 Ticaret, +3 Diplomasi, Pazar fiyatları avantajlı',
    stats: { trade: 4, diplomacy: 3 },
  },
];

export const TRAITS: TraitDef[] = [
  {
    id: 'merciful',
    name: 'Merhametli',
    desc: 'Esirleri bağışlar, köylüleri korursun. Askerlerin sana kalpten bağlanır.',
    bonusText: '+2 Liderlik, Ordu Bağı hızlı artar, Aile sevgisi+',
    incompatibleWith: 'ruthless',
    stats: { leadership: 2, diplomacy: 1 },
  },
  {
    id: 'ruthless',
    name: 'Acımasız',
    desc: 'Düşmanların adını duyunca titrer. Yağma ve korsanlıkta korku salarsın.',
    bonusText: '+2 Kurnazlık, Düşman morali daha hızlı kırılır, Nam+',
    incompatibleWith: 'merciful',
    stats: { guile: 2, tactics: 1 },
  },
  {
    id: 'strategist',
    name: 'Stratejist',
    desc: 'Savaş alanında her tepeyi ve rüzgarı hesaplarsın. Mantıklı hamlelerin ustası.',
    bonusText: '+3 Savaş Taktiği, Savaşta yandan kuşatma +15%',
    stats: { tactics: 3 },
  },
  {
    id: 'charismatic',
    name: 'Karizmatik',
    desc: 'Konuşmanla kaleleri de kalpleri de fethedersin.',
    bonusText: '+3 Diplomasi, Evlilik & Derebeyi iknası kolay',
    stats: { diplomacy: 3, leadership: 1 },
  },
  {
    id: 'brave',
    name: 'Cesur',
    desc: 'En önde kılıç sallarsın; askerlerin seninle ölüme yürür.',
    bonusText: '+2 Savaş Taktiği, +2 Liderlik, Moral toparlama güçlü',
    stats: { tactics: 2, leadership: 2 },
  },
  {
    id: 'cunning',
    name: 'Kurnaz',
    desc: 'Pusu, kaçış ve gizli pazarlıklar senin işin.',
    bonusText: '+3 Kurnazlık, +1 Denizcilik, Haydut/Korsan görevleri+',
    stats: { guile: 3, seamanship: 1 },
  },
];

export const UNIT_TYPES: Record<UnitTypeId, UnitTypeDef> = {
  peasant_militia: {
    id: 'peasant_militia',
    name: 'Köylü Milis',
    role: 'infantry',
    cost: 12,
    upkeep: 1,
    hp: 34,
    atk: 9,
    def: 5,
    move: 2,
    range: 1,
    upgradeTo: 'shield_infantry',
    upgradeCost: 22,
    desc: 'Ucuz başlangıç askeri. Savaş tecrübesiyle Kalkanlı Piyade olur.',
    color: '#9e8a6b',
  },
  shield_infantry: {
    id: 'shield_infantry',
    name: 'Kalkanlı Piyade',
    role: 'infantry',
    cost: 34,
    upkeep: 3,
    hp: 58,
    atk: 14,
    def: 12,
    move: 2,
    range: 1,
    upgradeTo: 'heavy_cavalry',
    upgradeCost: 65,
    desc: 'Kalkan Duvarı kurarak okları ve cephe saldırılarını kırar.',
    color: '#6b8eb5',
  },
  pikeman: {
    id: 'pikeman',
    name: 'Mızrakçı',
    role: 'anti_cav',
    cost: 32,
    upkeep: 3,
    hp: 48,
    atk: 15,
    def: 9,
    move: 2,
    range: 1,
    desc: 'Süvari hücumlarına karşı +60% ölümcül hasar verir.',
    color: '#7da185',
  },
  archer: {
    id: 'archer',
    name: 'Uzun Yaylı Okçu',
    role: 'ranged',
    cost: 36,
    upkeep: 3,
    hp: 34,
    atk: 16,
    def: 5,
    move: 2,
    range: 3,
    desc: '3 kare menzilden ok yağdırır. Tepelerde +25% bonus alır.',
    color: '#5c9c56',
  },
  heavy_cavalry: {
    id: 'heavy_cavalry',
    name: 'Ağır Şövalye',
    role: 'cavalry',
    cost: 85,
    upkeep: 7,
    hp: 76,
    atk: 24,
    def: 15,
    move: 4,
    range: 1,
    desc: 'Ovada 2+ kare koşup vurduğunda yıkıcı Süvari Hücumu yapar.',
    color: '#d4a64a',
  },
  horse_archer: {
    id: 'horse_archer',
    name: 'Atlı Okçu',
    role: 'cavalry',
    cost: 68,
    upkeep: 5,
    hp: 48,
    atk: 17,
    def: 8,
    move: 4,
    range: 2,
    desc: 'Hızlı vur-kaç ustası. Anadolu ve bozkır ordularının gözdesi.',
    color: '#cf6b4a',
  },
  bandit_raider: {
    id: 'bandit_raider',
    name: 'Haydut Akıncı',
    role: 'raider',
    cost: 24,
    upkeep: 2,
    hp: 44,
    atk: 17,
    def: 6,
    move: 3,
    range: 1,
    desc: 'Ormanda pusu kurar, yandan saldırıda yüksek hasar verir.',
    color: '#8f4747',
  },
  sea_marine: {
    id: 'sea_marine',
    name: 'Deniz Piyadesi',
    role: 'marine',
    cost: 42,
    upkeep: 3,
    hp: 52,
    atk: 18,
    def: 9,
    move: 3,
    range: 1,
    desc: 'Gemi borda savaşlarında ve kıyı baskınlarında uzman.',
    color: '#4690b8',
  },
};

export const SHIP_TYPES: Record<ShipTypeId, ShipTypeDef> = {
  skiff: {
    id: 'skiff',
    name: 'Kıyı Kayığı',
    cost: 110,
    upkeep: 4,
    maxHull: 65,
    crewCapacity: 14,
    troopCapacity: 12,
    cargoCapacity: 10,
    speed: 1.0,
    ramPower: 12,
    volleyPower: 8,
    ignoresWind: true,
    desc: 'Denize açılmak için en ucuz başlangıç teknesi. Kürekle rüzgarsız da gider.',
  },
  galley: {
    id: 'galley',
    name: 'Savaş Kadırgası',
    cost: 280,
    upkeep: 10,
    maxHull: 120,
    crewCapacity: 32,
    troopCapacity: 28,
    cargoCapacity: 16,
    speed: 1.25,
    ramPower: 38,
    volleyPower: 16,
    ignoresWind: true,
    desc: 'Akdeniz savaş gemisi! Rüzgardan bağımsız kürek çeker, ölümcül mahmuz vurur.',
  },
  cog: {
    id: 'cog',
    name: 'Tüccar Koggesi',
    cost: 240,
    upkeep: 8,
    maxHull: 155,
    crewCapacity: 24,
    troopCapacity: 40,
    cargoCapacity: 48,
    speed: 0.95,
    ramPower: 16,
    volleyPower: 18,
    ignoresWind: false,
    desc: 'Yüksek gövde, devasa ticaret ambarı ve kara ordusu taşıma kapasitesi.',
  },
  caravel: {
    id: 'caravel',
    name: 'Okyanus Karavelası',
    cost: 360,
    upkeep: 12,
    maxHull: 140,
    crewCapacity: 36,
    troopCapacity: 32,
    cargoCapacity: 32,
    speed: 1.45,
    ramPower: 22,
    volleyPower: 28,
    ignoresWind: false,
    desc: 'Rüzgarı arkasına alınca kimse yetişemez. Uzun menzilli yaylım ateşi.',
  },
  corsair_xebec: {
    id: 'corsair_xebec',
    name: 'Korsan Şebekesi',
    cost: 310,
    upkeep: 11,
    maxHull: 115,
    crewCapacity: 42,
    troopCapacity: 30,
    cargoCapacity: 24,
    speed: 1.5,
    ramPower: 28,
    volleyPower: 24,
    ignoresWind: false,
    desc: 'Korsan koylarına özel hızlı baskın gemisi. Rampa edip gemi ele geçirme ustası!',
  },
};

export function createInitialFactions(): Record<FactionId, Faction> {
  return {
    anatolia: {
      id: 'anatolia',
      name: 'Anadolu Sultanlığı',
      shortName: 'Anadolu',
      kind: 'kingdom',
      color: '#b83935',
      borderColor: '#751f1c',
      leaderName: 'Sultan Kılıçarslan',
      desc: 'Anadolu bozkırları ve Doğu Akdeniz ticaret yollarının hâkimi. Atlı okçuları ve sipahileri ünlüdür.',
      specialty: 'Atlı Okçu & Bozkır Manevrası',
      relation: 0,
      atWarWith: ['venice'],
      power: 82,
    },
    empire: {
      id: 'empire',
      name: 'Batı İmparatorluğu',
      shortName: 'İmparatorluk',
      kind: 'kingdom',
      color: '#c79c3c',
      borderColor: '#7a5c1c',
      leaderName: 'İmparator Friedrich',
      desc: 'Alplerin ve Orta Avrupa kalelerinin demir yumruğu. Ağır şövalyeleri ve disiplinli mızrakçıları vardır.',
      specialty: 'Ağır Şövalye & Mızrak Duvarı',
      relation: 0,
      atWarWith: ['franks'],
      power: 88,
    },
    franks: {
      id: 'franks',
      name: 'Franka Krallığı',
      shortName: 'Franka',
      kind: 'kingdom',
      color: '#3c68a8',
      borderColor: '#213d69',
      leaderName: 'Kral Philippe',
      desc: 'Batı Avrupa ovalarının şövalye krallığı. Onur, turnuvalar ve zırhlı hücumlarla tanınır.',
      specialty: 'Şövalye Hücumu & Kalkanlı Piyade',
      relation: 0,
      atWarWith: ['empire'],
      power: 80,
    },
    iberia: {
      id: 'iberia',
      name: 'İberya Tacı',
      shortName: 'İberya',
      kind: 'kingdom',
      color: '#d47935',
      borderColor: '#804519',
      leaderName: 'Kraliçe İsabella',
      desc: 'Atlantik ve Batı Akdeniz geçitlerini tutan denizci krallık. Karavelaları ve disiplinli ordusu güçlüdür.',
      specialty: 'Okyanus Karavelası & Okçular',
      relation: 0,
      atWarWith: ['maghreb'],
      power: 75,
    },
    venice: {
      id: 'venice',
      name: 'Venedik Deniz Birliği',
      shortName: 'Venedik',
      kind: 'kingdom',
      color: '#2d8f85',
      borderColor: '#195750',
      leaderName: 'Doçe Lorenzo',
      desc: 'Adriyatik ve Ege limanlarının zengin tüccar cumhuriyeti. Kadırga donanması Akdeniz’e hükmeder.',
      specialty: 'Savaş Kadırgası & Deniz Ticareti',
      relation: 0,
      atWarWith: ['anatolia'],
      power: 76,
    },
    maghreb: {
      id: 'maghreb',
      name: 'Mağrip & Nil Emirliği',
      shortName: 'Mağrip & Nil',
      kind: 'kingdom',
      color: '#3c8c4e',
      borderColor: '#21542d',
      leaderName: 'Emir Tarık',
      desc: 'İskenderiye’den Tanca’ya uzanan zengin baharat ve çöl kervanı devleti.',
      specialty: 'Baharat Ticareti & Hızlı Süvari',
      relation: 0,
      atWarWith: ['iberia'],
      power: 79,
    },
    nordic: {
      id: 'nordic',
      name: 'Kuzey Jarllığı',
      shortName: 'Kuzey',
      kind: 'kingdom',
      color: '#5c728a',
      borderColor: '#364454',
      leaderName: 'Jarl Harald',
      desc: 'Kuzey Denizi ve Britanya sularının sert savaşçıları. Hem karada hem denizde acımasızdırlar.',
      specialty: 'Deniz Piyadesi & Kalkan Duvarı',
      relation: 0,
      atWarWith: [],
      power: 70,
    },
    bandits: {
      id: 'bandits',
      name: 'Kara Orman Kardeşliği',
      shortName: 'Haydutlar',
      kind: 'minority_bandit',
      color: '#593434',
      borderColor: '#2b1616',
      leaderName: 'Kızıl Kurt Demir',
      desc: 'Dağ geçitleri ve derin ormanlarda saklanan azınlık haydut topluluğu. Kervan avlarlar; istersen aralarına katılabilirsin!',
      specialty: 'Orman Pususu & Kervan Yağması',
      relation: -10,
      atWarWith: ['empire', 'franks', 'anatolia'],
      power: 24,
    },
    pirates: {
      id: 'pirates',
      name: 'Kızıl Yelken Korsanları',
      shortName: 'Korsanlar',
      kind: 'minority_pirate',
      color: '#2d2930',
      borderColor: '#141216',
      leaderName: 'Kaptan Barbaros Reis',
      desc: 'Akdeniz’in gizli kayalık koylarında yaşayan azınlık korsan kardeşliği. Ticaret gemilerini bordalar; onlara katılıp Korsan Kaptanı olabilirsin!',
      specialty: 'Korsan Şebekesi & Gemi Ele Geçirme',
      relation: -10,
      atWarWith: ['venice', 'iberia', 'maghreb'],
      power: 26,
    },
    player: {
      id: 'player',
      name: 'Kendi Krallığın',
      shortName: 'Hanedan',
      kind: 'player',
      color: '#c9a23f',
      borderColor: '#7a5e18',
      leaderName: 'Sen',
      desc: 'Sıfırdan kurduğun kendi bağımsız hanedanın ve toprakların.',
      specialty: 'Senin Taktiklerin',
      relation: 100,
      atWarWith: [],
      power: 10,
    },
  };
}

interface RawSettlement {
  id: string;
  name: string;
  type: Settlement['type'];
  factionId: FactionId;
  lon: number;
  lat: number;
  coastal?: boolean;
  prosperity: number;
  garrison: number;
  unit: UnitTypeId;
  cheapGood: GoodId;
  expensiveGood: GoodId;
}

const RAW_SETTLEMENTS: RawSettlement[] = [
  // Anadolu Sultanlığı
  { id: 'constantinople', name: 'İstanbul', type: 'capital', factionId: 'anatolia', lon: 29.0, lat: 41.0, coastal: true, prosperity: 92, garrison: 75, unit: 'horse_archer', cheapGood: 'silk', expensiveGood: 'wine' },
  { id: 'konya', name: 'Konya', type: 'city', factionId: 'anatolia', lon: 31.8, lat: 38.6, prosperity: 74, garrison: 55, unit: 'horse_archer', cheapGood: 'grain', expensiveGood: 'timber' },
  { id: 'trabzon', name: 'Trabzon', type: 'port', factionId: 'anatolia', lon: 39.6, lat: 41.0, coastal: true, prosperity: 68, garrison: 42, unit: 'sea_marine', cheapGood: 'timber', expensiveGood: 'spices' },
  { id: 'antioch', name: 'Antakya', type: 'port', factionId: 'anatolia', lon: 36.1, lat: 36.2, coastal: true, prosperity: 78, garrison: 48, unit: 'archer', cheapGood: 'spices', expensiveGood: 'iron' },
  { id: 'ankara_v', name: 'Sivas Köyü', type: 'village', factionId: 'anatolia', lon: 37.6, lat: 39.8, prosperity: 45, garrison: 18, unit: 'peasant_militia', cheapGood: 'grain', expensiveGood: 'silk' },

  // Venedik Deniz Birliği
  { id: 'venice', name: 'Venedik', type: 'capital', factionId: 'venice', lon: 12.4, lat: 45.3, coastal: true, prosperity: 95, garrison: 68, unit: 'sea_marine', cheapGood: 'wine', expensiveGood: 'silk' },
  { id: 'genoa', name: 'Cenova', type: 'port', factionId: 'venice', lon: 8.9, lat: 44.4, coastal: true, prosperity: 86, garrison: 52, unit: 'pikeman', cheapGood: 'wine', expensiveGood: 'spices' },
  { id: 'athens', name: 'Atina', type: 'port', factionId: 'venice', lon: 23.6, lat: 38.0, coastal: true, prosperity: 70, garrison: 44, unit: 'shield_infantry', cheapGood: 'wine', expensiveGood: 'iron' },
  { id: 'palermo', name: 'Palermo', type: 'port', factionId: 'venice', lon: 13.6, lat: 37.8, coastal: true, prosperity: 72, garrison: 40, unit: 'sea_marine', cheapGood: 'grain', expensiveGood: 'silk' },

  // Batı İmparatorluğu
  { id: 'vienna', name: 'Viyana', type: 'capital', factionId: 'empire', lon: 16.4, lat: 48.2, prosperity: 88, garrison: 72, unit: 'heavy_cavalry', cheapGood: 'iron', expensiveGood: 'spices' },
  { id: 'cologne', name: 'Köln', type: 'city', factionId: 'empire', lon: 7.0, lat: 50.9, prosperity: 80, garrison: 56, unit: 'pikeman', cheapGood: 'iron', expensiveGood: 'silk' },
  { id: 'rome', name: 'Roma', type: 'city', factionId: 'empire', lon: 12.6, lat: 41.9, coastal: true, prosperity: 85, garrison: 60, unit: 'shield_infantry', cheapGood: 'wine', expensiveGood: 'timber' },
  { id: 'prague', name: 'Prag Kalesi', type: 'castle', factionId: 'empire', lon: 14.4, lat: 50.1, prosperity: 66, garrison: 58, unit: 'heavy_cavalry', cheapGood: 'iron', expensiveGood: 'wine' },

  // Franka Krallığı
  { id: 'paris', name: 'Paris', type: 'capital', factionId: 'franks', lon: 2.3, lat: 48.8, prosperity: 90, garrison: 70, unit: 'heavy_cavalry', cheapGood: 'grain', expensiveGood: 'spices' },
  { id: 'marseille', name: 'Marsilya', type: 'port', factionId: 'franks', lon: 5.4, lat: 43.3, coastal: true, prosperity: 78, garrison: 46, unit: 'archer', cheapGood: 'wine', expensiveGood: 'silk' },
  { id: 'bordeaux', name: 'Bordo', type: 'port', factionId: 'franks', lon: -0.6, lat: 44.9, coastal: true, prosperity: 70, garrison: 42, unit: 'shield_infantry', cheapGood: 'wine', expensiveGood: 'iron' },

  // İberya Tacı
  { id: 'toledo', name: 'Toledo', type: 'capital', factionId: 'iberia', lon: -4.0, lat: 39.9, prosperity: 82, garrison: 64, unit: 'shield_infantry', cheapGood: 'iron', expensiveGood: 'silk' },
  { id: 'barcelona', name: 'Barselona', type: 'port', factionId: 'iberia', lon: 2.0, lat: 41.4, coastal: true, prosperity: 80, garrison: 50, unit: 'sea_marine', cheapGood: 'wine', expensiveGood: 'spices' },
  { id: 'lisbon', name: 'Lizbon', type: 'port', factionId: 'iberia', lon: -9.0, lat: 38.8, coastal: true, prosperity: 76, garrison: 46, unit: 'archer', cheapGood: 'timber', expensiveGood: 'silk' },

  // Mağrip & Nil Emirliği
  { id: 'alexandria', name: 'İskenderiye', type: 'capital', factionId: 'maghreb', lon: 30.0, lat: 31.1, coastal: true, prosperity: 93, garrison: 70, unit: 'horse_archer', cheapGood: 'spices', expensiveGood: 'timber' },
  { id: 'tunis', name: 'Tunus', type: 'port', factionId: 'maghreb', lon: 10.2, lat: 36.7, coastal: true, prosperity: 78, garrison: 50, unit: 'sea_marine', cheapGood: 'spices', expensiveGood: 'iron' },
  { id: 'fez', name: 'Tanca', type: 'port', factionId: 'maghreb', lon: -5.6, lat: 35.6, coastal: true, prosperity: 72, garrison: 45, unit: 'horse_archer', cheapGood: 'grain', expensiveGood: 'timber' },
  { id: 'jerusalem', name: 'Kudüs', type: 'castle', factionId: 'maghreb', lon: 35.2, lat: 31.8, prosperity: 76, garrison: 62, unit: 'shield_infantry', cheapGood: 'silk', expensiveGood: 'timber' },

  // Kuzey Jarllığı
  { id: 'london', name: 'Londra', type: 'capital', factionId: 'nordic', lon: -0.2, lat: 51.5, coastal: true, prosperity: 84, garrison: 62, unit: 'archer', cheapGood: 'timber', expensiveGood: 'wine' },
  { id: 'oslo', name: 'Oslo Limanı', type: 'port', factionId: 'nordic', lon: 10.6, lat: 59.8, coastal: true, prosperity: 65, garrison: 48, unit: 'sea_marine', cheapGood: 'timber', expensiveGood: 'spices' },
  { id: 'stockholm', name: 'Stockholm', type: 'port', factionId: 'nordic', lon: 17.8, lat: 59.3, coastal: true, prosperity: 68, garrison: 46, unit: 'shield_infantry', cheapGood: 'iron', expensiveGood: 'wine' },

  // AZINLIK: Kara Orman Kardeşliği (Haydut İnleri — küçük, azınlık)
  { id: 'bandit_balkans', name: 'Kara Orman İni', type: 'bandit_hideout', factionId: 'bandits', lon: 22.0, lat: 43.2, prosperity: 35, garrison: 32, unit: 'bandit_raider', cheapGood: 'timber', expensiveGood: 'grain' },
  { id: 'bandit_taurus', name: 'Toros Haydut Geçidi', type: 'bandit_hideout', factionId: 'bandits', lon: 34.4, lat: 36.7, prosperity: 32, garrison: 28, unit: 'bandit_raider', cheapGood: 'iron', expensiveGood: 'wine' },

  // AZINLIK: Kızıl Yelken Korsanları (Korsan Koyları — küçük, azınlık)
  { id: 'pirate_balearic', name: 'Kızıl Kaya Koyu', type: 'pirate_cove', factionId: 'pirates', lon: 2.9, lat: 39.6, coastal: true, prosperity: 42, garrison: 34, unit: 'sea_marine', cheapGood: 'spices', expensiveGood: 'timber' },
  { id: 'pirate_aegean', name: 'Girit Korsan Sığınağı', type: 'pirate_cove', factionId: 'pirates', lon: 24.8, lat: 35.3, coastal: true, prosperity: 44, garrison: 36, unit: 'sea_marine', cheapGood: 'silk', expensiveGood: 'grain' },
];

export function createInitialSettlements(map: WorldMapData): Settlement[] {
  return RAW_SETTLEMENTS.map((raw) => {
    const [gx, gy] = geoToMap(raw.lon, raw.lat);
    const landTile = findNearestTileOfDomain(map, gx, gy, true, 10) ?? [gx, gy];
    let seaTile: [number, number] | null = null;
    if (raw.coastal) {
      seaTile = findNearestTileOfDomain(map, landTile[0], landTile[1], false, 10);
    }

    const prices: Record<GoodId, number> = {
      grain: GOODS.grain.basePrice,
      timber: GOODS.timber.basePrice,
      iron: GOODS.iron.basePrice,
      wine: GOODS.wine.basePrice,
      silk: GOODS.silk.basePrice,
      spices: GOODS.spices.basePrice,
    };
    prices[raw.cheapGood] = Math.round(prices[raw.cheapGood] * 0.65);
    prices[raw.expensiveGood] = Math.round(prices[raw.expensiveGood] * 1.48);

    return {
      id: raw.id,
      name: raw.name,
      type: raw.type,
      factionId: raw.factionId,
      x: landTile[0],
      y: landTile[1],
      isCoastal: Boolean(raw.coastal && seaTile),
      seaX: seaTile?.[0],
      seaY: seaTile?.[1],
      prosperity: raw.prosperity,
      garrison: raw.garrison,
      recruitsAvailable: 8 + Math.floor(raw.prosperity / 15),
      specialtyUnit: raw.unit,
      marketPrices: prices,
    };
  });
}

export const STARTING_REGIONS = [
  {
    id: 'constantinople',
    name: 'İstanbul / Anadolu Kıyısı',
    desc: 'Doğu ile Batı’nın kesişimi. Hem kara kervanlarına hem Akdeniz gemilerine yakın.',
  },
  {
    id: 'venice',
    name: 'Venedik / Adriyatik',
    desc: 'Zengin deniz ticareti, kadırgalar ve İtalya entrikaları.',
  },
  {
    id: 'barcelona',
    name: 'Barselona / Batı Akdeniz',
    desc: 'Korsan koylarına bir yelken mesafesinde, açık deniz macerası.',
  },
  {
    id: 'vienna',
    name: 'Viyana / Orta Avrupa',
    desc: 'Şövalyeler, kaleler ve Kara Orman haydutlarının yakınında.',
  },
  {
    id: 'alexandria',
    name: 'İskenderiye / Nil Deltası',
    desc: 'Baharat yolunun kalbi, çöl savaşçıları ve Doğu Akdeniz filoları.',
  },
  {
    id: 'bandit_balkans',
    name: 'Kara Orman İni (Kanunsuz)',
    desc: 'Doğrudan haydutların arasında başla; kervanları gözle ve kendi yolunu çiz.',
  },
];

export const VETERAN_TEMPLATES: Omit<NamedVeteran, 'id' | 'bond' | 'battles' | 'kills' | 'scars' | 'alive'>[] = [
  {
    name: 'Demirci Hasan',
    epithet: 'Kalkan Kıran',
    unitType: 'shield_infantry',
    personality: 'Sadık, sessiz, kalkan duvarında kaya gibi durur.',
    portrait: { skinColor: '#d4a373', hairColor: '#261c15', hairStyle: 0, beardStyle: 2, headgear: 2, tunicColor: '#7a2f2b' },
  },
  {
    name: 'Kaptan Elena',
    epithet: 'Dalga Avcısı',
    unitType: 'sea_marine',
    personality: 'Keskin gözlü denizci. Rüzgarı ve borda zamanlamasını iyi bilir.',
    portrait: { skinColor: '#e6c09a', hairColor: '#5c3317', hairStyle: 1, beardStyle: 0, headgear: 4, tunicColor: '#265c7a' },
  },
  {
    name: 'Okçu Yusuf',
    epithet: 'Şahin Göz',
    unitType: 'archer',
    personality: 'Tepeden attığı oku şaşmaz, kamp ateşinde türküler söyler.',
    portrait: { skinColor: '#c99768', hairColor: '#1f1814', hairStyle: 2, beardStyle: 1, headgear: 1, tunicColor: '#3d6342' },
  },
  {
    name: 'Kızıl Erik',
    epithet: 'Kuzey Baltası',
    unitType: 'bandit_raider',
    personality: 'Korkusuz akıncı. Ganimet ve iyi bir kavgadan asla kaçmaz.',
    portrait: { skinColor: '#efd0b1', hairColor: '#a63e26', hairStyle: 2, beardStyle: 2, headgear: 0, tunicColor: '#59372a' },
  },
  {
    name: 'Sör Matteo',
    epithet: 'Gümüş Mızrak',
    unitType: 'heavy_cavalry',
    personality: 'Eski bir turnuva şövalyesi. Taktik disipline büyük önem verir.',
    portrait: { skinColor: '#e2ba94', hairColor: '#3d2f24', hairStyle: 0, beardStyle: 3, headgear: 2, tunicColor: '#8f6c28' },
  },
  {
    name: 'Bozkırlı Altay',
    epithet: 'Rüzgar Oku',
    unitType: 'horse_archer',
    personality: 'Eyer üstünde büyümüş. Düşmanı yorup çevirmek onun uzmanlığı.',
    portrait: { skinColor: '#d9ac82', hairColor: '#181512', hairStyle: 2, beardStyle: 3, headgear: 1, tunicColor: '#9c3a2b' },
  },
];

export function createInitialCandidates(): CourtshipCandidate[] {
  return [
    {
      id: 'cand_ayse',
      name: 'Selçuklu Leydi Ayşe',
      title: 'Konya Beyi’nin Kızı',
      factionId: 'anatolia',
      settlementId: 'constantinople',
      trait: 'strategist',
      interest: 20,
      bonusText: 'Konseyde Başkomutan: Tüm birliklere +10% savaş taktiği',
      portrait: { skinColor: '#deb28a', hairColor: '#241913', hairStyle: 1, beardStyle: 0, headgear: 3, tunicColor: '#9e2e2e' },
    },
    {
      id: 'cand_clara',
      name: 'Kontes Clara',
      title: 'Venedik Tersane Varisi',
      factionId: 'venice',
      settlementId: 'venice',
      trait: 'charismatic',
      interest: 20,
      bonusText: 'Konseyde Kâhya: Gemi & Ticaret gelirleri +20%',
      portrait: { skinColor: '#f0cdb0', hairColor: '#b3803c', hairStyle: 1, beardStyle: 0, headgear: 3, tunicColor: '#297a71' },
    },
    {
      id: 'cand_helena',
      name: 'Leydi Adelheid',
      title: 'Viyana Şatosu Hanımı',
      factionId: 'empire',
      settlementId: 'vienna',
      trait: 'merciful',
      interest: 18,
      bonusText: 'Konseyde Diplomat: Krallık ilişkileri & vergi dengesi+',
      portrait: { skinColor: '#f2d2b6', hairColor: '#694426', hairStyle: 1, beardStyle: 0, headgear: 3, tunicColor: '#8c6925' },
    },
    {
      id: 'cand_layla',
      name: 'Emire Leyla',
      title: 'İskenderiye Kervan Sahibi',
      factionId: 'maghreb',
      settlementId: 'alexandria',
      trait: 'cunning',
      interest: 20,
      bonusText: 'Ticaret & Erzak verimliliği +25%',
      portrait: { skinColor: '#c99567', hairColor: '#1a1410', hairStyle: 1, beardStyle: 0, headgear: 3, tunicColor: '#2e6e3e' },
    },
    {
      id: 'cand_katrina',
      name: 'Kızıl Katrina',
      title: 'Korsan Kaptanı',
      factionId: 'pirates',
      settlementId: 'pirate_balearic',
      trait: 'brave',
      interest: 25,
      bonusText: 'Konseyde Kaptan-ı Derya: Donanma hızı ve borda gücü +20%',
      portrait: { skinColor: '#e5bc96', hairColor: '#9e2d22', hairStyle: 1, beardStyle: 0, headgear: 4, tunicColor: '#2e2629' },
    },
    {
      id: 'cand_vera',
      name: 'Orman Kurdu Vera',
      title: 'Kara Orman Gözcüsü',
      factionId: 'bandits',
      settlementId: 'bandit_balkans',
      trait: 'ruthless',
      interest: 25,
      bonusText: 'Pusu hasarı ve yağma geliri +25%',
      portrait: { skinColor: '#e8c4a2', hairColor: '#2e241d', hairStyle: 1, beardStyle: 0, headgear: 1, tunicColor: '#4f2c2c' },
    },
  ];
}

export function randomPortrait(seed: number): PortraitConfig {
  const skins = ['#f0cdb0', '#dfb48c', '#c99567', '#a6744c'];
  const hairs = ['#1c1613', '#4a311c', '#8c5a2b', '#a83c24', '#c9a65b'];
  const tunics = ['#7a2f2b', '#2b557a', '#356642', '#7a5d28', '#4f4840'];
  return {
    skinColor: skins[seed % skins.length],
    hairColor: hairs[(seed * 3) % hairs.length],
    hairStyle: seed % 4,
    beardStyle: (seed * 2) % 4,
    headgear: (seed * 5) % 5,
    tunicColor: tunics[(seed * 7) % tunics.length],
  };
}
