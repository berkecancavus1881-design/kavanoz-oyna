import './style.css';
import type { BattleConfig, GameEventModal, GameState, Settlement, WorldEntity } from './game/types';
import { COMPASS_ARROWS, COMPASS_LABELS } from './game/data';
import {
  addLog,
  buildEncounterBattleConfig,
  checkQuestProgress,
  createNewGame,
  getFactionColorMap,
  getTotalArmySize,
  isEntityHostile,
  loadSavedGame,
  saveGame,
  tickWorldSimulation,
  type NewGameConfig,
} from './game/worldSim';
import { createWorldMap, MAP_H, MAP_W, rebuildPoliticalBorders, type WorldMapData } from './map/worldMap';
import { WorldMapRenderer, type Camera } from './map/mapRenderer';
import { TacticalBattleController } from './battle/tacticalBattle';
import { mountCharacterCreator } from './ui/CharacterCreator';
import { renderSideDrawer, type ActiveDrawer } from './ui/Panels';
import { sfx } from './game/sound';

const appRoot = document.getElementById('app')!;
const worldMap: WorldMapData = createWorldMap();

let state: GameState | null = null;
let renderer: WorldMapRenderer | null = null;
let activeDrawer: ActiveDrawer = null;
let activeEventModal: GameEventModal | null = null;
let activeBattle: TacticalBattleController | null = null;

const camera: Camera = { x: 205, y: 120, zoom: 4.8 };
let hoveredSettlement: Settlement | null = null;
let hoveredEntity: WorldEntity | null = null;
let lastFrameMs = performance.now();
let rafRunning = false;

function showCreator(): void {
  activeDrawer = null;
  activeEventModal = null;
  if (activeBattle) {
    activeBattle.destroy();
    activeBattle = null;
  }
  const saved = loadSavedGame();
  mountCharacterCreator(
    appRoot,
    Boolean(saved),
    (cfg: NewGameConfig) => {
      state = createNewGame(cfg, worldMap);
      saveGame(state);
      enterWorldGame();
    },
    () => {
      const loaded = loadSavedGame();
      if (loaded) {
        state = loaded;
        rebuildPoliticalBorders(worldMap, state.settlements, getFactionColorMap(state));
        enterWorldGame();
      }
    }
  );
}

