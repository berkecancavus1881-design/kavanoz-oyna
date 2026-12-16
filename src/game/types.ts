export type TerrainType =
  | 'deep_sea'
  | 'coastal_sea'
  | 'plains'
  | 'forest'
  | 'hills'
  | 'mountain'
  | 'desert'
  | 'steppe';

export type MapMode = 'political' | 'terrain' | 'naval';

export type FactionId =
  | 'anatolia'
  | 'empire'
  | 'franks'
  | 'iberia'
  | 'venice'
  | 'maghreb'
  | 'nordic'
  | 'bandits'
  | 'pirates'
  | 'player';

export type FactionKind = 'kingdom' | 'minority_bandit' | 'minority_pirate' | 'player';

export type SettlementType =
  | 'capital'
  | 'city'
  | 'castle'
  | 'port'
  | 'village'
  | 'bandit_hideout'
  | 'pirate_cove';

export type OriginId = 'peasant' | 'shipwright' | 'fallen_knight' | 'urchin' | 'merchant_clerk';

export type TraitId =
  | 'merciful'
  | 'ruthless'
  | 'strategist'
  | 'charismatic'
  | 'brave'
  | 'cunning';

export type SigilId = 'wolf' | 'eagle' | 'anchor' | 'sword' | 'lion' | 'crescent' | 'skull';

export type UnitTypeId =
  | 'peasant_militia'
  | 'shield_infantry'
  | 'pikeman'
  | 'archer'
  | 'heavy_cavalry'
  | 'horse_archer'
  | 'bandit_raider'
  | 'sea_marine';

export type ShipTypeId = 'skiff' | 'galley' | 'cog' | 'caravel' | 'corsair_xebec';

export type GoodId = 'grain' | 'timber' | 'iron' | 'silk' | 'spices' | 'wine';

export type DiplomaticRole =
  | 'independent'
  | 'mercenary'
  | 'vassal'
  | 'bandit_member'
  | 'pirate_member'
  | 'monarch';

export interface OriginDef {
  id: OriginId;
  name: string;
  desc: string;
  bonusText: string;
  stats: Partial<CharacterStats>;
  startFactionBias?: FactionId;
  startRelationDelta?: Partial<Record<FactionId, number>>;
}

export interface TraitDef {
  id: TraitId;
  name: string;
  desc: string;
  bonusText: string;
  incompatibleWith?: TraitId;
  stats: Partial<CharacterStats>;
}

export interface CharacterStats {
  tactics: number;     // Savaş Taktiği
  leadership: number;  // Liderlik & Ordu Bağı
  seamanship: number;  // Denizcilik
  diplomacy: number;   // Politika & İkna
  trade: number;       // Ticaret & Lojistik
  guile: number;       // Kurnazlık & Pusu
}

export interface PortraitConfig {
  skinColor: string;
  hairColor: string;
  hairStyle: number;   // 0..3
  beardStyle: number;  // 0..3
  headgear: number;    // 0..4 (none, hood, helm, crown, bandana)
  tunicColor: string;
}

export interface BannerConfig {
  bgColor: string;
  fgColor: string;
  sigil: SigilId;
}

export interface UnitTypeDef {
  id: UnitTypeId;
  name: string;
  role: 'infantry' | 'anti_cav' | 'ranged' | 'cavalry' | 'raider' | 'marine';
  cost: number;
  upkeep: number;
  hp: number;
  atk: number;
  def: number;
  move: number;
  range: number;
  upgradeTo?: UnitTypeId;
  upgradeCost?: number;
  desc: string;
  color: string;
}

export interface ShipTypeDef {
  id: ShipTypeId;
  name: string;
  cost: number;
  upkeep: number;
  maxHull: number;
  crewCapacity: number;
  troopCapacity: number;
  cargoCapacity: number;
  speed: number;
  ramPower: number;
  volleyPower: number;
  ignoresWind: boolean;
  desc: string;
}

export interface ArmySquad {
  id: string;
  type: UnitTypeId;
  count: number;
  maxCount: number;
  xp: number;
  bond: number;      // 0..100 soldier bond with player
  morale: number;    // 0..100
  battlesSurvived: number;
  veteranId?: string;
}

export interface NamedVeteran {
  id: string;
  name: string;
  epithet: string;
  unitType: UnitTypeId;
  bond: number;          // 0..100
  battles: number;
  kills: number;
  scars: string[];
  personality: string;
  alive: boolean;
  councilRole?: 'steward' | 'admiral' | 'marshal' | 'diplomat';
  portrait: PortraitConfig;
}

