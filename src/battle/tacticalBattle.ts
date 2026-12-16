import type {
  BattleConfig,
  GameState,
  ShipTypeId,
  UnitTypeId,
} from '../game/types';
import { COMPASS_ARROWS, COMPASS_LABELS, SHIP_TYPES, UNIT_TYPES } from '../game/data';
import { drawPixelShip, drawPixelUnit } from '../game/pixelArt';
import { addPlayerShip, hasTrait } from '../game/worldSim';
import { sfx } from '../game/sound';

type HexTerrain = 'plains' | 'hill' | 'forest' | 'river' | 'desert' | 'sea' | 'reef' | 'fog';

interface BattleActor {
  id: string;
  team: 'player' | 'enemy';
  name: string;
  q: number;
  r: number;
  startQ: number;
  startR: number;
  movedThisTurn: boolean;
  actedThisTurn: boolean;
  movedHexes: number;
  shieldWall: boolean;
  routed: boolean;
  // Land fields
  unitType?: UnitTypeId;
  count: number;
  maxCount: number;
  squadId?: string;
  veteranId?: string;
  veteranName?: string;
  bondBonus: number;
  // Sea fields
  shipType?: ShipTypeId;
  shipId?: string;
  hull: number;
  maxHull: number;
  crew: number;
  maxCrew: number;
  captured?: boolean;
  // Shared
  hp: number;
  maxHp: number;
  morale: number;
  color: string;
  hitFlash: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Projectile {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: number;
  color: string;
}

export interface BattleResult {
  victory: boolean;
  retreated: boolean;
  goldEarned: number;
  renownEarned: number;
  capturedShips: ShipTypeId[];
  casualtiesText: string;
  fallenVeterans: string[];
  promotedNote: string;
}

const COLS = 10;
const ROWS = 6;
const HEX_R = 34;

// Offset coordinates (odd-r horizontal layout) helpers
function hexToPixel(q: number, r: number): [number, number] {
  const w = Math.sqrt(3) * HEX_R;
  const h = HEX_R * 1.5;
  const x = 68 + q * w + (r % 2 === 1 ? w / 2 : 0);
  const y = 60 + r * h;
  return [x, y];
}

function oddrToCube(q: number, r: number): [number, number, number] {
  const x = q - Math.floor((r - (r & 1)) / 2);
  const z = r;
  const y = -x - z;
  return [x, y, z];
}

function hexDist(q1: number, r1: number, q2: number, r2: number): number {
  const [x1, y1, z1] = oddrToCube(q1, r1);
  const [x2, y2, z2] = oddrToCube(q2, r2);
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2), Math.abs(z1 - z2));
}