function enterWorldGame(): void {
  if (!state) return;
  renderer = new WorldMapRenderer(worldMap);
  camera.x = state.player.x;
  camera.y = state.player.y;
  camera.zoom = 5.2;

  appRoot.innerHTML = `
    <div class="game-root">
      <canvas id="world-canvas"></canvas>

      <header class="hud-top">
        <div class="hud-strip" id="hud-stats"></div>
        <div class="hud-strip" id="hud-time"></div>
      </header>

      <div class="hud-log-bar" id="hud-logs"></div>
      <div class="map-tooltip" id="map-tooltip"></div>
      <div id="drawer-host"></div>
      <div id="event-host"></div>

      <footer class="hud-bottom">
        <div class="hud-bottom-group">
          <div class="map-mode-bar" id="map-modes">
            <button class="mode-btn active" data-mode="political">Siyasi (HOI)</button>
            <button class="mode-btn" data-mode="terrain">Arazi</button>
            <button class="mode-btn" data-mode="naval">Deniz Yolları</button>
          </div>
          <button class="px-btn px-btn-sm" id="btn-center">⌖ Konumum</button>
          <button class="px-btn px-btn-sm" id="btn-mute">🔊</button>
        </div>

        <div class="hud-bottom-group">
          <button class="px-btn" id="nav-army">⚔ Ordu & Gaziler</button>
          <button class="px-btn px-btn-sea" id="nav-navy">⚓ Donanma</button>
          <button class="px-btn" id="nav-family">👑 Aile & Hanedan</button>
          <button class="px-btn" id="nav-politics">📜 Politika</button>
          <button class="px-btn" id="nav-quests">📖 Görevler</button>
        </div>
      </footer>
    </div>
  `;

  setupWorldCanvasInteractions();
  setupHudButtons();
  refreshHud();

  // Open starting settlement panel immediately so penniless player sees tavern/arena options right away!
  if (state.player.currentSettlementId && state.day === 1) {
    activeDrawer = { type: 'settlement', settlementId: state.player.currentSettlementId, tab: 'tavern' };
    refreshDrawer();
  }

  if (!rafRunning) {
    rafRunning = true;
    lastFrameMs = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function setupHudButtons(): void {
  document.querySelectorAll('#map-modes .mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!state) return;
      state.mapMode = btn.getAttribute('data-mode') as GameState['mapMode'];
      document.querySelectorAll('#map-modes .mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderer?.markDirty();
      sfx.click();
    });
  });

  document.getElementById('btn-center')?.addEventListener('click', () => {
    if (!state) return;
    camera.x = state.player.x;
    camera.y = state.player.y;
    sfx.click();
  });

  document.getElementById('btn-mute')?.addEventListener('click', (ev) => {
    sfx.muted = !sfx.muted;
    (ev.currentTarget as HTMLElement).textContent = sfx.muted ? '🔇' : '🔊';
  });

  const toggleDrawer = (next: ActiveDrawer) => {
    sfx.click();
    if (activeDrawer && next && activeDrawer.type === next.type) {
      activeDrawer = null;
    } else {
      activeDrawer = next;
    }
    refreshDrawer();
  };

  document.getElementById('nav-army')?.addEventListener('click', () => toggleDrawer({ type: 'army' }));
  document.getElementById('nav-navy')?.addEventListener('click', () => toggleDrawer({ type: 'navy' }));
  document.getElementById('nav-family')?.addEventListener('click', () => toggleDrawer({ type: 'family' }));
  document.getElementById('nav-politics')?.addEventListener('click', () => toggleDrawer({ type: 'politics' }));
  document.getElementById('nav-quests')?.addEventListener('click', () => toggleDrawer({ type: 'quests' }));
}