export interface PlayerShip {
  id: string;
  name: string;
  type: ShipTypeId;
  hull: number;
  maxHull: number;
  crew: number;
  maxCrew: number;
  bond: number; // crew loyalty
  battles: number;
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: 'spouse' | 'child' | 'sibling';
  age: number;
  trait: TraitId;
  affection: number; // 0..100
  factionOrigin: FactionId;
  bonusText: string;
  councilRole?: 'steward' | 'admiral' | 'marshal' | 'diplomat';
  portrait: PortraitConfig;
}

export interface CourtshipCandidate {
  id: string;
  name: string;
  title: string;
  factionId: FactionId;
  settlementId: string;
  trait: TraitId;
  interest: number; // 0..100, >=70 can marry
  bonusText: string;
  portrait: PortraitConfig;
  married?: boolean;
}

export interface Faction {
  id: FactionId;
  name: string;
  shortName: string;
  kind: FactionKind;
  color: string;
  borderColor: string;
  leaderName: string;
  desc: string;
  specialty: string;
  relation: number; // -100..100 with player
  atWarWith: FactionId[];
  power: number;
}

export interface Settlement {
  id: string;
  name: string;
  type: SettlementType;
  factionId: FactionId;
  x: number; // map pixel x (0..MAP_W-1)
  y: number; // map pixel y (0..MAP_H-1)
  isCoastal: boolean;
  seaX?: number; // nearest navigable water tile for port embark/disembark
  seaY?: number;
  prosperity: number; // 1..100
  garrison: number;
  recruitsAvailable: number;
  specialtyUnit: UnitTypeId;
  marketPrices: Record<GoodId, number>;
  playerOwned?: boolean;
  taxRate?: 'low' | 'normal' | 'high';
}

export interface WorldEntity {
  id: string;
  name: string;
  factionId: FactionId;
  domain: 'land' | 'sea';
  kind: 'lord' | 'caravan' | 'bandit' | 'pirate' | 'patrol_fleet' | 'trade_ship';
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  strength: number;
  ships?: ShipTypeId[];
  goldLoot: number;
  speed: number;
  hostileToPlayer?: boolean;
}

export interface Quest {
  id: string;
  title: string;
  desc: string;
  rewardGold: number;
  rewardRenown: number;
  factionId?: FactionId;
  targetSettlementId?: string;
  targetEntityKind?: 'bandit' | 'pirate';
  progress: number;
  goal: number;
  completed: boolean;
}

export interface LogMessage {
  id: string;
  day: number;
  text: string;
  tone: 'info' | 'good' | 'bad' | 'sea';
}

export interface GameEventModal {
  title: string;
  subtitle?: string;
  body: string;
  choices: {
    label: string;
    hint?: string;
    tone?: 'default' | 'primary' | 'danger' | 'sea';
    action: () => void;
  }[];
}

export interface PlayerState {
  name: string;
  houseName: string;
  origin: OriginId;
  traits: TraitId[];
  stats: CharacterStats;
  portrait: PortraitConfig;
  banner: BannerConfig;

  x: number;
  y: number;
  targetX: number;
  targetY: number;
  domain: 'land' | 'sea';
  dockedPortId: string | null; // where ships are anchored if player is on land
  currentSettlementId: string | null;

  gold: number;
  food: number;
  water: number; // naval supplies
  morale: number;
  renown: number;
  honor: number;
  infamy: number;
  hp: number;
  maxHp: number;

  role: DiplomaticRole;
  allegiance: FactionId | null;
  mercenaryPay: number;

  squads: ArmySquad[];
  veterans: NamedVeteran[];
  ships: PlayerShip[];
  cargo: Record<GoodId, number>;
  family: FamilyMember[];
}

export interface GameState {
  day: number;
  season: 'İlkbahar' | 'Yaz' | 'Sonbahar' | 'Kış';
  year: number;
  speed: 0 | 1 | 2;
  mapMode: MapMode;
  windDir: number; // 0..7 compass index (N, NE, E, SE, S, SW, W, NW)
  windStrength: number; // 1..3
  player: PlayerState;
  factions: Record<FactionId, Faction>;
  settlements: Settlement[];
  entities: WorldEntity[];
  candidates: CourtshipCandidate[];
  quests: Quest[];
  logs: LogMessage[];
  battlesWon: number;
  navalBattlesWon: number;
  banditRank: number;
  pirateRank: number;
  muted: boolean;
}

export interface BattleConfig {
  domain: 'land' | 'sea';
  title: string;
  terrain: TerrainType;
  enemyName: string;
  enemyFactionId: FactionId;
  enemySquads?: { type: UnitTypeId; count: number; name?: string }[];
  enemyShips?: { type: ShipTypeId; name: string; crew: number }[];
  goldReward: number;
  renownReward: number;
  isArena?: boolean;
  isSiege?: boolean;
  targetSettlementId?: string;
  targetEntityId?: string;
  windDir: number;
}
