import type {
  ArmySquad,
  BannerConfig,
  BattleConfig,
  CharacterStats,
  FactionId,
  GameEventModal,
  GameState,
  NamedVeteran,
  OriginId,
  PortraitConfig,
  Settlement,
  ShipTypeId,
  TraitId,
  UnitTypeId,
  WorldEntity,
} from './types';
import {
  COMPASS_LABELS,
  createInitialCandidates,
  createInitialFactions,
  createInitialSettlements,
  GOODS,
  ORIGINS,
  randomPortrait,
  SHIP_TYPES,
  TRAITS,
  UNIT_TYPES,
  VETERAN_TEMPLATES,
} from './data';
import {
  findNearestTileOfDomain,
  rebuildPoliticalBorders,
  stepToward,
  type WorldMapData,
} from '../map/worldMap';
import { sfx } from './sound';

const SAVE_KEY = 'demir_ve_deniz_save_v1';

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter}`;
}

export interface NewGameConfig {
  name: string;
  houseName: string;
  origin: OriginId;
  traits: TraitId[];
  startSettlementId: string;
  portrait: PortraitConfig;
  banner: BannerConfig;
}

export function computeCharacterStats(origin: OriginId, traits: TraitId[]): CharacterStats {
  const base: CharacterStats = {
    tactics: 3,
    leadership: 3,
    seamanship: 2,
    diplomacy: 3,
    trade: 3,
    guile: 2,
  };
  const o = ORIGINS.find((x) => x.id === origin);
  if (o) {
    for (const [k, v] of Object.entries(o.stats)) {
      base[k as keyof CharacterStats] += v ?? 0;
    }
  }
  for (const tid of traits) {
    const t = TRAITS.find((x) => x.id === tid);
    if (t) {
      for (const [k, v] of Object.entries(t.stats)) {
        base[k as keyof CharacterStats] += v ?? 0;
      }
    }
  }
  return base;
}

export function createNewGame(cfg: NewGameConfig, map: WorldMapData): GameState {
  const factions = createInitialFactions();
  factions.player.name = `${cfg.houseName} Hanedanı`;
  factions.player.shortName = cfg.houseName;
  factions.player.leaderName = cfg.name;
  factions.player.color = cfg.banner.bgColor;

  const originDef = ORIGINS.find((o) => o.id === cfg.origin);
  if (originDef?.startRelationDelta) {
    for (const [fid, delta] of Object.entries(originDef.startRelationDelta)) {
      factions[fid as FactionId].relation += delta ?? 0;
    }
  }

  const settlements = createInitialSettlements(map);
  const startSet =
    settlements.find((s) => s.id === cfg.startSettlementId) ?? settlements[0];

  const stats = computeCharacterStats(cfg.origin, cfg.traits);

  // Start PENNILESS (0 Dinar!) with a small band of 4 loyal comrades + 1 named childhood veteran
  const starterUnit: UnitTypeId =
    cfg.origin === 'urchin'
      ? 'bandit_raider'
      : cfg.origin === 'shipwright'
        ? 'sea_marine'
        : 'peasant_militia';

  const firstVetTemplate =
    cfg.origin === 'shipwright'
      ? VETERAN_TEMPLATES[1]
      : cfg.origin === 'urchin'
        ? VETERAN_TEMPLATES[3]
        : VETERAN_TEMPLATES[0];

  const firstVeteran: NamedVeteran = {
    ...firstVetTemplate,
    id: nextId('vet'),
    bond: 58,
    battles: 0,
    kills: 0,
    scars: [],
    alive: true,
  };

  const starterSquad: ArmySquad = {
    id: nextId('sq'),
    type: starterUnit,
    count: 4,
    maxCount: 12,
    xp: 0,
    bond: 55,
    morale: 85,
    battlesSurvived: 0,
    veteranId: firstVeteran.id,
  };

  const state: GameState = {
    day: 1,
    season: 'İlkbahar',
    year: 1248,
    speed: 0,
    mapMode: 'political',
    windDir: 2, // East
    windStrength: 2,
    player: {
      name: cfg.name,
      houseName: cfg.houseName,
      origin: cfg.origin,
      traits: cfg.traits,
      stats,
      portrait: cfg.portrait,
      banner: cfg.banner,
      x: startSet.x,
      y: startSet.y,
      targetX: startSet.x,
      targetY: startSet.y,
      domain: 'land',
      dockedPortId: null,
      currentSettlementId: startSet.id,
      gold: 0, // BEŞ PARASIZ BAŞLANGIÇ!
      food: 14,
      water: 10,
      morale: 82,
      renown: 5,
      honor: cfg.origin === 'fallen_knight' ? 15 : 0,
      infamy: cfg.origin === 'urchin' ? 10 : 0,
      hp: 100,
      maxHp: 100,
      role: 'independent',
      allegiance: null,
      mercenaryPay: 0,
      squads: [starterSquad],
      veterans: [firstVeteran],
      ships: [],
      cargo: { grain: 0, timber: 0, iron: 0, silk: 0, spices: 0, wine: 0 },
      family: [],
    },
    factions,
    settlements,
    entities: [],
    candidates: createInitialCandidates(),
    quests: [
      {
        id: nextId('q'),
        title: 'İlk Akçeni Kazan (Beş Parasız)',
        desc: 'Hana girip iş yap, arenada dövüş ya da küçük bir haydut grubunu alt ederek 100 Dinar biriktir.',
        rewardGold: 60,
        rewardRenown: 12,
        progress: 0,
        goal: 100,
        completed: false,
      },
      {
        id: nextId('q'),
        title: 'İlk Gemini Edin & Denize Açıl',
        desc: 'Bir liman şehrinde tersaneden en az bir Kıyı Kayığı al ve Akdeniz sularına yelken aç.',
        rewardGold: 90,
        rewardRenown: 18,
        progress: 0,
        goal: 1,
        completed: false,
      },
      {
        id: nextId('q'),
        title: 'Hanedanını Kur (Evlilik veya Topluluk)',
        desc: 'Bir krallığa paralı asker/derebeyi ol, haydut/korsanlara katıl ya da evlenerek aileni kur.',
        rewardGold: 150,
        rewardRenown: 30,
        progress: 0,
        goal: 1,
        completed: false,
      },
    ],
    logs: [
      {
        id: nextId('log'),
        day: 1,
        text: `${startSet.name} kapılarında beş parasız başladın. ${firstVeteran.name} yanında duruyor.`,
        tone: 'info',
      },
    ],
    battlesWon: 0,
    navalBattlesWon: 0,
    banditRank: 0,
    pirateRank: 0,
    muted: false,
  };

  spawnInitialEntities(state, map);
  rebuildPoliticalBorders(map, state.settlements, getFactionColorMap(state));
  return state;
}

export function getFactionColorMap(state: GameState): Record<FactionId, string> {
  const res = {} as Record<FactionId, string>;
  for (const k of Object.keys(state.factions) as FactionId[]) {
    res[k] = state.factions[k].color;
  }
  return res;
}

export function addLog(state: GameState, text: string, tone: 'info' | 'good' | 'bad' | 'sea' = 'info'): void {
  state.logs.unshift({
    id: nextId('log'),
    day: state.day,
    text,
    tone,
  });
  if (state.logs.length > 40) state.logs.pop();
}

export function getTotalArmySize(state: GameState): number {
  return state.player.squads.reduce((sum, s) => sum + s.count, 0);
}

export function getTotalFleetTroopCap(state: GameState): number {
  return state.player.ships.reduce((sum, s) => sum + SHIP_TYPES[s.type].troopCapacity, 0);
}

export function getTotalCargoUsed(state: GameState): number {
  return Object.values(state.player.cargo).reduce((a, b) => a + b, 0);
}

export function getTotalCargoCap(state: GameState): number {
  const landCap = 12 + getTotalArmySize(state) * 1.2 + state.player.stats.trade * 3;
  const seaCap = state.player.ships.reduce((sum, s) => sum + SHIP_TYPES[s.type].cargoCapacity, 0);
  return state.player.domain === 'sea' ? Math.max(10, seaCap) : Math.round(landCap);
}

export function getAverageBond(state: GameState): number {
  if (state.player.squads.length === 0) return 0;
  const total = state.player.squads.reduce((s, sq) => s + sq.bond, 0);
  return Math.round(total / state.player.squads.length);
}

export function getDailyUpkeep(state: GameState): number {
  const land = state.player.squads.reduce((s, sq) => s + sq.count * UNIT_TYPES[sq.type].upkeep, 0);
  const sea = state.player.ships.reduce((s, sh) => s + SHIP_TYPES[sh.type].upkeep, 0);
  return Math.round((land + sea) * 0.45);
}

export function hasTrait(state: GameState, t: TraitId): boolean {
  return state.player.traits.includes(t);
}

export function spawnInitialEntities(state: GameState, map: WorldMapData): void {
  const kingdoms: FactionId[] = ['anatolia', 'empire', 'franks', 'iberia', 'venice', 'maghreb', 'nordic'];

  // 1. Kingdom lords & caravans on land
  for (const fid of kingdoms) {
    const own = state.settlements.filter((s) => s.factionId === fid);
    if (own.length === 0) continue;
    const home = own[0];
    const dest = own[own.length - 1];
    state.entities.push({
      id: nextId('ent'),
      name: `${state.factions[fid].shortName} Beyi`,
      factionId: fid,
      domain: 'land',
      kind: 'lord',
      x: home.x,
      y: home.y,
      targetX: dest.x,
      targetY: dest.y,
      strength: 28 + Math.floor(Math.random() * 20),
      goldLoot: 140 + Math.floor(Math.random() * 90),
      speed: 0.32,
    });

    // Merchant caravan
    const randDest = state.settlements[Math.floor(Math.random() * state.settlements.length)];
    state.entities.push({
      id: nextId('ent'),
      name: `${state.factions[fid].shortName} Kervanı`,
      factionId: fid,
      domain: 'land',
      kind: 'caravan',
      x: home.x,
      y: home.y,
      targetX: randDest.x,
      targetY: randDest.y,
      strength: 10 + Math.floor(Math.random() * 8),
      goldLoot: 110 + Math.floor(Math.random() * 110),
      speed: 0.28,
    });
  }

  // 2. Minority Bandit bands on land (smaller, lurking near forests/mountains)
  const banditSpawns = state.settlements.filter((s) => s.type === 'bandit_hideout');
  for (let i = 0; i < 6; i++) {
    const base = banditSpawns[i % banditSpawns.length];
    const nearLand = findNearestTileOfDomain(
      map,
      base.x + (Math.random() - 0.5) * 45,
      base.y + (Math.random() - 0.5) * 28,
      true,
      12
    );
    const [bx, by] = nearLand ?? [base.x, base.y];
    state.entities.push({
      id: nextId('ent'),
      name: i < 2 ? 'Çapulcu Çetesi' : 'Kara Orman Haydutları',
      factionId: 'bandits',
      domain: 'land',
      kind: 'bandit',
      x: bx,
      y: by,
      targetX: base.x,
      targetY: base.y,
      strength: i < 2 ? 4 + i * 2 : 9 + Math.floor(Math.random() * 10),
      goldLoot: 45 + i * 18,
      speed: 0.34,
      hostileToPlayer: true,
    });
  }

  // 3. Naval fleets & merchant ships + Minority Pirate ships on sea!
  const ports = state.settlements.filter((s) => s.isCoastal && s.seaX && s.seaY);
  for (let i = 0; i < 5; i++) {
    const p1 = ports[i % ports.length];
    const p2 = ports[(i + 3) % ports.length];
    state.entities.push({
      id: nextId('ent'),
      name: `${state.factions[p1.factionId].shortName} Ticaret Gemisi`,
      factionId: p1.factionId,
      domain: 'sea',
      kind: 'trade_ship',
      x: p1.seaX!,
      y: p1.seaY!,
      targetX: p2.seaX!,
      targetY: p2.seaY!,
      strength: 12,
      ships: ['cog'],
      goldLoot: 150 + Math.floor(Math.random() * 110),
      speed: 0.34,
    });
  }

  const coves = state.settlements.filter((s) => s.type === 'pirate_cove' && s.seaX && s.seaY);
  for (let i = 0; i < 4; i++) {
    const cove = coves[i % coves.length];
    const targetPort = ports[(i * 2 + 1) % ports.length];
    state.entities.push({
      id: nextId('ent'),
      name: i === 0 ? 'Korsan Kayığı' : 'Kızıl Yelken Korsanları',
      factionId: 'pirates',
      domain: 'sea',
      kind: 'pirate',
      x: cove.seaX!,
      y: cove.seaY!,
      targetX: targetPort.seaX!,
      targetY: targetPort.seaY!,
      strength: i === 0 ? 10 : 18 + i * 6,
      ships: i === 0 ? ['skiff'] : ['corsair_xebec'],
      goldLoot: 90 + i * 45,
      speed: 0.42,
      hostileToPlayer: true,
    });
  }
}

export function isEntityHostile(state: GameState, ent: WorldEntity): boolean {
  const fac = state.factions[ent.factionId];
  if (!fac) return false;
  if (state.player.allegiance === ent.factionId) return false;
  if (ent.kind === 'bandit' && state.player.role === 'bandit_member') return false;
  if (ent.kind === 'pirate' && state.player.role === 'pirate_member') return false;
  if (fac.relation <= -25) return true;
  if (state.player.allegiance && fac.atWarWith.includes(state.player.allegiance)) return true;
  return Boolean(ent.hostileToPlayer && fac.relation < 15);
}

export interface SimCallbacks {
  onEncounterEntity: (ent: WorldEntity) => void;
  onArriveSettlement: (s: Settlement) => void;
  onTriggerEvent: (ev: GameEventModal) => void;
  onStateDirty: () => void;
}

let dayAccumulator = 0;

export function tickWorldSimulation(
  state: GameState,
  map: WorldMapData,
  dtSec: number,
  cbs: SimCallbacks
): void {
  if (state.speed === 0) return;

  const mult = state.speed === 2 ? 2.1 : 1.0;
  const dt = Math.min(0.1, dtSec) * mult;
  const p = state.player;

  // 1. Move Player
  const distToTarget = Math.hypot(p.targetX - p.x, p.targetY - p.y);
  if (distToTarget > 0.5) {
    let moveSpeed = 14.0 * dt; // map pixels per sec
    if (p.domain === 'land') {
      const ix = Math.round(p.x);
      const iy = Math.round(p.y);
      const terr = map.terrain[iy * map.width + ix];
      if (terr === 'mountain') moveSpeed *= 0.55;
      else if (terr === 'forest' || terr === 'hills') moveSpeed *= 0.78;
      else if (terr === 'desert') moveSpeed *= 0.82;
      // Cavalry bonus on open ground
      const hasCav = p.squads.some(
        (sq) => sq.type === 'heavy_cavalry' || sq.type === 'horse_archer'
      );
      if (hasCav && (terr === 'plains' || terr === 'steppe')) moveSpeed *= 1.18;
    } else {
      // Naval speed depends on fleet average speed + WIND DIRECTION!
      const avgShipSpeed =
        p.ships.length > 0
          ? p.ships.reduce((s, sh) => s + SHIP_TYPES[sh.type].speed, 0) / p.ships.length
          : 1.0;
      const moveAngle = Math.atan2(p.targetY - p.y, p.targetX - p.x);
      const windAngle = (state.windDir * Math.PI) / 4 - Math.PI / 2;
      const align = Math.cos(moveAngle - windAngle); // +1 with wind, -1 against wind
      const allRow = p.ships.every((sh) => SHIP_TYPES[sh.type].ignoresWind);
      const windFactor = allRow ? 1 + Math.max(0, align) * 0.18 : 1 + align * 0.25 * (state.windStrength / 2);
      const seaSkill = 1 + p.stats.seamanship * 0.03;
      moveSpeed = 17.0 * dt * avgShipSpeed * Math.max(0.55, windFactor) * seaSkill;
    }

    const step = stepToward(map, p.x, p.y, p.targetX, p.targetY, moveSpeed, p.domain);
    p.x = step.x;
    p.y = step.y;
    p.currentSettlementId = null;

    if (step.arrived || step.blocked) {
      p.targetX = p.x;
      p.targetY = p.y;
    }

    // Check arrival at a settlement / port
    for (const s of state.settlements) {
      const checkX = p.domain === 'sea' && s.isCoastal && s.seaX ? s.seaX : s.x;
      const checkY = p.domain === 'sea' && s.isCoastal && s.seaY ? s.seaY : s.y;
      const d = Math.hypot(p.x - checkX, p.y - checkY);
      const targetD = Math.hypot(p.targetX - checkX, p.targetY - checkY);
      if (d < 3.4 && targetD < 4.5 && (p.domain === 'land' || s.isCoastal)) {
        p.targetX = p.x;
        p.targetY = p.y;
        p.currentSettlementId = s.id;
        state.speed = 0;
        cbs.onArriveSettlement(s);
        return;
      }
    }
  }

  // 2. Move AI Entities & check encounters
  for (const ent of state.entities) {
    const hostile = isEntityHostile(state, ent);
    const distToPlayer = Math.hypot(ent.x - p.x, ent.y - p.y);

    // If hostile & nearby in same domain & stronger, chase player slightly
    if (
      hostile &&
      ent.domain === p.domain &&
      distToPlayer < 16 &&
      !p.currentSettlementId &&
      ent.strength > getTotalArmySize(state) * 0.7
    ) {
      ent.targetX = p.x;
      ent.targetY = p.y;
    }

    const entStep = stepToward(map, ent.x, ent.y, ent.targetX, ent.targetY, ent.speed * 22 * dt, ent.domain);
    ent.x = entStep.x;
    ent.y = entStep.y;

    if (entStep.arrived || entStep.blocked) {
      // Pick new patrol destination
      if (ent.domain === 'sea') {
        const ports = state.settlements.filter((s) => s.isCoastal && s.seaX && s.seaY);
        const nextP = ports[Math.floor(Math.random() * ports.length)];
        ent.targetX = nextP.seaX!;
        ent.targetY = nextP.seaY!;
      } else {
        const nextS = state.settlements[Math.floor(Math.random() * state.settlements.length)];
        ent.targetX = nextS.x;
        ent.targetY = nextS.y;
      }
    }

    // Contact encounter with player!
    if (ent.domain === p.domain && !p.currentSettlementId && distToPlayer < 3.0) {
      state.speed = 0;
      p.targetX = p.x;
      p.targetY = p.y;
      cbs.onEncounterEntity(ent);
      return;
    }
  }

  // 3. Advance campaign days
  dayAccumulator += dt;
  if (dayAccumulator >= 1.8) {
    dayAccumulator = 0;
    advanceDay(state, map, cbs);
  }
}

function advanceDay(state: GameState, map: WorldMapData, cbs: SimCallbacks): void {
  state.day += 1;
  const seasons: GameState['season'][] = ['İlkbahar', 'Yaz', 'Sonbahar', 'Kış'];
  const seasonIdx = Math.floor(((state.day - 1) % 120) / 30);
  state.season = seasons[seasonIdx];
  state.year = 1248 + Math.floor((state.day - 1) / 120);

  const p = state.player;

  // Dynamic wind shift every 3 days
  if (state.day % 3 === 0) {
    state.windDir = (state.windDir + (Math.random() > 0.5 ? 1 : 7)) % 8;
    state.windStrength = 1 + Math.floor(Math.random() * 3);
  }

  // Food & Naval Water consumption
  const armySize = getTotalArmySize(state);
  const foodNeed = Math.max(1, Math.ceil(armySize / 7));
  if (p.food >= foodNeed) {
    p.food -= foodNeed;
    p.morale = Math.min(100, p.morale + 1);
  } else {
    p.food = 0;
    p.morale = Math.max(10, p.morale - 6);
    for (const sq of p.squads) {
      sq.bond = Math.max(0, sq.bond - 3);
    }
    addLog(state, 'Erzak tükendi! Askerler aç ve moral düşüyor.', 'bad');
  }

  if (p.domain === 'sea') {
    const waterNeed = Math.max(1, p.ships.length);
    if (p.water >= waterNeed) {
      p.water -= waterNeed;
    } else {
      p.water = 0;
      p.morale = Math.max(10, p.morale - 7);
      addLog(state, 'Gemilerde tatlı su bitti! Bir limana yanaşmalısın.', 'bad');
    }
  }

  // Weekly payroll, fief taxes, mercenary pay, recruit refill
  if (state.day % 7 === 0) {
    const upkeep = getDailyUpkeep(state) * 3;
    const fiefIncome = state.settlements
      .filter((s) => s.playerOwned)
      .reduce((sum, s) => {
        const rate = s.taxRate === 'high' ? 1.4 : s.taxRate === 'low' ? 0.7 : 1.0;
        return sum + Math.round(s.prosperity * 1.1 * rate);
      }, 0);
    const stewardBonus = p.family.some((f) => f.councilRole === 'steward') ? 1.2 : 1.0;
    const totalIncome = Math.round((fiefIncome + p.mercenaryPay) * stewardBonus);

    const net = totalIncome - upkeep;
    if (p.gold + net >= 0) {
      p.gold += net;
      if (totalIncome > 0) {
        addLog(state, `Haftalık bilanço: +${totalIncome} gelir, -${upkeep} maaş.`, net >= 0 ? 'good' : 'info');
      }
    } else {
      p.gold = 0;
      p.morale = Math.max(15, p.morale - 8);
      for (const sq of p.squads) sq.bond = Math.max(0, sq.bond - 4);
      addLog(state, 'Haftalık asker maaşları ödenemedi! Moral ve bağ düştü.', 'bad');
    }

    // Refill settlement recruits
    for (const s of state.settlements) {
      s.recruitsAvailable = Math.min(18, s.recruitsAvailable + 2);
    }

    // Family growth & childbirth chance if married!
    const spouse = p.family.find((f) => f.relation === 'spouse');
    if (spouse && p.family.length < 4 && Math.random() < 0.12) {
      const childNames = ['Kaan', 'Defne', 'Alparslan', 'Lina', 'Baran', 'Ege', 'Selin'];
      const cname = childNames[Math.floor(Math.random() * childNames.length)];
      const inheritedTrait = Math.random() > 0.5 ? spouse.trait : p.traits[0] ?? 'brave';
      p.family.push({
        id: nextId('fam'),
        name: `${cname} ${p.houseName}`,
        relation: 'child',
        age: 1,
        trait: inheritedTrait,
        affection: 90,
        factionOrigin: 'player',
        bonusText: 'Hanedan Varisi (Büyüdükçe konseye katılabilir)',
        portrait: randomPortrait(state.day + p.family.length * 17),
      });
      addLog(state, `Müjde! ${spouse.name} ile bir çocuğunuz oldu: ${cname}!`, 'good');
    }
  }

  // Age family yearly
  if (state.day % 120 === 0) {
    for (const fm of p.family) fm.age += 1;
  }

  // Occasional dynamic geopolitical war / peace + campfire soldier bond event!
  if (state.day % 11 === 0 && !p.currentSettlementId && p.squads.length > 0) {
    triggerDynamicEvent(state, cbs);
  }

  // Keep outlaw population alive (minority factions respawn small bands)
  const banditCount = state.entities.filter((e) => e.kind === 'bandit').length;
  if (banditCount < 4) {
    const hideout = state.settlements.find((s) => s.type === 'bandit_hideout');
    if (hideout) {
      state.entities.push({
        id: nextId('ent'),
        name: 'Kara Orman Haydutları',
        factionId: 'bandits',
        domain: 'land',
        kind: 'bandit',
        x: hideout.x,
        y: hideout.y,
        targetX: state.settlements[0].x,
        targetY: state.settlements[0].y,
        strength: 7 + Math.floor(Math.random() * 10),
        goldLoot: 55 + Math.floor(Math.random() * 45),
        speed: 0.34,
        hostileToPlayer: true,
      });
    }
  }

  const pirateCount = state.entities.filter((e) => e.kind === 'pirate').length;
  if (pirateCount < 3) {
    const cove = state.settlements.find((s) => s.type === 'pirate_cove' && s.seaX && s.seaY);
    if (cove) {
      state.entities.push({
        id: nextId('ent'),
        name: 'Kızıl Yelken Korsanları',
        factionId: 'pirates',
        domain: 'sea',
        kind: 'pirate',
        x: cove.seaX!,
        y: cove.seaY!,
        targetX: cove.seaX! + 15,
        targetY: cove.seaY!,
        strength: 14 + Math.floor(Math.random() * 10),
        ships: ['corsair_xebec'],
        goldLoot: 120 + Math.floor(Math.random() * 80),
        speed: 0.42,
        hostileToPlayer: true,
      });
    }
  }

  checkQuestProgress(state);
  saveGame(state);
  cbs.onStateDirty();
  void map;
}

export function checkQuestProgress(state: GameState): void {
  const p = state.player;
  for (const q of state.quests) {
    if (q.completed) continue;
    if (q.title.includes('İlk Akçeni')) {
      q.progress = Math.max(q.progress, p.gold);
    } else if (q.title.includes('İlk Gemini')) {
      q.progress = p.ships.length > 0 && p.domain === 'sea' ? 1 : p.ships.length > 0 ? 0.5 : 0;
    } else if (q.title.includes('Hanedanını Kur')) {
      if (p.family.length > 0 || p.role !== 'independent') {
        q.progress = 1;
      }
    }

    if (q.progress >= q.goal) {
      q.completed = true;
      p.gold += q.rewardGold;
      p.renown += q.rewardRenown;
      sfx.coin();
      addLog(state, `Görev tamamlandı: ${q.title} (+${q.rewardGold} Dinar, +${q.rewardRenown} Şöhret)`, 'good');
    }
  }
}

function triggerDynamicEvent(state: GameState, cbs: SimCallbacks): void {
  const p = state.player;
  const vet = p.veterans.find((v) => v.alive);
  const roll = Math.random();

  if (roll < 0.45 && vet) {
    // Campfire / Army Bond event!
    state.speed = 0;
    cbs.onTriggerEvent({
      title: `Kamp Ateşi: ${vet.name}`,
      subtitle: 'Ordu Bağı & Moral Olayı',
      body: `Gece molasında ${vet.name} ("${vet.epithet}") ateşin başına oturup askerlerin sesini sana iletiyor: "Komutan, son yürüyüşler ağır geçti ama yanındayız. Bu gece ekstra erzak paylaşıp eski savaş hikayelerini konuşalım mı, yoksa sabah erkenden talime mi kalkalım?"`,
      choices: [
        {
          label: 'Erzakı paylaş ve ateş başında askerlerle sohbet et (-4 Erzak)',
          hint: 'Tüm askerlerin Bağı +10, Moral +12',
          tone: 'primary',
          action: () => {
            p.food = Math.max(0, p.food - 4);
            p.morale = Math.min(100, p.morale + 12);
            vet.bond = Math.min(100, vet.bond + 12);
            for (const sq of p.squads) sq.bond = Math.min(100, sq.bond + 10);
            addLog(state, `Ateş başında ${vet.name} ve askerlerle güçlü bir bağ kurdun.`, 'good');
          },
        },
        {
          label: 'Sert disiplin: Sabaha kadar taktik talim yaptır',
          hint: 'Tüm birlikler +25 TP, Moral -4',
          action: () => {
            p.morale = Math.max(20, p.morale - 4);
            for (const sq of p.squads) sq.xp += 25;
            addLog(state, 'Gece talimi orduyu keskinleştirdi (+25 TP).', 'info');
          },
        },
        {
          label: 'Ganimetten küçük bir kese dağıt (-25 Dinar)',
          hint: 'Gazi Bağı +15, Ordu Bağı +8',
          action: () => {
            if (p.gold >= 25) {
              p.gold -= 25;
              vet.bond = Math.min(100, vet.bond + 15);
              for (const sq of p.squads) sq.bond = Math.min(100, sq.bond + 8);
              addLog(state, 'Askerlere bahşiş dağıttın; sadakatleri arttı.', 'good');
            } else {
              addLog(state, 'Yeterli dinarın yoktu, sadece cesaret verici bir konuşma yaptın.', 'info');
              p.morale = Math.min(100, p.morale + 4);
            }
          },
        },
      ],
    });
  } else if (roll < 0.78) {
    // Geopolitical war or truce news
    const kingdoms: FactionId[] = ['anatolia', 'empire', 'franks', 'iberia', 'venice', 'maghreb', 'nordic'];
    const a = kingdoms[Math.floor(Math.random() * kingdoms.length)];
    const b = kingdoms[Math.floor(Math.random() * kingdoms.length)];
    if (a !== b) {
      const fa = state.factions[a];
      const fb = state.factions[b];
      if (fa.atWarWith.includes(b)) {
        fa.atWarWith = fa.atWarWith.filter((x) => x !== b);
        fb.atWarWith = fb.atWarWith.filter((x) => x !== a);
        addLog(state, `Politika: ${fa.shortName} ile ${fb.shortName} barış antlaşması imzaladı.`, 'info');
      } else {
        fa.atWarWith.push(b);
        fb.atWarWith.push(a);
        addLog(state, `Savaş İlanı! ${fa.shortName} ile ${fb.shortName} savaşa tutuştu!`, 'bad');
      }
    }
  } else if (p.domain === 'sea') {
    state.speed = 0;
    cbs.onTriggerEvent({
      title: 'Açık Denizde Rüzgar Değişimi',
      subtitle: `Rüzgar: ${COMPASS_LABELS[state.windDir]}`,
      body: 'Gözcü direğinden bir enkaz ve yüzen baharat sandıkları görüldü, fakat ufukta Kızıl Yelken korsanlarının gölgesi seçiliyor.',
      choices: [
        {
          label: 'Hızlıca sandıkları topla (+2 Baharat, riskli)',
          hint: 'Korsan ilişkisi -5 veya ganimet',
          tone: 'sea',
          action: () => {
            p.cargo.spices += 2;
            p.renown += 4;
            addLog(state, 'Denizden 2 sandık değerli baharat kurtardın!', 'sea');
          },
        },
        {
          label: 'Yelkenleri şişir ve güvenli rotada kal',
          hint: 'Mürettebat morali +5',
          action: () => {
            p.morale = Math.min(100, p.morale + 5);
            addLog(state, 'Temkinli manevrayla filoyu tehlikeden uzak tuttun.', 'sea');
          },
        },
      ],
    });
  }
}

export function embarkAtPort(state: GameState, port: Settlement): string | null {
  const p = state.player;
  if (!port.isCoastal || port.seaX === undefined || port.seaY === undefined) {
    return 'Bu yerleşim bir liman değil!';
  }
  if (p.ships.length === 0) {
    return 'Denize açılmak için önce tersaneden bir gemi almalısın.';
  }
  const armyCount = getTotalArmySize(state);
  const cap = getTotalFleetTroopCap(state);
  if (armyCount > cap) {
    return `Filo taşıma kapasitesi yetersiz (${armyCount}/${cap} asker). Daha fazla gemi al veya orduyu küçült.`;
  }
  p.domain = 'sea';
  p.x = port.seaX;
  p.y = port.seaY;
  p.targetX = port.seaX;
  p.targetY = port.seaY;
  p.dockedPortId = null;
  p.currentSettlementId = null;
  p.water = Math.max(p.water, 18);
  sfx.wave();
  addLog(state, `${port.name} limanından demir aldın ve denize açıldın!`, 'sea');
  checkQuestProgress(state);
  return null;
}

export function disembarkAtPort(state: GameState, port: Settlement): void {
  const p = state.player;
  p.domain = 'land';
  p.x = port.x;
  p.y = port.y;
  p.targetX = port.x;
  p.targetY = port.y;
  p.dockedPortId = port.id;
  p.currentSettlementId = port.id;
  sfx.click();
  addLog(state, `${port.name} limanına demirledin ve karaya çıktın.`, 'info');
}

export function buildEncounterBattleConfig(state: GameState, ent: WorldEntity, map: WorldMapData): BattleConfig {
  const ix = Math.round(state.player.x);
  const iy = Math.round(state.player.y);
  const terr = map.terrain[iy * map.width + ix] ?? 'plains';

  if (ent.domain === 'sea') {
    const enemyShips = (ent.ships ?? ['skiff']).map((st, idx) => ({
      type: st,
      name: `${ent.name} #${idx + 1}`,
      crew: Math.min(SHIP_TYPES[st].crewCapacity, Math.max(10, ent.strength)),
    }));
    if (ent.strength > 24 && enemyShips.length < 2) {
      enemyShips.push({ type: 'galley', name: `${ent.name} Eskort`, crew: 22 });
    }
    return {
      domain: 'sea',
      title: `Deniz Savaşı: ${ent.name}`,
      terrain: 'coastal_sea',
      enemyName: ent.name,
      enemyFactionId: ent.factionId,
      enemyShips,
      goldReward: ent.goldLoot,
      renownReward: Math.round(ent.strength * 0.8),
      targetEntityId: ent.id,
      windDir: state.windDir,
    };
  }

  // Land squads
  const enemySquads: { type: UnitTypeId; count: number; name?: string }[] = [];
  if (ent.kind === 'bandit') {
    const c1 = Math.max(2, Math.round(ent.strength * 0.6));
    const c2 = Math.max(1, ent.strength - c1);
    enemySquads.push({ type: 'bandit_raider', count: c1, name: 'Haydut Akıncılar' });
    enemySquads.push({ type: 'archer', count: c2, name: 'Orman Okçuları' });
  } else if (ent.kind === 'caravan') {
    enemySquads.push({ type: 'shield_infantry', count: Math.max(3, Math.round(ent.strength * 0.6)), name: 'Kervan Muhafızı' });
    enemySquads.push({ type: 'archer', count: Math.max(2, Math.round(ent.strength * 0.4)), name: 'Kervan Okçusu' });
  } else {
    const mainUnit: UnitTypeId =
      ent.factionId === 'anatolia' || ent.factionId === 'maghreb'
        ? 'horse_archer'
        : ent.factionId === 'empire' || ent.factionId === 'franks'
          ? 'heavy_cavalry'
          : 'shield_infantry';
    enemySquads.push({ type: 'shield_infantry', count: Math.round(ent.strength * 0.4) });
    enemySquads.push({ type: 'archer', count: Math.round(ent.strength * 0.3) });
    enemySquads.push({ type: mainUnit, count: Math.max(2, Math.round(ent.strength * 0.3)) });
  }

  return {
    domain: 'land',
    title: `Meydan Savaşı: ${ent.name}`,
    terrain: terr,
    enemyName: ent.name,
    enemyFactionId: ent.factionId,
    enemySquads,
    goldReward: ent.goldLoot,
    renownReward: Math.round(ent.strength * 0.9),
    targetEntityId: ent.id,
    windDir: state.windDir,
  };
}