function setupWorldCanvasInteractions(): void {
  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement;
  const tooltip = document.getElementById('map-tooltip') as HTMLDivElement;

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener('resize', resize);

  let isDragging = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let camStartX = 0;
  let camStartY = 0;

  canvas.addEventListener('mousedown', (ev) => {
    isDragging = true;
    dragMoved = false;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    camStartX = camera.x;
    camStartY = camera.y;
    canvas.classList.add('dragging');
  });

  window.addEventListener('mousemove', (ev) => {
    if (!state || !renderer) return;
    if (isDragging) {
      const dx = ev.clientX - dragStartX;
      const dy = ev.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 5) dragMoved = true;
      camera.x = Math.max(0, Math.min(MAP_W, camStartX - dx / camera.zoom));
      camera.y = Math.max(0, Math.min(MAP_H, camStartY - dy / camera.zoom));
      return;
    }

    const [wx, wy] = renderer.screenToWorld(ev.clientX, ev.clientY, canvas.width, canvas.height, camera);
    hoveredSettlement = findSettlementNear(state, wx, wy, 4.5);
    hoveredEntity = hoveredSettlement ? null : findEntityNear(state, wx, wy, 4.0);

    if (hoveredSettlement) {
      const fac = state.factions[hoveredSettlement.factionId];
      tooltip.style.display = 'block';
      tooltip.style.left = `${ev.clientX + 14}px`;
      tooltip.style.top = `${ev.clientY + 14}px`;
      tooltip.innerHTML = `
        <strong style="color:var(--text-gold);">${hoveredSettlement.name}</strong><br>
        <span style="color:${fac.color};">■</span> ${fac.shortName} • Garnizon: ${hoveredSettlement.garrison}
        ${hoveredSettlement.isCoastal ? '<br><span style="color:var(--text-sea);">⚓ Liman (Denize Açılınabilir)</span>' : ''}
      `;
    } else if (hoveredEntity) {
      const hostile = isEntityHostile(state, hoveredEntity);
      tooltip.style.display = 'block';
      tooltip.style.left = `${ev.clientX + 14}px`;
      tooltip.style.top = `${ev.clientY + 14}px`;
      tooltip.innerHTML = `
        <strong style="color:${hostile ? 'var(--text-crimson)' : 'var(--text-main)'};">${hoveredEntity.name}</strong><br>
        Güç: ~${hoveredEntity.strength} • ${hoveredEntity.domain === 'sea' ? '⛵ Denizde' : '⚔ Karada'}
        <br><span style="color:var(--text-muted);">${hostile ? 'Düşman (Tıkla & Yaklaş)' : 'Tarafsız / Dost'}</span>
      `;
    } else {
      tooltip.style.display = 'none';
    }
  });

  window.addEventListener('mouseup', (ev) => {
    if (!isDragging) return;
    isDragging = false;
    canvas.classList.remove('dragging');
    if (dragMoved || !state || !renderer || activeBattle || activeEventModal) return;

    const [wx, wy] = renderer.screenToWorld(ev.clientX, ev.clientY, canvas.width, canvas.height, camera);
    if (wx < 1 || wx >= MAP_W - 1 || wy < 1 || wy >= MAP_H - 1) return;

    handleMapClick(wx, wy);
  });

  canvas.addEventListener(
    'wheel',
    (ev) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.15 : 0.87;
      camera.zoom = Math.max(2.6, Math.min(13, camera.zoom * factor));
    },
    { passive: false }
  );

  // Keyboard shortcuts (Space pause, WASD pan)
  window.addEventListener('keydown', (ev) => {
    if (!state || activeBattle) return;
    if (ev.target instanceof HTMLInputElement) return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      state.speed = state.speed === 0 ? 1 : 0;
      refreshHud();
    } else if (ev.key === 'w' || ev.key === 'ArrowUp') camera.y = Math.max(0, camera.y - 12);
    else if (ev.key === 's' || ev.key === 'ArrowDown') camera.y = Math.min(MAP_H, camera.y + 12);
    else if (ev.key === 'a' || ev.key === 'ArrowLeft') camera.x = Math.max(0, camera.x - 12);
    else if (ev.key === 'd' || ev.key === 'ArrowRight') camera.x = Math.min(MAP_W, camera.x + 12);
  });
}

function handleMapClick(wx: number, wy: number): void {
  if (!state) return;
  const p = state.player;

  // 1. Clicked on a settlement
  const clickedSet = findSettlementNear(state, wx, wy, 4.5);
  if (clickedSet) {
    const destX = p.domain === 'sea' && clickedSet.isCoastal && clickedSet.seaX ? clickedSet.seaX : clickedSet.x;
    const destY = p.domain === 'sea' && clickedSet.isCoastal && clickedSet.seaY ? clickedSet.seaY : clickedSet.y;
    if (p.domain === 'sea' && !clickedSet.isCoastal) {
      addLog(state, `${clickedSet.name} bir iç şehir! Önce bir kıyı limanına yanaşıp karaya çıkmalısın.`, 'sea');
      refreshHud();
      return;
    }
    if (Math.hypot(p.x - destX, p.y - destY) < 4.0) {
      p.currentSettlementId = clickedSet.id;
      activeDrawer = { type: 'settlement', settlementId: clickedSet.id, tab: 'tavern' };
      sfx.click();
      refreshDrawer();
      return;
    }
    p.targetX = destX;
    p.targetY = destY;
    activeDrawer = null;
    refreshDrawer();
    if (state.speed === 0) state.speed = 1;
    sfx.click();
    refreshHud();
    return;
  }

  // 2. Clicked on a roaming entity
  const clickedEnt = findEntityNear(state, wx, wy, 4.5);
  if (clickedEnt) {
    if (clickedEnt.domain !== p.domain) {
      addLog(
        state,
        clickedEnt.domain === 'sea'
          ? 'Bu hedef denizde! Ona ulaşmak için bir limandan gemiyle denize açılmalısın.'
          : 'Bu hedef karada! Önce bir limana yanaşıp karaya çıkmalısın.',
        'info'
      );
      refreshHud();
      return;
    }
    p.targetX = clickedEnt.x;
    p.targetY = clickedEnt.y;
    activeDrawer = null;
    refreshDrawer();
    if (state.speed === 0) state.speed = 1;
    sfx.click();
    refreshHud();
    return;
  }

  // 3. Clicked on raw terrain/sea tile
  const tileIsLand = worldMap.isLand[Math.round(wy) * MAP_W + Math.round(wx)] === 1;
  if (p.domain === 'land' && !tileIsLand) {
    addLog(state, 'Karadaki ordu doğrudan denize yürüyemez! Bir liman şehrinden gemiyle denize açıl.', 'sea');
    refreshHud();
    return;
  }
  if (p.domain === 'sea' && tileIsLand) {
    addLog(state, 'Gemiler karaya çıkamaz! Bir kıyı limanına tıkla ve karaya çık.', 'sea');
    refreshHud();
    return;
  }

  p.targetX = wx;
  p.targetY = wy;
  activeDrawer = null;
  refreshDrawer();
  if (state.speed === 0) state.speed = 1;
  sfx.click();
  refreshHud();
}