function getNeighbors(q: number, r: number): [number, number][] {
  const even = r % 2 === 0;
  const dirs = even
    ? [
        [1, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
        [0, 1],
        [-1, 1],
      ]
    : [
        [1, 0],
        [-1, 0],
        [1, -1],
        [0, -1],
        [1, 1],
        [0, 1],
      ];
  return dirs
    .map(([dq, dr]) => [q + dq, r + dr] as [number, number])
    .filter(([nq, nr]) => nq >= 0 && nq < COLS && nr >= 0 && nr < ROWS);
}

export class TacticalBattleController {
  private overlay: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private grid: HexTerrain[][] = [];
  private actors: BattleActor[] = [];
  private selectedId: string | null = null;
  private activeAction: 'move_attack' | 'ram' | 'volley' | 'board' = 'move_attack';
  private turn = 1;
  private phase: 'player' | 'enemy' | 'ended' = 'player';
  private rallyCooldown = 0;
  private hoverHex: [number, number] | null = null;
  private logs: string[] = [];
  private floats: FloatingText[] = [];
  private projectiles: Projectile[] = [];
  private rafId = 0;
  private destroyed = false;
  private capturedShips: ShipTypeId[] = [];

  constructor(
    private state: GameState,
    private config: BattleConfig,
    private onComplete: (result: BattleResult) => void
  ) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'battle-overlay';
    this.buildGrid();
    this.spawnActors();
    this.mountDOM();
    this.canvas = this.overlay.querySelector('#battle-canvas') as HTMLCanvasElement;
    this.canvas.width = 720;
    this.canvas.height = 420;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Battle canvas 2D unavailable');
    this.ctx = ctx;

    this.bindCanvasEvents();
    this.selectFirstReadyPlayer();
    this.addBattleLog(
      config.domain === 'sea'
        ? `Deniz savaşı başladı! Rüzgar: ${COMPASS_LABELS[config.windDir]}. Mahmuz, Yaylım veya Rampa/Borda emirlerini kullan!`
        : `Taktik meydan savaşı başladı! Tepe, orman ve yandan kuşatma bonuslarını akıllıca kullan!`
    );
    sfx.horn();
    this.refreshUI();
    this.loop();
  }

  private buildGrid(): void {
    this.grid = [];
    for (let r = 0; r < ROWS; r++) {
      const row: HexTerrain[] = [];
      for (let q = 0; q < COLS; q++) {
        if (this.config.domain === 'sea') {
          const rng = Math.random();
          if (q >= 3 && q <= 6 && rng < 0.11) row.push('reef');
          else if (q >= 2 && q <= 7 && rng < 0.22) row.push('fog');
          else row.push('sea');
        } else {
          const base: HexTerrain = this.config.terrain === 'desert' ? 'desert' : 'plains';
          const rng = Math.random();
          if (q >= 2 && q <= 7 && rng < 0.14) row.push('hill');
          else if (q >= 2 && q <= 7 && rng < 0.28 && this.config.terrain !== 'desert') row.push('forest');
          else if (q === 5 && r >= 1 && r <= 4 && rng < 0.45 && this.config.terrain !== 'desert') row.push('river');
          else row.push(base);
        }
      }
      this.grid.push(row);
    }
  }

  private spawnActors(): void {
    const p = this.state.player;
    const enemyColor = this.state.factions[this.config.enemyFactionId]?.color ?? '#9b2c2c';
    const playerColor = p.banner.bgColor;

    if (this.config.domain === 'sea') {
      // Player ships on left side
      p.ships.slice(0, 5).forEach((sh, i) => {
        const def = SHIP_TYPES[sh.type];
        const r = Math.min(ROWS - 1, 1 + i);
        const q = 1;
        this.grid[r][q] = 'sea';
        this.actors.push({
          id: `ps_${sh.id}`,
          team: 'player',
          name: `${sh.name} (${def.name})`,
          q,
          r,
          startQ: q,
          startR: r,
          movedThisTurn: false,
          actedThisTurn: false,
          movedHexes: 0,
          shieldWall: false,
          routed: false,
          shipType: sh.type,
          shipId: sh.id,
          count: sh.crew,
          maxCount: sh.maxCrew,
          hull: sh.hull,
          maxHull: sh.maxHull,
          crew: sh.crew,
          maxCrew: sh.maxCrew,
          hp: sh.hull,
          maxHp: sh.maxHull,
          morale: Math.max(60, p.morale),
          bondBonus: 1 + sh.bond / 350,
          color: playerColor,
          hitFlash: 0,
        });
      });

      // Enemy ships on right side
      (this.config.enemyShips ?? [{ type: 'skiff', name: 'Düşman Teknesi', crew: 12 }]).forEach((es, i) => {
        const def = SHIP_TYPES[es.type];
        const r = Math.min(ROWS - 1, 1 + i);
        const q = COLS - 2;
        this.grid[r][q] = 'sea';
        this.actors.push({
          id: `es_${i}`,
          team: 'enemy',
          name: `${es.name}`,
          q,
          r,
          startQ: q,
          startR: r,
          movedThisTurn: false,
          actedThisTurn: false,
          movedHexes: 0,
          shieldWall: false,
          routed: false,
          shipType: es.type,
          count: es.crew,
          maxCount: def.crewCapacity,
          hull: def.maxHull,
          maxHull: def.maxHull,
          crew: es.crew,
          maxCrew: def.crewCapacity,
          hp: def.maxHull,
          maxHp: def.maxHull,
          morale: 80,
          bondBonus: 1,
          color: enemyColor,
          hitFlash: 0,
        });
      });
      return;
    }

    // LAND BATTLE ACTORS
    if (this.config.isArena) {
      // 1v1 / 2v2 arena duel so penniless player can always fight even with few troops!
      const heroHp = 75 + p.stats.tactics * 6;
      this.actors.push({
        id: 'p_hero',
        team: 'player',
        name: `${p.name} (Arena)`,
        q: 1,
        r: 2,
        startQ: 1,
        startR: 2,
        movedThisTurn: false,
        actedThisTurn: false,
        movedHexes: 0,
        shieldWall: false,
        routed: false,
        unitType: 'shield_infantry',
        count: 1,
        maxCount: 1,
        hp: heroHp,
        maxHp: heroHp,
        hull: 0,
        maxHull: 0,
        crew: 0,
        maxCrew: 0,
        morale: 100,
        bondBonus: 1.1,
        color: playerColor,
        hitFlash: 0,
      });
      this.actors.push({
        id: 'e_champ',
        team: 'enemy',
        name: 'Arena Şampiyonu',
        q: COLS - 2,
        r: 3,
        startQ: COLS - 2,
        startR: 3,
        movedThisTurn: false,
        actedThisTurn: false,
        movedHexes: 0,
        shieldWall: false,
        routed: false,
        unitType: 'bandit_raider',
        count: 1,
        maxCount: 1,
        hp: 64,
        maxHp: 64,
        hull: 0,
        maxHull: 0,
        crew: 0,
        maxCrew: 0,
        morale: 90,
        bondBonus: 1,
        color: enemyColor,
        hitFlash: 0,
      });
      return;
    }

    const playerSquads = p.squads.filter((s) => s.count > 0).slice(0, 6);
    playerSquads.forEach((sq, i) => {
      const def = UNIT_TYPES[sq.type];
      const r = i % ROWS;
      const q = i < 4 ? 1 : 2;
      const vet = p.veterans.find((v) => v.id === sq.veteranId && v.alive);
      const maxHp = def.hp * sq.count;
      this.actors.push({
        id: `pq_${sq.id}`,
        team: 'player',
        name: vet ? `★ ${vet.name} (${def.name})` : def.name,
        q,
        r,
        startQ: q,
        startR: r,
        movedThisTurn: false,
        actedThisTurn: false,
        movedHexes: 0,
        shieldWall: false,
        routed: false,
        unitType: sq.type,
        count: sq.count,
        maxCount: sq.count,
        squadId: sq.id,
        veteranId: vet?.id,
        veteranName: vet?.name,
        bondBonus: 1 + sq.bond / 320 + (vet ? 0.12 : 0),
        hp: maxHp,
        maxHp,
        hull: 0,
        maxHull: 0,
        crew: 0,
        maxCrew: 0,
        morale: Math.max(55, sq.morale),
        color: playerColor,
        hitFlash: 0,
      });
    });

    (this.config.enemySquads ?? [{ type: 'bandit_raider', count: 4 }]).forEach((es, i) => {
      const def = UNIT_TYPES[es.type];
      const r = i % ROWS;
      const q = COLS - 2 - (i >= 4 ? 1 : 0);
      const maxHp = def.hp * es.count;
      this.actors.push({
        id: `eq_${i}`,
        team: 'enemy',
        name: es.name ?? def.name,
        q,
        r,
        startQ: q,
        startR: r,
        movedThisTurn: false,
        actedThisTurn: false,
        movedHexes: 0,
        shieldWall: false,
        routed: false,
        unitType: es.type,
        count: es.count,
        maxCount: es.count,
        bondBonus: 1,
        hp: maxHp,
        maxHp,
        hull: 0,
        maxHull: 0,
        crew: 0,
        maxCrew: 0,
        morale: 78,
        color: enemyColor,
        hitFlash: 0,
      });
    });
  }

  private mountDOM(): void {
    this.overlay.innerHTML = `
      <div class="battle-top">
        <div>
          <strong style="color: var(--text-gold); font-size: 16px;">⚔ ${this.config.title}</strong>
          <span class="tag" style="margin-left: 8px;" id="b-turn-badge">Tur 1 • Senin Sıran</span>
          ${
            this.config.domain === 'sea'
              ? `<span class="tag tag-sea" style="margin-left: 6px;">Rüzgar: ${COMPASS_ARROWS[this.config.windDir]} ${COMPASS_LABELS[this.config.windDir]}</span>`
              : `<span class="tag" style="margin-left: 6px;">Sıra Tabanlı Altıgen Taktik</span>`
          }
        </div>
        <div style="display:flex; gap:8px;">
          <button class="px-btn px-btn-sm" id="b-rally-btn">🎺 Moral Borusu</button>
          <button class="px-btn px-btn-danger px-btn-sm" id="b-retreat-btn">🏳 Geri Çekil</button>
        </div>
      </div>
      <div class="battle-main">
        <div class="battle-canvas-wrap">
          <canvas id="battle-canvas"></canvas>
        </div>
        <aside class="battle-sidebar">
          <div class="px-card" id="b-selected-info">
            <div style="color:var(--text-gold); font-weight:700;">Birlik Seç</div>
            <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">Sol taraftaki birliğine tıkla, mavi altıgenlere hareket et veya kırmızı hedeflere saldır.</div>
          </div>
          <div class="px-card" id="b-hover-tip" style="font-size:12px; color:var(--text-muted);">
            İpucu: Tepe (+25% okçu), Orman (-30% ok hasarı), Yandan Kuşatma (+35% hasar).
          </div>
          <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase; letter-spacing:0.5px;">Savaş Günlüğü</div>
          <div class="battle-log" id="b-log"></div>
        </aside>
      </div>
      <div class="battle-bottom">
        <div class="unit-actions" id="b-unit-actions"></div>
        <div style="display:flex; gap:8px; align-items:center;">
          <span style="font-size:12px; color:var(--text-muted);" id="b-hint"></span>
          <button class="px-btn px-btn-primary" id="b-end-turn-btn">Turu Bitir ⏭</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.overlay);

    this.overlay.querySelector('#b-end-turn-btn')?.addEventListener('click', () => {
      if (this.phase === 'player') this.runEnemyTurn();
    });
    this.overlay.querySelector('#b-rally-btn')?.addEventListener('click', () => {
      this.triggerCommanderRally();
    });
    this.overlay.querySelector('#b-retreat-btn')?.addEventListener('click', () => {
      if (this.phase === 'ended') return;
      this.finishBattle(false, true);
    });
  }

  private getSelected(): BattleActor | null {
    return this.actors.find((a) => a.id === this.selectedId && a.hp > 0 && !a.routed) ?? null;
  }

  private selectFirstReadyPlayer(): void {
    const next = this.actors.find(
      (a) => a.team === 'player' && a.hp > 0 && !a.routed && (!a.movedThisTurn || !a.actedThisTurn)
    );
    this.selectedId = next?.id ?? null;
    this.activeAction = 'move_attack';
  }

  private getMoveRange(actor: BattleActor): number {
    if (this.config.domain === 'sea' && actor.shipType) {
      const def = SHIP_TYPES[actor.shipType];
      const base = def.speed >= 1.4 ? 3 : 2;
      const windBonus = !def.ignoresWind && this.config.windDir === 2 ? 1 : 0;
      return base + windBonus;
    }
    if (actor.unitType) {
      return UNIT_TYPES[actor.unitType].move;
    }
    return 2;
  }

  private getAttackRange(actor: BattleActor): number {
    if (this.config.domain === 'sea') {
      if (this.activeAction === 'volley') return 3;
      return 1; // ram & board require adjacency
    }
    return actor.unitType ? UNIT_TYPES[actor.unitType].range : 1;
  }

  private getReachableHexes(actor: BattleActor): Set<string> {
    const out = new Set<string>();
    if (actor.movedThisTurn) return out;
    const maxSteps = this.getMoveRange(actor);
    const visited = new Map<string, number>();
    const queue: [number, number, number][] = [[actor.q, actor.r, 0]];
    visited.set(`${actor.q},${actor.r}`, 0);

    while (queue.length > 0) {
      const [cq, cr, dist] = queue.shift()!;
      if (dist >= maxSteps) continue;
      for (const [nq, nr] of getNeighbors(cq, cr)) {
        const terr = this.grid[nr][nq];
        if (terr === 'reef') continue;
        const occupied = this.actors.some((a) => a.hp > 0 && !a.routed && a.q === nq && a.r === nr);
        if (occupied) continue;
        const stepCost =
          terr === 'river' || (terr === 'forest' && actor.unitType === 'heavy_cavalry') ? 2 : 1;
        const nd = dist + stepCost;
        if (nd <= maxSteps) {
          const key = `${nq},${nr}`;
          if (!visited.has(key) || visited.get(key)! > nd) {
            visited.set(key, nd);
            out.add(key);
            queue.push([nq, nr, nd]);
          }
        }
      }
    }
    return out;
  }

  private getAttackableActors(actor: BattleActor): BattleActor[] {
    if (actor.actedThisTurn) return [];
    const range = this.getAttackRange(actor);
    return this.actors.filter(
      (target) =>
        target.team !== actor.team &&
        target.hp > 0 &&
        !target.routed &&
        hexDist(actor.q, actor.r, target.q, target.r) <= range
    );
  }

  private bindCanvasEvents(): void {
    const getHexAtEvent = (ev: MouseEvent): [number, number] | null => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = ((ev.clientX - rect.left) / rect.width) * this.canvas.width;
      const sy = ((ev.clientY - rect.top) / rect.height) * this.canvas.height;
      let best: [number, number] | null = null;
      let bestD = HEX_R * 0.95;
      for (let r = 0; r < ROWS; r++) {
        for (let q = 0; q < COLS; q++) {
          const [hx, hy] = hexToPixel(q, r);
          const d = Math.hypot(sx - hx, sy - hy);
          if (d < bestD) {
            bestD = d;
            best = [q, r];
          }
        }
      }
      return best;
    };

    this.canvas.addEventListener('mousemove', (ev) => {
      this.hoverHex = getHexAtEvent(ev);
      this.updateHoverTip();
    });

    this.canvas.addEventListener('click', (ev) => {
      if (this.phase !== 'player') return;
      const hex = getHexAtEvent(ev);
      if (!hex) return;
      const [q, r] = hex;

      // Clicked own unit -> select it
      const clickedOwn = this.actors.find(
        (a) => a.team === 'player' && a.hp > 0 && !a.routed && a.q === q && a.r === r
      );
      if (clickedOwn) {
        this.selectedId = clickedOwn.id;
        this.activeAction = this.config.domain === 'sea' ? 'volley' : 'move_attack';
        sfx.click();
        this.refreshUI();
        return;
      }

      const sel = this.getSelected();
      if (!sel || sel.team !== 'player') return;

      // Clicked enemy in attack range -> attack!
      const clickedEnemy = this.actors.find(
        (a) => a.team === 'enemy' && a.hp > 0 && !a.routed && a.q === q && a.r === r
      );
      if (clickedEnemy && !sel.actedThisTurn) {
        const dist = hexDist(sel.q, sel.r, clickedEnemy.q, clickedEnemy.r);
        if (dist <= this.getAttackRange(sel)) {
          this.performAttack(sel, clickedEnemy);
          this.checkVictoryOrDefeat();
          this.refreshUI();
          return;
        }
      }

      // Clicked reachable empty hex -> move!
      const reach = this.getReachableHexes(sel);
      if (reach.has(`${q},${r}`)) {
        sel.movedHexes = hexDist(sel.q, sel.r, q, r);
        sel.q = q;
        sel.r = r;
        sel.movedThisTurn = true;
        sel.shieldWall = false;
        sfx.click();
        this.refreshUI();
      }
    });
  }

  private performAttack(attacker: BattleActor, defender: BattleActor): void {
    attacker.actedThisTurn = true;
    const [ax, ay] = hexToPixel(attacker.q, attacker.r);
    const [dx, dy] = hexToPixel(defender.q, defender.r);
    const dist = hexDist(attacker.q, attacker.r, defender.q, defender.r);

    // NAVAL COMBAT RESOLUTION
    if (this.config.domain === 'sea' && attacker.shipType && defender.shipType) {
      const aDef = SHIP_TYPES[attacker.shipType];
      const mode =
        attacker.team === 'player'
          ? this.activeAction
          : dist === 1
            ? aDef.ramPower > aDef.volleyPower
              ? 'ram'
              : 'board'
            : 'volley';

      if (mode === 'board' && dist === 1) {
        // BOARDING ACTION! Crew vs Crew -> can CAPTURE enemy ship!
        sfx.sword();
        const marineBonus =
          attacker.team === 'player'
            ? 1 + this.state.player.stats.seamanship * 0.05 + (hasTrait(this.state, 'brave') ? 0.15 : 0)
            : 1;
        const crewDmg = Math.round((8 + attacker.crew * 0.42) * marineBonus);
        const counterDmg = Math.round(defender.crew * 0.22);
        defender.crew = Math.max(0, defender.crew - crewDmg);
        attacker.crew = Math.max(2, attacker.crew - counterDmg);
        defender.morale = Math.max(0, defender.morale - 22);
        defender.hitFlash = 1;

        this.spawnFloat(dx, dy - 14, `BORDA! -${crewDmg} Mürettebat`, '#70c8ff');
        if (defender.crew <= 3 || defender.morale <= 15) {
          // SHIP CAPTURED INTACT!
          defender.hp = 0;
          defender.captured = true;
          if (attacker.team === 'player' && defender.shipType) {
            this.capturedShips.push(defender.shipType);
            this.addBattleLog(`⚓ ${attacker.name}, ${defender.name} gemisine rampa edip ELE GEÇİRDİ!`);
            this.spawnFloat(dx, dy - 28, 'GEMİ ELE GEÇİRİLDİ!', '#f3d177');
            sfx.victory();
          } else {
            this.addBattleLog(`${attacker.name}, ${defender.name} güvertesini ele geçirdi!`);
          }
        } else {
          this.addBattleLog(`⚔ Borda çatışması: ${attacker.name} → ${defender.name} (-${crewDmg} mürettebat).`);
        }
        return;
      }

      if (mode === 'ram' && dist === 1) {
        sfx.ram();
        const ramDmg = Math.round(
          aDef.ramPower * (1 + attacker.movedHexes * 0.25) * attacker.bondBonus
        );
        defender.hull = Math.max(0, defender.hull - ramDmg);
        defender.hp = defender.hull;
        defender.morale = Math.max(0, defender.morale - 18);
        defender.hitFlash = 1;
        this.spawnFloat(dx, dy - 16, `MAHMUZ! -${ramDmg}`, '#ff944d');
        this.addBattleLog(`💥 ${attacker.name} mahmuzla ${defender.name} gövdesini deldi (-${ramDmg})!`);
        return;
      }

      // Volley fire
      sfx.arrow();
      this.projectiles.push({ x1: ax, y1: ay, x2: dx, y2: dy, t: 0, color: '#ffae42' });
      const fogPenalty = this.grid[defender.r][defender.q] === 'fog' ? 0.75 : 1.0;
      const dmg = Math.round(aDef.volleyPower * fogPenalty * attacker.bondBonus * (0.9 + Math.random() * 0.25));
      defender.hull = Math.max(0, defender.hull - dmg);
      defender.hp = defender.hull;
      defender.crew = Math.max(1, defender.crew - Math.round(dmg * 0.25));
      defender.morale = Math.max(0, defender.morale - 10);
      defender.hitFlash = 1;
      this.spawnFloat(dx, dy - 14, `-${dmg} Gövde`, '#f5cc6c');
      this.addBattleLog(`🔥 ${attacker.name} ateş oku yaylımı: ${defender.name} (-${dmg} gövde).`);
      return;
    }

    // LAND TACTICAL COMBAT RESOLUTION
    if (!attacker.unitType || !defender.unitType) return;
    const aDef = UNIT_TYPES[attacker.unitType];
    const dDef = UNIT_TYPES[defender.unitType];
    const aTerr = this.grid[attacker.r][attacker.q];
    const dTerr = this.grid[defender.r][defender.q];

    const isRanged = dist > 1;
    if (isRanged) {
      sfx.arrow();
      this.projectiles.push({ x1: ax, y1: ay, x2: dx, y2: dy, t: 0, color: '#f2e6c9' });
    } else {
      sfx.sword();
    }

    // Logical tactical multipliers!
    let mult = attacker.bondBonus;
    const tags: string[] = [];

    // 1. Tactics stat & Strategist trait
    if (attacker.team === 'player') {
      mult *= 1 + this.state.player.stats.tactics * 0.03;
    }

    // 2. High ground / Hill advantage
    if (aTerr === 'hill') {
      mult *= 1.25;
      tags.push('Tepe +25%');
    }
    if (dTerr === 'hill') {
      mult *= 0.85;
    }

    // 3. Forest vs Ranged / Cavalry
    if (isRanged && dTerr === 'forest') {
      mult *= 0.7;
      tags.push('Orman Siperi');
    }

    // 4. River penalty for defender
    if (dTerr === 'river') {
      mult *= 1.25;
      tags.push('Nehir Geçişi +25%');
    }

    // 5. Cavalry Charge!
    if (
      !isRanged &&
      attacker.unitType === 'heavy_cavalry' &&
      attacker.movedHexes >= 2 &&
      dTerr !== 'forest'
    ) {
      if (defender.unitType === 'pikeman') {
        mult *= 0.55;
        tags.push('Mızrak Duvarına Çarptı!');
      } else {
        mult *= 1.45;
        tags.push('Süvari Hücumu +45%');
      }
    }

    // 6. Pikeman vs Cavalry counter!
    if (attacker.unitType === 'pikeman' && (defender.unitType === 'heavy_cavalry' || defender.unitType === 'horse_archer')) {
      mult *= 1.6;
      tags.push('Anti-Süvari +60%');
    }

    // 7. Flanking (another friendly unit adjacent to target)
    const flankers = this.actors.filter(
      (f) =>
        f.team === attacker.team &&
        f.id !== attacker.id &&
        f.hp > 0 &&
        !f.routed &&
        hexDist(f.q, f.r, defender.q, defender.r) === 1
    );
    if (!isRanged && flankers.length > 0) {
      const stratBonus = attacker.team === 'player' && hasTrait(this.state, 'strategist') ? 1.5 : 1.35;
      mult *= stratBonus;
      tags.push('Kuşatma!');
    }

    // 8. Shield Wall defense
    if (defender.shieldWall) {
      mult *= isRanged ? 0.45 : 0.58;
      tags.push('Kalkan Duvarı');
    }

    const rawPower = Math.max(1, attacker.count) * aDef.atk;
    const defenseMit = 1 - Math.min(0.45, dDef.def * 0.02);
    const dmg = Math.max(6, Math.round(rawPower * defenseMit * mult * (0.9 + Math.random() * 0.2)));

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.count = defender.hp > 0 ? Math.max(1, Math.ceil((defender.hp / defender.maxHp) * defender.maxCount)) : 0;
    defender.hitFlash = 1;

    // Morale shock
    let moraleHit = Math.round((dmg / Math.max(1, defender.maxHp)) * 45) + (flankers.length > 0 ? 12 : 0);
    if (attacker.team === 'player' && hasTrait(this.state, 'ruthless')) moraleHit = Math.round(moraleHit * 1.25);
    defender.morale = Math.max(0, defender.morale - moraleHit);

    const tagStr = tags.length > 0 ? ` [${tags[0]}]` : '';
    this.spawnFloat(dx, dy - 16, `-${dmg}${tagStr}`, attacker.team === 'player' ? '#f3d177' : '#ff6b6b');
    this.addBattleLog(`${attacker.name} → ${defender.name}: -${dmg} hasar${tagStr}.`);

    // Check routing!
    if (defender.hp > 0 && defender.morale <= 12) {
      defender.routed = true;
      this.spawnFloat(dx, dy - 30, 'BOZGUN!', '#ff5c5c');
      this.addBattleLog(`🏳 ${defender.name} morali kırıldı ve savaş alanından kaçtı!`);
    } else if (defender.hp <= 0) {
      this.addBattleLog(`💀 ${defender.name} tamamen saf dışı kaldı!`);
      // Record veteran kill
      if (attacker.veteranId) {
        const v = this.state.player.veterans.find((x) => x.id === attacker.veteranId);
        if (v) v.kills += 1;
      }
    }
  }

  private triggerCommanderRally(): void {
    if (this.phase !== 'player' || this.rallyCooldown > 0) return;
    this.rallyCooldown = 2;
    const boost = 16 + this.state.player.stats.leadership * 2 + (hasTrait(this.state, 'brave') ? 10 : 0);
    for (const a of this.actors) {
      if (a.team === 'player' && a.hp > 0 && !a.routed) {
        a.morale = Math.min(100, a.morale + boost);
        const [x, y] = hexToPixel(a.q, a.r);
        this.spawnFloat(x, y - 16, `+${boost} Moral!`, '#7be396');
      }
    }
    sfx.horn();
    this.addBattleLog(`🎺 Komutan boruyu çaldı! Tüm birlikler +${boost} moral kazandı.`);
    this.refreshUI();
  }

  private runEnemyTurn(): void {
    this.phase = 'enemy';
    this.refreshUI();

    const enemies = this.actors.filter((a) => a.team === 'enemy' && a.hp > 0 && !a.routed);
    for (const e of enemies) {
      e.movedThisTurn = false;
      e.actedThisTurn = false;
      e.movedHexes = 0;
      e.shieldWall = false;
    }

    let idx = 0;
    const stepAI = () => {
      if (this.destroyed || this.phase === 'ended') return;
      if (idx >= enemies.length) {
        this.startNextPlayerTurn();
        return;
      }
      const enemy = enemies[idx++];
      if (enemy.hp <= 0 || enemy.routed) {
        stepAI();
        return;
      }

      const targets = this.actors.filter((a) => a.team === 'player' && a.hp > 0 && !a.routed);
      if (targets.length === 0) {
        this.checkVictoryOrDefeat();
        return;
      }

      // Pick closest / weakest target
      targets.sort((a, b) => hexDist(enemy.q, enemy.r, a.q, a.r) - hexDist(enemy.q, enemy.r, b.q, b.r));
      const target = targets[0];
      const range =
        this.config.domain === 'sea' ? 3 : enemy.unitType ? UNIT_TYPES[enemy.unitType].range : 1;

      if (hexDist(enemy.q, enemy.r, target.q, target.r) > range) {
        const reach = this.getReachableHexes(enemy);
        let bestHex: [number, number] | null = null;
        let bestScore = Infinity;
        for (const key of reach) {
          const [hq, hr] = key.split(',').map(Number);
          let score = hexDist(hq, hr, target.q, target.r);
          if (this.grid[hr][hq] === 'hill') score -= 0.4;
          if (score < bestScore) {
            bestScore = score;
            bestHex = [hq, hr];
          }
        }
        if (bestHex) {
          enemy.movedHexes = hexDist(enemy.q, enemy.r, bestHex[0], bestHex[1]);
          enemy.q = bestHex[0];
          enemy.r = bestHex[1];
          enemy.movedThisTurn = true;
        }
      }

      if (hexDist(enemy.q, enemy.r, target.q, target.r) <= range) {
        this.performAttack(enemy, target);
        this.checkVictoryOrDefeat();
      }

      this.refreshUI();
      setTimeout(stepAI, 280);
    };

    setTimeout(stepAI, 260);
  }

  private startNextPlayerTurn(): void {
    if (this.phase === 'ended') return;
    this.turn += 1;
    this.phase = 'player';
    if (this.rallyCooldown > 0) this.rallyCooldown -= 1;

    for (const a of this.actors) {
      if (a.team === 'player' && a.hp > 0 && !a.routed) {
        a.movedThisTurn = false;
        a.actedThisTurn = false;
        a.movedHexes = 0;
        a.shieldWall = false;
      }
    }
    this.selectFirstReadyPlayer();
    this.refreshUI();
  }

  private checkVictoryOrDefeat(): void {
    const alivePlayers = this.actors.filter((a) => a.team === 'player' && a.hp > 0 && !a.routed);
    const aliveEnemies = this.actors.filter((a) => a.team === 'enemy' && a.hp > 0 && !a.routed);
    if (aliveEnemies.length === 0) {
      this.finishBattle(true, false);
    } else if (alivePlayers.length === 0) {
      this.finishBattle(false, false);
    }
  }

  private finishBattle(victory: boolean, retreated: boolean): void {
    if (this.phase === 'ended') return;
    this.phase = 'ended';

    const p = this.state.player;
    const fallenVeterans: string[] = [];
    let lostTotal = 0;
    let promotedNote = '';

    if (!this.config.isArena) {
      if (this.config.domain === 'land') {
        for (const a of this.actors.filter((x) => x.team === 'player' && x.squadId)) {
          const sq = p.squads.find((s) => s.id === a.squadId);
          if (!sq) continue;
          const remaining = a.routed ? Math.max(1, Math.round(a.count * 0.7)) : a.count;
          const lost = Math.max(0, sq.count - remaining);
          lostTotal += lost;
          sq.count = remaining;

          if (victory && remaining > 0) {
            sq.xp += 32;
            sq.battlesSurvived += 1;
            const bondGain = hasTrait(this.state, 'merciful') || hasTrait(this.state, 'charismatic') ? 10 : 7;
            sq.bond = Math.min(100, sq.bond + bondGain);
            if (sq.xp >= 60 && UNIT_TYPES[sq.type].upgradeTo) {
              promotedNote = `${UNIT_TYPES[sq.type].name} birliğin terfiye hazır!`;
            }
          }

          if (a.veteranId) {
            const vet = p.veterans.find((v) => v.id === a.veteranId);
            if (vet) {
              if (remaining <= 0 && !retreated) {
                vet.alive = false;
                fallenVeterans.push(`${vet.name} ("${vet.epithet}")`);
              } else if (victory) {
                vet.battles += 1;
                vet.bond = Math.min(100, vet.bond + 9);
                if (lost > 0 && vet.scars.length < 3) {
                  vet.scars.push(`${this.config.title} Yarası`);
                }
              }
            }
          }
        }
        p.squads = p.squads.filter((s) => s.count > 0);
        // Never leave player completely stuck with 0 soldiers after defeat: keep 2 wounded loyalists
        if (p.squads.length === 0) {
          p.squads.push({
            id: `sq_rec_${Date.now()}`,
            type: 'peasant_militia',
            count: 2,
            maxCount: 12,
            xp: 0,
            bond: 45,
            morale: 55,
            battlesSurvived: 0,
          });
        }
      } else {
        // Naval aftermath: sync hull & crew, add captured ships!
        for (const a of this.actors.filter((x) => x.team === 'player' && x.shipId)) {
          const sh = p.ships.find((s) => s.id === a.shipId);
          if (!sh) continue;
          sh.hull = Math.max(12, a.hull);
          sh.crew = Math.max(4, a.crew);
          if (victory) {
            sh.battles += 1;
            sh.bond = Math.min(100, sh.bond + 8);
          }
        }
        for (const capType of this.capturedShips) {
          addPlayerShip(this.state, capType, `Ganimet ${SHIP_TYPES[capType].name}`);
        }
      }
    }

    const goldEarned = victory ? this.config.goldReward : 0;
    const renownEarned = victory ? this.config.renownReward : 0;

    if (victory) {
      p.gold += goldEarned;
      p.renown += renownEarned;
      if (this.config.domain === 'sea') this.state.navalBattlesWon += 1;
      else this.state.battlesWon += 1;
      sfx.victory();
    } else {
      p.morale = Math.max(20, p.morale - 15);
      sfx.defeat();
    }

    const result: BattleResult = {
      victory,
      retreated,
      goldEarned,
      renownEarned,
      capturedShips: this.capturedShips,
      casualtiesText:
        this.config.domain === 'sea'
          ? `Filo hasarı kaydedildi.${this.capturedShips.length > 0 ? ` ${this.capturedShips.length} düşman gemisi ELE GEÇİRİLDİ!` : ''}`
          : lostTotal > 0
            ? `${lostTotal} asker kaybedildi.`
            : 'Kayıpsız zafer!',
      fallenVeterans,
      promotedNote,
    };

    this.showEndModal(result);
  }

  private showEndModal(result: BattleResult): void {
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style.zIndex = '95';
    modal.innerHTML = `
      <div class="px-panel event-modal">
        <div class="drawer-header">
          <h2>${result.victory ? '🏆 ZAFER!' : result.retreated ? '🏳 GERİ ÇEKİLDİN' : '💀 YENİLGİ'}</h2>
        </div>
        <div class="event-body">
          <p style="margin-top:0;">${
            result.victory
              ? `${this.config.enemyName} karşısında taktik üstünlüğünle galip geldin!`
              : result.retreated
                ? 'Birliklerini düzenli şekilde geri çektin; başka bir gün tekrar savaşabilirsin.'
                : 'Ordun ağır yara aldı ama hayatta kaldın. Yaralarını sarıp yeniden ayağa kalk.'
          }</p>
          <div class="px-card" style="display:flex; flex-direction:column; gap:6px; font-size:13px;">
            <div>💰 Ganimet: <strong class="val-gold">+${result.goldEarned} Dinar</strong> &nbsp;|&nbsp; ★ Şöhret: <strong>+${result.renownEarned}</strong></div>
            <div>⚔ Durum: ${result.casualtiesText}</div>
            ${result.promotedNote ? `<div style="color:var(--text-emerald);">⬆ ${result.promotedNote}</div>` : ''}
            ${
              result.fallenVeterans.length > 0
                ? `<div style="color:var(--text-crimson);">🕯 Şehit Gaziler: ${result.fallenVeterans.join(', ')} — Ordu yasta.</div>`
                : ''
            }
          </div>
        </div>
        <div class="event-choices">
          <button class="px-btn px-btn-primary" id="b-continue-btn">Haritaya Dön</button>
        </div>
      </div>
    `;
    this.overlay.appendChild(modal);
    modal.querySelector('#b-continue-btn')?.addEventListener('click', () => {
      this.destroy();
      this.onComplete(result);
    });
  }

  private addBattleLog(text: string): void {
    this.logs.unshift(text);
    if (this.logs.length > 24) this.logs.pop();
  }

  private spawnFloat(x: number, y: number, text: string, color: string): void {
    this.floats.push({ x, y, text, color, life: 1.3 });
  }

  private updateHoverTip(): void {
    const el = this.overlay.querySelector('#b-hover-tip');
    if (!el || !this.hoverHex) return;
    const [q, r] = this.hoverHex;
    const t = this.grid[r][q];
    const names: Record<HexTerrain, string> = {
      plains: 'Ova — Süvari hücumu için ideal (+45%).',
      hill: 'Tepe — Okçulara +25% hasar, savunmaya +15%.',
      forest: 'Orman — Ok hasarını -30% azaltır, süvariyi yavaşlatır.',
      river: 'Nehir — Geçiş yavaş, savunmasız (+25% alınan hasar).',
      desert: 'Çöl — Açık manevra alanı.',
      sea: 'Açık Deniz — Rüzgar yönü yelkenli hızını etkiler.',
      reef: 'Kayalık Resif — Gemiler geçemez!',
      fog: 'Deniz Sisi — Yaylım hasarını -25% düşürür.',
    };
    const occ = this.actors.find((a) => a.hp > 0 && !a.routed && a.q === q && a.r === r);
    el.innerHTML = occ
      ? `<strong style="color:${occ.team === 'player' ? 'var(--text-emerald)' : 'var(--text-crimson)'}">${occ.name}</strong><br>${
          this.config.domain === 'sea'
            ? `Gövde: ${occ.hull}/${occ.maxHull} | Mürettebat: ${occ.crew}/${occ.maxCrew}`
            : `Asker: ${occ.count}/${occ.maxCount} | Moral: ${occ.morale}%`
        }<br><span style="opacity:0.85">${names[t]}</span>`
      : names[t];
  }

  private refreshUI(): void {
    const badge = this.overlay.querySelector('#b-turn-badge');
    if (badge) {
      badge.textContent = `Tur ${this.turn} • ${this.phase === 'player' ? 'Senin Sıran' : 'Düşman Hamlesi...'}`;
    }

    const rallyBtn = this.overlay.querySelector('#b-rally-btn') as HTMLButtonElement | null;
    if (rallyBtn) {
      rallyBtn.disabled = this.phase !== 'player' || this.rallyCooldown > 0;
      rallyBtn.textContent =
        this.rallyCooldown > 0 ? `🎺 Moral Borusu (${this.rallyCooldown}t)` : '🎺 Moral Borusu';
    }

    const sel = this.getSelected();
    const info = this.overlay.querySelector('#b-selected-info');
    const actBar = this.overlay.querySelector('#b-unit-actions');
    const hint = this.overlay.querySelector('#b-hint');

    if (info && actBar && hint) {
      if (!sel) {
        info.innerHTML = `<div style="color:var(--text-gold);font-weight:700;">Seçili Birlik Yok</div><div style="font-size:12px;color:var(--text-muted);margin-top:4px;">Hamle yapabilecek birliklerine tıkla veya Turu Bitir.</div>`;
        actBar.innerHTML = '';
        hint.textContent = 'Tüm birlikler oynadıysa Turu Bitir.';
      } else if (this.config.domain === 'sea' && sel.shipType) {
        const def = SHIP_TYPES[sel.shipType];
        info.innerHTML = `
          <div style="color:var(--text-sea);font-weight:700;">⚓ ${sel.name}</div>
          <div style="font-size:12px;margin-top:4px;">Gövde: <strong>${sel.hull}/${sel.maxHull}</strong> • Mürettebat: <strong>${sel.crew}/${sel.maxCrew}</strong></div>
          <div style="font-size:12px;color:var(--text-muted);">Mahmuz: ${def.ramPower} | Yaylım: ${def.volleyPower} | Moral: ${sel.morale}%</div>
        `;
        actBar.innerHTML = `
          <button class="px-btn px-btn-sm ${this.activeAction === 'volley' ? 'px-btn-primary' : ''}" data-act="volley" ${sel.actedThisTurn ? 'disabled' : ''}>🔥 Yaylım (3 Menzil)</button>
          <button class="px-btn px-btn-sm ${this.activeAction === 'ram' ? 'px-btn-danger' : ''}" data-act="ram" ${sel.actedThisTurn ? 'disabled' : ''}>💥 Mahmuzla (Yan)</button>
          <button class="px-btn px-btn-sm ${this.activeAction === 'board' ? 'px-btn-sea' : ''}" data-act="board" ${sel.actedThisTurn ? 'disabled' : ''}>🏴‍☠️ Rampa/Borda Et (Ele Geçir)</button>
          <button class="px-btn px-btn-sm" data-act="patch" ${sel.actedThisTurn ? 'disabled' : ''}>🔧 Gövde Tamir (+22)</button>
        `;
        hint.textContent = 'Mavi kareye yelken aç, kırmızı düşman gemisine tıkla.';
        actBar.querySelectorAll('button').forEach((btn) => {
          btn.addEventListener('click', () => {
            const a = btn.getAttribute('data-act');
            if (a === 'patch') {
              sel.hull = Math.min(sel.maxHull, sel.hull + 22);
              sel.hp = sel.hull;
              sel.actedThisTurn = true;
              this.addBattleLog(`🔧 ${sel.name} gövdesini onardı (+22).`);
              sfx.click();
              this.refreshUI();
            } else if (a === 'volley' || a === 'ram' || a === 'board') {
              this.activeAction = a;
              sfx.click();
              this.refreshUI();
            }
          });
        });
      } else if (sel.unitType) {
        const def = UNIT_TYPES[sel.unitType];
        info.innerHTML = `
          <div style="color:var(--text-gold);font-weight:700;">⚔ ${sel.name}</div>
          <div style="font-size:12px;margin-top:4px;">Asker: <strong>${sel.count}/${sel.maxCount}</strong> • Can: ${sel.hp}/${sel.maxHp} • Moral: ${sel.morale}%</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${def.desc}</div>
        `;
        actBar.innerHTML = `
          <button class="px-btn px-btn-sm ${sel.shieldWall ? 'px-btn-primary' : ''}" id="b-shield-btn" ${sel.actedThisTurn ? 'disabled' : ''}>🛡 Kalkan Duvarı (Savun)</button>
          <button class="px-btn px-btn-sm" id="b-next-unit-btn">Sonraki Birlik →</button>
        `;
        hint.textContent = sel.movedThisTurn
          ? sel.actedThisTurn
            ? 'Bu birlik turunu tamamladı.'
            : 'Kırmızı hedefe saldır veya Kalkan Duvarı kur.'
          : 'Mavi kareye hareket et veya menzildeki düşmana saldır.';

        actBar.querySelector('#b-shield-btn')?.addEventListener('click', () => {
          sel.shieldWall = true;
          sel.actedThisTurn = true;
          sel.movedThisTurn = true;
          this.addBattleLog(`🛡 ${sel.name} Kalkan Duvarı kurdu (gelen hasar yarıya iner).`);
          sfx.click();
          this.selectFirstReadyPlayer();
          this.refreshUI();
        });
        actBar.querySelector('#b-next-unit-btn')?.addEventListener('click', () => {
          const ready = this.actors.filter(
            (a) => a.team === 'player' && a.hp > 0 && !a.routed && (!a.movedThisTurn || !a.actedThisTurn)
          );
          if (ready.length > 0) {
            const ci = ready.findIndex((x) => x.id === this.selectedId);
            this.selectedId = ready[(ci + 1) % ready.length].id;
            sfx.click();
            this.refreshUI();
          }
        });
      }
    }

    const logEl = this.overlay.querySelector('#b-log');
    if (logEl) {
      logEl.innerHTML = this.logs.map((l) => `<div>• ${l}</div>`).join('');
    }
  }

  private drawHex(cx: number, cy: number, r: number, fill: string, stroke: string, lineWidth = 2): void {
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 180) * (60 * i - 30);
      const px = cx + r * Math.cos(ang);
      const py = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  private loop = (): void => {
    if (this.destroyed) return;
    this.renderCanvas();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private renderCanvas(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = this.config.domain === 'sea' ? '#0d2236' : '#181a14';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    const sel = this.getSelected();
    const reach = sel && this.phase === 'player' ? this.getReachableHexes(sel) : new Set<string>();
    const attackTargets =
      sel && this.phase === 'player'
        ? new Set(this.getAttackableActors(sel).map((a) => `${a.q},${a.r}`))
        : new Set<string>();

    const TILE_FILLS: Record<HexTerrain, string> = {
      plains: '#4b633c',
      hill: '#786e4c',
      forest: '#2f4f32',
      river: '#2c5f82',
      desert: '#9e8454',
      sea: '#194063',
      reef: '#3a4a54',
      fog: '#4d6575',
    };

    for (let r = 0; r < ROWS; r++) {
      for (let q = 0; q < COLS; q++) {
        const [cx, cy] = hexToPixel(q, r);
        const terr = this.grid[r][q];
        const key = `${q},${r}`;
        let fill = TILE_FILLS[terr];
        let stroke = 'rgba(10,14,18,0.6)';
        let lw = 1.5;

        if (reach.has(key)) {
          fill = this.config.domain === 'sea' ? '#25608a' : '#3a6e63';
          stroke = '#76d4f0';
          lw = 2;
        }
        if (attackTargets.has(key)) {
          stroke = '#ff5a54';
          lw = 3;
        }
        if (this.hoverHex && this.hoverHex[0] === q && this.hoverHex[1] === r) {
          stroke = '#f3d177';
          lw = 2.5;
        }

        this.drawHex(cx, cy, HEX_R - 1, fill, stroke, lw);

        // Crisp tiny pixel terrain details
        if (terr === 'forest') {
          ctx.fillStyle = '#1b331d';
          ctx.fillRect(cx - 10, cy - 8, 6, 8);
          ctx.fillRect(cx + 4, cy - 4, 6, 8);
          ctx.fillStyle = '#3f6e3f';
          ctx.fillRect(cx - 12, cy - 12, 10, 6);
          ctx.fillRect(cx + 2, cy - 8, 10, 6);
        } else if (terr === 'hill') {
          ctx.fillStyle = '#998d64';
          ctx.fillRect(cx - 12, cy + 4, 24, 4);
          ctx.fillRect(cx - 8, cy, 16, 4);
          ctx.fillRect(cx - 4, cy - 4, 8, 4);
        } else if (terr === 'reef') {
          ctx.fillStyle = '#6c7a82';
          ctx.fillRect(cx - 10, cy - 2, 8, 8);
          ctx.fillRect(cx + 2, cy - 6, 9, 9);
        }
      }
    }

    // Draw units / ships
    for (const a of this.actors) {
      if (a.hp <= 0 || a.routed) continue;
      const [cx, cy] = hexToPixel(a.q, a.r);

      if (sel && sel.id === a.id) {
        this.drawHex(cx, cy, HEX_R - 3, 'rgba(243, 209, 119, 0.18)', '#f3d177', 3);
      }

      const teamColor = a.hitFlash > 0 ? '#ffffff' : a.color;
      if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - 0.12);

      if (this.config.domain === 'sea' && a.shipType) {
        drawPixelShip(ctx, cx, cy, 2.4, a.shipType, teamColor, a.team === 'player');
      } else if (a.unitType) {
        drawPixelUnit(ctx, cx, cy, 2.3, a.unitType, teamColor, a.team === 'player');
      }

      // Shield Wall indicator
      if (a.shieldWall) {
        ctx.fillStyle = '#e7c16b';
        ctx.fillRect(cx + 12, cy - 14, 7, 10);
      }

      // Veteran gold star
      if (a.veteranId) {
        ctx.fillStyle = '#ffd966';
        ctx.fillRect(cx - 16, cy - 20, 6, 6);
      }

      // Crisp HP & Count badge below unit
      const hpRatio = Math.max(0, a.hp / Math.max(1, a.maxHp));
      ctx.fillStyle = '#111';
      ctx.fillRect(cx - 18, cy + 14, 36, 5);
      ctx.fillStyle = a.team === 'player' ? '#5fb878' : '#d9534f';
      ctx.fillRect(cx - 17, cy + 15, Math.round(34 * hpRatio), 3);

      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      const label = this.config.domain === 'sea' ? `${a.hull}` : `${a.count}`;
      ctx.fillText(label, cx, cy + 28);
    }

    // Projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.t += 0.11;
      const px = pr.x1 + (pr.x2 - pr.x1) * pr.t;
      const py = pr.y1 + (pr.y2 - pr.y1) * pr.t - Math.sin(pr.t * Math.PI) * 26;
      ctx.fillStyle = pr.color;
      ctx.fillRect(Math.round(px - 3), Math.round(py - 2), 6, 4);
      if (pr.t >= 1) this.projectiles.splice(i, 1);
    }

    // Floating combat numbers
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const fl = this.floats[i];
      fl.y -= 0.55;
      fl.life -= 0.02;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, fl.life));
      ctx.font = '700 13px "Pixelify Sans", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText(fl.text, fl.x + 1, fl.y + 1);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
      ctx.restore();
      if (fl.life <= 0) this.floats.splice(i, 1);
    }
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.overlay.remove();
  }
}