export function addSquadTroops(state: GameState, type: UnitTypeId, amount: number): void {
  const existing = state.player.squads.find((s) => s.type === type && s.count < s.maxCount);
  if (existing) {
    existing.count = Math.min(existing.maxCount, existing.count + amount);
  } else {
    state.player.squads.push({
      id: nextId('sq'),
      type,
      count: amount,
      maxCount: 16,
      xp: 0,
      bond: hasTrait(state, 'charismatic') ? 55 : 42,
      morale: Math.max(65, state.player.morale),
      battlesSurvived: 0,
    });
  }
}

export function addPlayerShip(state: GameState, type: ShipTypeId, customName?: string): void {
  const def = SHIP_TYPES[type];
  const shipNames = ['Kızıl Martı', 'Demir Dalga', 'Akdeniz Şahini', 'Rüzgar Kılıcı', 'Kara Yıldız', 'Altın Kadırga'];
  const name = customName ?? shipNames[state.player.ships.length % shipNames.length];
  state.player.ships.push({
    id: nextId('ship'),
    name,
    type,
    hull: def.maxHull,
    maxHull: def.maxHull,
    crew: Math.round(def.crewCapacity * 0.75),
    maxCrew: def.crewCapacity,
    bond: 50,
    battles: 0,
  });
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as GameState;
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}

export { GOODS };