function findSettlementNear(st: GameState, wx: number, wy: number, radius: number): Settlement | null {
  let best: Settlement | null = null;
  let bestD = radius;
  for (const s of st.settlements) {
    const d = Math.hypot(s.x - wx, s.y - wy);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function findEntityNear(st: GameState, wx: number, wy: number, radius: number): WorldEntity | null {
  let best: WorldEntity | null = null;
  let bestD = radius;
  for (const e of st.entities) {
    const d = Math.hypot(e.x - wx, e.y - wy);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function openEncounterModal(ent: WorldEntity): void {
  if (!state) return;
  const st = state;
  const hostile = isEntityHostile(st, ent);
  const fac = st.factions[ent.factionId];

  const choices: GameEventModal['choices'] = [
    {
      label: ent.domain === 'sea' ? '⚓ Deniz Savaşına Gir (Sıra Tabanlı Altıgen)' : '⚔ Savaşa Gir (Sıra Tabanlı Altıgen)',
      hint: `Tahmini Ganimet: +${ent.goldLoot} Dinar`,
      tone: 'danger',
      action: () => {
        if (!hostile) {
          fac.relation = Math.max(-100, fac.relation - 20);
          st.player.infamy += 8;
        }
        startBattle(buildEncounterBattleConfig(st, ent, worldMap));
      },
    },
  ];

  if (ent.kind === 'bandit' && st.player.role !== 'bandit_member') {
    choices.push({
      label: '🗡 Haydutlara Katılmak İstediğini Söyle',
      hint: 'Kara Orman İni yerini öğren & İlişki +20',
      action: () => {
        st.factions.bandits.relation = Math.min(100, st.factions.bandits.relation + 20);
        addLog(st, 'Haydutlar seni Kara Orman İni’ne davet etti! Oraya gidip katılabilirsin.', 'info');
        ent.x += 6;
      },
    });
  } else if (ent.kind === 'pirate' && st.player.role !== 'pirate_member') {
    choices.push({
      label: '🏴‍☠️ Korsanlara Katılmak İstediğini Söyle',
      hint: 'Kızıl Kaya Koyu’na güvenli geçiş & İlişki +20',
      tone: 'sea',
      action: () => {
        st.factions.pirates.relation = Math.min(100, st.factions.pirates.relation + 20);
        addLog(st, 'Korsanlar seni Kızıl Kaya Koyu’na çağırdı! Limana yanaşıp katılabilirsin.', 'sea');
        ent.x += 6;
      },
    });
  }

  if (hostile && st.player.gold >= 35) {
    choices.push({
      label: '💰 Geçiş Haraç Öde & Çatışmadan Çekil (-35 Dinar)',
      action: () => {
        st.player.gold -= 35;
        ent.x += 7;
        addLog(st, `${ent.name} grubuna 35 Dinar ödeyip yoluna devam ettin.`, 'info');
      },
    });
  }

  choices.push({
    label: hostile ? '🏃 Hızlı Manevrayla Uzaklaş' : '👋 Selamlaşıp Yoluna Devam Et',
    action: () => {
      ent.x = Math.max(2, Math.min(MAP_W - 2, ent.x + (ent.x >= st.player.x ? 5 : -5)));
      addLog(st, `${ent.name} ile yollarınız ayrıldı.`, 'info');
    },
  });

  showEventModal({
    title: `${ent.domain === 'sea' ? '⛵' : '⚔'} Karşılaşma: ${ent.name}`,
    subtitle: `${fac.name} • Güç: ~${ent.strength}`,
    body: hostile
      ? `${ent.name} önünü kesti! ${ent.domain === 'sea' ? 'Yelkenlerini kırıp bordaya hazırlanıyorlar.' : 'Silahlarını çektiler; taktik kararını ver!'}`
      : `${ent.name} ile karşılaştın. İstersen selamlaşıp geçebilir, istersen yağma için saldırabilirsin.`,
    choices,
  });
}

function showEventModal(ev: GameEventModal): void {
  activeEventModal = ev;
  const host = document.getElementById('event-host');
  if (!host) return;

  host.innerHTML = `
    <div class="modal-backdrop">
      <div class="px-panel event-modal">
        <div class="drawer-header">
          <div>
            <h2>${ev.title}</h2>
            ${ev.subtitle ? `<div style="font-size:12px; color:var(--text-muted);">${ev.subtitle}</div>` : ''}
          </div>
        </div>
        <div class="event-body">${ev.body}</div>
        <div class="event-choices">
          ${ev.choices
            .map(
              (c, idx) => `
              <button class="px-btn ${
                c.tone === 'primary'
                  ? 'px-btn-primary'
                  : c.tone === 'danger'
                    ? 'px-btn-danger'
                    : c.tone === 'sea'
                      ? 'px-btn-sea'
                      : ''
              }" data-ev-idx="${idx}" style="justify-content:space-between; text-align:left;">
                <span>${c.label}</span>
                ${c.hint ? `<span style="font-size:11px; opacity:0.85;">${c.hint}</span>` : ''}
              </button>`
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  host.querySelectorAll('[data-ev-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-ev-idx'));
      activeEventModal = null;
      host.innerHTML = '';
      ev.choices[idx]?.action();
      refreshHud();
      refreshDrawer();
    });
  });
}

function startBattle(cfg: BattleConfig): void {
  if (!state) return;
  const st = state;
  st.speed = 0;
  activeBattle = new TacticalBattleController(st, cfg, (result) => {
    activeBattle = null;
    if (result.victory) {
      if (cfg.targetEntityId) {
        st.entities = st.entities.filter((e) => e.id !== cfg.targetEntityId);
      }
      if (cfg.isSiege && cfg.targetSettlementId) {
        const set = st.settlements.find((s) => s.id === cfg.targetSettlementId);
        if (set) {
          set.playerOwned = true;
          set.factionId = st.player.allegiance ?? 'player';
          set.garrison = 28;
          rebuildPoliticalBorders(worldMap, st.settlements, getFactionColorMap(st));
          renderer?.markDirty();
          addLog(st, `🏰 ${set.name} fethedildi! Harita sınırları yeniden çizildi!`, 'good');
        }
      }
      if (result.capturedShips.length > 0) {
        addLog(st, `⚓ Deniz savaşında ${result.capturedShips.length} düşman gemisi filona katıldı!`, 'sea');
      }
      checkQuestProgress(st);
    }
    saveGame(st);
    refreshHud();
    refreshDrawer();
  });
}

function refreshHud(): void {
  if (!state) return;
  const p = state.player;
  const statsEl = document.getElementById('hud-stats');
  const timeEl = document.getElementById('hud-time');
  const logsEl = document.getElementById('hud-logs');

  if (statsEl) {
    statsEl.innerHTML = `
      <div class="hud-stat"><span class="label">DİNAR</span><span class="val val-gold">${p.gold}</span></div>
      <div class="hud-stat"><span class="label">ERZAK</span><span class="val val-food">${p.food}</span></div>
      <div class="hud-stat"><span class="label">ORDU</span><span class="val val-army">${getTotalArmySize(state)}</span></div>
      <div class="hud-stat"><span class="label">FİLO</span><span class="val val-sea">${p.ships.length} Gemi</span></div>
      <div class="hud-stat"><span class="label">MORAL</span><span class="val ${p.morale < 40 ? 'val-danger' : 'val-morale'}">${p.morale}%</span></div>
      <div class="hud-stat"><span class="label">KONUM</span><span class="val ${p.domain === 'sea' ? 'val-sea' : 'val-gold'}">${p.domain === 'sea' ? '⚓ Deniz' : '⚔ Kara'}</span></div>
      <div class="hud-stat"><span class="label">RÜZGAR</span><span class="val val-sea">${COMPASS_ARROWS[state.windDir]} ${COMPASS_LABELS[state.windDir]}</span></div>
    `;
  }

  if (timeEl) {
    timeEl.innerHTML = `
      <div class="hud-stat"><span class="val">${state.year} • ${state.season} • Gün ${state.day}</span></div>
      <div class="speed-controls">
        <button class="speed-btn ${state.speed === 0 ? 'active' : ''}" data-spd="0">⏸</button>
        <button class="speed-btn ${state.speed === 1 ? 'active' : ''}" data-spd="1">▶ 1x</button>
        <button class="speed-btn ${state.speed === 2 ? 'active' : ''}" data-spd="2">⏩ 2x</button>
      </div>
    `;
    timeEl.querySelectorAll('[data-spd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!state) return;
        state.speed = Number(btn.getAttribute('data-spd')) as 0 | 1 | 2;
        sfx.click();
        refreshHud();
      });
    });
  }

  if (logsEl) {
    logsEl.innerHTML = state.logs
      .slice(0, 3)
      .map((l) => `<div class="log-entry ${l.tone}">[G${l.day}] ${l.text}</div>`)
      .join('');
  }
}

function refreshDrawer(): void {
  const host = document.getElementById('drawer-host');
  if (!host || !state) return;
  renderSideDrawer(host, activeDrawer, state, worldMap, {
    onClose: () => {
      activeDrawer = null;
      refreshDrawer();
    },
    onRefresh: () => {
      refreshHud();
      refreshDrawer();
    },
    onStartBattle: (cfg) => startBattle(cfg),
    onMapBordersChanged: () => renderer?.markDirty(),
    onRestartNewGame: () => showCreator(),
  });
}

function gameLoop(nowMs: number): void {
  const dtSec = Math.min(0.1, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (state && renderer && !activeBattle && !activeEventModal) {
    tickWorldSimulation(state, worldMap, dtSec, {
      onEncounterEntity: (ent) => {
        refreshHud();
        openEncounterModal(ent);
      },
      onArriveSettlement: (s) => {
        refreshHud();
        activeDrawer = { type: 'settlement', settlementId: s.id, tab: 'tavern' };
        refreshDrawer();
      },
      onTriggerEvent: (ev) => {
        refreshHud();
        showEventModal(ev);
      },
      onStateDirty: () => {
        refreshHud();
      },
    });

    const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      renderer.render(canvas, state, camera, nowMs / 1000, hoveredSettlement, hoveredEntity);
    }
  }

  requestAnimationFrame(gameLoop);
}

// Launch!
showCreator();
