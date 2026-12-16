import type {
  BattleConfig,
  FactionId,
  GameState,
  GoodId,
  Settlement,
  ShipTypeId,
  UnitTypeId,
} from '../game/types';
import {
  COMPASS_ARROWS,
  COMPASS_LABELS,
  GOODS,
  SHIP_TYPES,
  TRAITS,
  UNIT_TYPES,
  VETERAN_TEMPLATES,
} from '../game/data';
import { drawPixelBanner, drawPixelPortrait } from '../game/pixelArt';
import {
  addLog,
  addPlayerShip,
  addSquadTroops,
  checkQuestProgress,
  clearSavedGame,
  disembarkAtPort,
  embarkAtPort,
  getAverageBond,
  getDailyUpkeep,
  getFactionColorMap,
  getTotalArmySize,
  getTotalCargoCap,
  getTotalCargoUsed,
  getTotalFleetTroopCap,
  hasTrait,
  nextId,
  saveGame,
} from '../game/worldSim';
import { rebuildPoliticalBorders, type WorldMapData } from '../map/worldMap';
import { sfx } from '../game/sound';

export type ActiveDrawer =
  | null
  | { type: 'settlement'; settlementId: string; tab: string }
  | { type: 'army' }
  | { type: 'navy' }
  | { type: 'family' }
  | { type: 'politics' }
  | { type: 'quests' };

export interface PanelCallbacks {
  onClose: () => void;
  onRefresh: () => void;
  onStartBattle: (cfg: BattleConfig) => void;
  onMapBordersChanged: () => void;
  onRestartNewGame: () => void;
}

export function renderSideDrawer(
  container: HTMLElement,
  drawer: ActiveDrawer,
  state: GameState,
  map: WorldMapData,
  cbs: PanelCallbacks
): void {
  container.innerHTML = '';
  if (!drawer) return;

  const panel = document.createElement('div');
  panel.className = 'px-panel side-drawer';
  container.appendChild(panel);

  if (drawer.type === 'settlement') {
    const s = state.settlements.find((x) => x.id === drawer.settlementId);
    if (!s) return;
    renderSettlementPanel(panel, s, drawer.tab, state, map, cbs);
  } else if (drawer.type === 'army') {
    renderArmyPanel(panel, state, cbs);
  } else if (drawer.type === 'navy') {
    renderNavyPanel(panel, state, cbs);
  } else if (drawer.type === 'family') {
    renderFamilyPanel(panel, state, cbs);
  } else if (drawer.type === 'politics') {
    renderPoliticsPanel(panel, state, map, cbs);
  } else if (drawer.type === 'quests') {
    renderQuestsPanel(panel, state, cbs);
  }
}

// ==================== 1. SETTLEMENT / PORT / HIDEOUT PANEL ====================
function renderSettlementPanel(
  panel: HTMLElement,
  s: Settlement,
  activeTab: string,
  state: GameState,
  map: WorldMapData,
  cbs: PanelCallbacks
): void {
  const fac = state.factions[s.factionId];
  const p = state.player;
  const isOutlaw = s.type === 'bandit_hideout' || s.type === 'pirate_cove';

  const tabs: { id: string; label: string }[] = [
    { id: 'tavern', label: isOutlaw ? 'İn / İşler' : 'Han & Arena' },
    { id: 'market', label: 'Pazar' },
    { id: 'recruit', label: 'Asker Al' },
    ...(s.isCoastal ? [{ id: 'port', label: '⚓ Liman & Tersane' }] : []),
    { id: 'keep', label: isOutlaw ? 'Topluluk' : 'Kale & Politika' },
  ];

  const tab = tabs.some((t) => t.id === activeTab) ? activeTab : tabs[0].id;

  const typeLabels: Record<Settlement['type'], string> = {
    capital: 'Başkent',
    city: 'Şehir',
    castle: 'Kale',
    port: 'Liman Şehri',
    village: 'Köy',
    bandit_hideout: 'Haydut İni (Azınlık)',
    pirate_cove: 'Korsan Koyu (Azınlık)',
  };

  panel.innerHTML = `
    <div class="drawer-header">
      <div>
        <h2>${s.playerOwned ? '★ ' : ''}${s.name}</h2>
        <div style="font-size:12px; color:var(--text-muted); margin-top:2px;">
          <span style="color:${fac.color}; font-weight:700;">■</span> ${fac.name} • ${typeLabels[s.type]} • Garnizon: ${s.garrison}
        </div>
      </div>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-tabs">
      ${tabs
        .map(
          (t) =>
            `<button class="drawer-tab ${tab === t.id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`
        )
        .join('')}
    </div>
    <div class="drawer-content" id="dr-body"></div>
  `;

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });
  panel.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.click();
      renderSettlementPanel(panel, s, btn.getAttribute('data-tab')!, state, map, cbs);
    });
  });

  const body = panel.querySelector('#dr-body') as HTMLElement;

  // TAB: TAVERN & ARENA (crucial for penniless start!)
  if (tab === 'tavern') {
    const availVet = VETERAN_TEMPLATES.find(
      (vt) => !p.veterans.some((pv) => pv.name === vt.name)
    );
    const workReward = 26 + p.stats.trade * 3 + (isOutlaw ? p.stats.guile * 3 : 0);
    body.innerHTML = `
      <div class="px-card">
        <div style="font-weight:700; color:var(--text-gold); margin-bottom:4px;">🍺 ${isOutlaw ? 'Kanunsuz Sığınağı' : 'Şehir Hanı — Sıfırdan Yüksel'}</div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">
          Paran yoksa handa çalış, arena düellosuna çık veya yoldaş bul.
        </div>
        <div style="display:flex; flex-direction:column; gap:7px;">
          <button class="px-btn px-btn-primary" id="act-work">⚒ ${
            isOutlaw ? 'Kaçak Mal Taşı / Gözcülük Yap' : 'Han & Limanda Gündelik Çalış'
          } (+${workReward} Dinar, 1 Gün)</button>
          <button class="px-btn" id="act-arena">⚔ Arena Düellosuna Çık (Sıra Tabanlı 1v1 • +60 Dinar & +8 Şöhret)</button>
          <button class="px-btn" id="act-rest">🛏 Handa Dinlen & Erzak Paylaş (-15 Dinar • +18 Moral)</button>
        </div>
      </div>

      ${
        availVet
          ? `
        <div class="px-card">
          <div style="font-weight:700; color:var(--text-gold);">★ Handa Bir Gazi Oturuyor: ${availVet.name}</div>
          <div style="font-size:12px; color:var(--text-muted); margin:4px 0;">"${availVet.epithet}" • ${UNIT_TYPES[availVet.unitType].name}</div>
          <div style="font-size:12px; margin-bottom:8px;">${availVet.personality}</div>
          <button class="px-btn px-btn-primary px-btn-sm" id="act-hire-vet" ${p.gold < 75 ? 'disabled' : ''}>
            Orduna Kat (-75 Dinar)
          </button>
        </div>`
          : ''
      }
    `;

    body.querySelector('#act-work')?.addEventListener('click', () => {
      const bonus = p.stats.trade * 3 + (isOutlaw ? p.stats.guile * 3 : 0);
      const earned = 26 + bonus;
      p.gold += earned;
      state.day += 1;
      sfx.coin();
      addLog(state, `${s.name} civarında çalışıp +${earned} Dinar kazandın.`, 'good');
      checkQuestProgress(state);
      cbs.onRefresh();
    });

    body.querySelector('#act-arena')?.addEventListener('click', () => {
      cbs.onClose();
      cbs.onStartBattle({
        domain: 'land',
        title: `${s.name} Arena Düellosu`,
        terrain: 'plains',
        enemyName: `${s.name} Şampiyonu`,
        enemyFactionId: s.factionId,
        goldReward: 60,
        renownReward: 8,
        isArena: true,
        windDir: state.windDir,
      });
    });

    body.querySelector('#act-rest')?.addEventListener('click', () => {
      if (p.gold < 15) return;
      p.gold -= 15;
      p.morale = Math.min(100, p.morale + 18);
      for (const sq of p.squads) sq.bond = Math.min(100, sq.bond + 5);
      sfx.click();
      addLog(state, `${s.name} hanında askerlerle dinlendin (+18 Moral, +5 Bağ).`, 'good');
      cbs.onRefresh();
    });

    body.querySelector('#act-hire-vet')?.addEventListener('click', () => {
      if (!availVet || p.gold < 75) return;
      p.gold -= 75;
      const vetId = nextId('vet');
      p.veterans.push({
        ...availVet,
        id: vetId,
        bond: 50,
        battles: 0,
        kills: 0,
        scars: [],
        alive: true,
      });
      // Attach to existing or new squad
      p.squads.push({
        id: nextId('sq'),
        type: availVet.unitType,
        count: 3,
        maxCount: 14,
        xp: 15,
        bond: 52,
        morale: 85,
        battlesSurvived: 0,
        veteranId: vetId,
      });
      sfx.horn();
      addLog(state, `Gazi ${availVet.name} ve 3 adamı sancağının altına girdi!`, 'good');
      cbs.onRefresh();
    });
  }

  // TAB: MARKET
  if (tab === 'market') {
    const used = getTotalCargoUsed(state);
    const cap = getTotalCargoCap(state);
    body.innerHTML = `
      <div class="px-card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <div style="font-weight:700; color:var(--text-gold);">Erzak & Su İkmali</div>
          <div style="font-size:12px; color:var(--text-muted);">Erzak: ${p.food} • Gemi Suyu: ${p.water} • Ambar: ${used}/${cap}</div>
        </div>
        <div style="display:flex; gap:6px;">
          <button class="px-btn px-btn-sm" id="buy-food" ${p.gold < 12 ? 'disabled' : ''}>+10 Erzak (12D)</button>
          <button class="px-btn px-btn-sea px-btn-sm" id="buy-water" ${p.gold < 8 ? 'disabled' : ''}>+12 Su (8D)</button>
        </div>
      </div>

      ${(Object.keys(GOODS) as GoodId[])
        .map((gid) => {
          const g = GOODS[gid];
          const price = s.marketPrices[gid];
          const buyPrice = Math.max(5, Math.round(price * (1 - p.stats.trade * 0.02)));
          const sellPrice = Math.round(price * (0.88 + p.stats.trade * 0.02));
          const owned = p.cargo[gid];
          const badge =
            price < g.basePrice * 0.82
              ? `<span class="tag tag-green">UCUZ (Al!)</span>`
              : price > g.basePrice * 1.25
                ? `<span class="tag tag-gold">PAHALI (Sat!)</span>`
                : '';
          return `
            <div class="px-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div>
                <div style="font-weight:700;">${g.icon} ${g.name} ${badge}</div>
                <div style="font-size:12px; color:var(--text-muted);">Alış: ${buyPrice}D • Satış: ${sellPrice}D • Sende: <strong>${owned}</strong></div>
              </div>
              <div style="display:flex; gap:5px;">
                <button class="px-btn px-btn-sm" data-buy="${gid}" data-p="${buyPrice}" ${p.gold < buyPrice || used >= cap ? 'disabled' : ''}>Al</button>
                <button class="px-btn px-btn-primary px-btn-sm" data-sell="${gid}" data-p="${sellPrice}" ${owned <= 0 ? 'disabled' : ''}>Sat</button>
              </div>
            </div>`;
        })
        .join('')}
    `;

    body.querySelector('#buy-food')?.addEventListener('click', () => {
      if (p.gold < 12) return;
      p.gold -= 12;
      p.food += 10;
      sfx.coin();
      cbs.onRefresh();
    });
    body.querySelector('#buy-water')?.addEventListener('click', () => {
      if (p.gold < 8) return;
      p.gold -= 8;
      p.water += 12;
      sfx.coin();
      cbs.onRefresh();
    });
    body.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gid = btn.getAttribute('data-buy') as GoodId;
        const pr = Number(btn.getAttribute('data-p'));
        if (p.gold < pr || getTotalCargoUsed(state) >= getTotalCargoCap(state)) return;
        p.gold -= pr;
        p.cargo[gid] += 1;
        sfx.coin();
        cbs.onRefresh();
      });
    });
    body.querySelectorAll('[data-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gid = btn.getAttribute('data-sell') as GoodId;
        const pr = Number(btn.getAttribute('data-p'));
        if (p.cargo[gid] <= 0) return;
        p.cargo[gid] -= 1;
        p.gold += pr;
        sfx.coin();
        checkQuestProgress(state);
        cbs.onRefresh();
      });
    });
  }

  // TAB: RECRUIT
  if (tab === 'recruit') {
    const offerUnits: UnitTypeId[] =
      s.type === 'bandit_hideout'
        ? ['bandit_raider', 'archer']
        : s.type === 'pirate_cove'
          ? ['sea_marine', 'bandit_raider', 'archer']
          : ['peasant_militia', 'shield_infantry', 'pikeman', 'archer', s.specialtyUnit];
    const uniqueUnits = Array.from(new Set(offerUnits));

    body.innerHTML = `
      <div class="px-card">
        <div style="font-size:12.5px; color:var(--text-muted);">
          Bu yerleşimde hazır gönüllü: <strong style="color:var(--text-gold);">${s.recruitsAvailable}</strong> • Mevcut Ordun: <strong>${getTotalArmySize(state)}</strong>
        </div>
      </div>
      ${uniqueUnits
        .map((uid) => {
          const u = UNIT_TYPES[uid];
          return `
            <div class="px-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div>
                <div style="font-weight:700;">${u.name} <span class="tag">${u.cost} Dinar</span></div>
                <div style="font-size:11.5px; color:var(--text-muted); margin-top:2px;">${u.desc}</div>
                <div style="font-size:11px; color:var(--text-gold); margin-top:2px;">Sld:${u.atk} • Svn:${u.def} • Hrk:${u.move} • Mnz:${u.range}</div>
              </div>
              <button class="px-btn px-btn-primary px-btn-sm" data-rec="${uid}" ${
                p.gold < u.cost || s.recruitsAvailable <= 0 ? 'disabled' : ''
              }>+1 Al</button>
            </div>`;
        })
        .join('')}
    `;

    body.querySelectorAll('[data-rec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-rec') as UnitTypeId;
        const u = UNIT_TYPES[uid];
        if (p.gold < u.cost || s.recruitsAvailable <= 0) return;
        p.gold -= u.cost;
        s.recruitsAvailable -= 1;
        addSquadTroops(state, uid, 1);
        sfx.coin();
        cbs.onRefresh();
      });
    });
  }

  // TAB: PORT & SHIPYARD (Separate Naval System!)
  if (tab === 'port' && s.isCoastal) {
    const availShips: ShipTypeId[] =
      s.type === 'pirate_cove'
        ? ['skiff', 'corsair_xebec', 'galley']
        : ['skiff', 'galley', 'cog', 'caravel'];

    body.innerHTML = `
      <div class="px-card" style="border-color:var(--text-sea);">
        <div style="font-weight:700; color:var(--text-sea); margin-bottom:6px;">⚓ Liman Operasyonları (Kara ↔ Deniz Geçişi)</div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">
          Mevcut Konum: <strong>${p.domain === 'sea' ? 'Denizde (Filo)' : 'Karada (Ordu)'}</strong> • Gemilerin: <strong>${p.ships.length}</strong> • Asker Kapasitesi: <strong>${getTotalArmySize(state)}/${getTotalFleetTroopCap(state)}</strong>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${
            p.domain === 'land'
              ? `<button class="px-btn px-btn-sea" id="act-embark" ${p.ships.length === 0 ? 'disabled' : ''}>⛵ Gemiye Bin & Denize Açıl</button>`
              : `<button class="px-btn px-btn-primary" id="act-disembark">⚔ Limana Demirle & Karaya Çık</button>`
          }
          ${
            p.ships.length > 0
              ? `<button class="px-btn px-btn-sm" id="act-repair">🔧 Tüm Gemileri Tamir Et (30D)</button>`
              : ''
          }
        </div>
      </div>

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">Tersane — Gemi Satın Al</div>
      ${availShips
        .map((sid) => {
          const sh = SHIP_TYPES[sid];
          const discount = p.origin === 'shipwright' ? 0.85 : 1.0;
          const cost = Math.round(sh.cost * discount);
          return `
            <div class="px-card" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <div>
                <div style="font-weight:700; color:var(--text-sea);">${sh.name} <span class="tag tag-gold">${cost} Dinar</span></div>
                <div style="font-size:11.5px; color:var(--text-muted); margin-top:2px;">${sh.desc}</div>
                <div style="font-size:11px; color:var(--text-main); margin-top:3px;">
                  Gövde:${sh.maxHull} • Asker:${sh.troopCapacity} • Ambar:${sh.cargoCapacity} • Mahmuz:${sh.ramPower} • Yaylım:${sh.volleyPower}
                </div>
              </div>
              <button class="px-btn px-btn-sea px-btn-sm" data-buyship="${sid}" data-cost="${cost}" ${p.gold < cost ? 'disabled' : ''}>Al</button>
            </div>`;
        })
        .join('')}
    `;

    body.querySelector('#act-embark')?.addEventListener('click', () => {
      const err = embarkAtPort(state, s);
      if (err) {
        addLog(state, err, 'bad');
        cbs.onRefresh();
      } else {
        cbs.onClose();
        cbs.onRefresh();
      }
    });

    body.querySelector('#act-disembark')?.addEventListener('click', () => {
      disembarkAtPort(state, s);
      cbs.onRefresh();
    });

    body.querySelector('#act-repair')?.addEventListener('click', () => {
      if (p.gold < 30) return;
      p.gold -= 30;
      for (const sh of p.ships) {
        sh.hull = sh.maxHull;
        sh.crew = sh.maxCrew;
      }
      sfx.coin();
      addLog(state, 'Tersanede tüm gemiler onarıldı ve mürettebat tamamlandı.', 'sea');
      cbs.onRefresh();
    });

    body.querySelectorAll('[data-buyship]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-buyship') as ShipTypeId;
        const cost = Number(btn.getAttribute('data-cost'));
        if (p.gold < cost) return;
        p.gold -= cost;
        addPlayerShip(state, sid);
        p.dockedPortId = s.id;
        sfx.coin();
        addLog(state, `${s.name} tersanesinden yeni bir ${SHIP_TYPES[sid].name} aldın!`, 'sea');
        checkQuestProgress(state);
        cbs.onRefresh();
      });
    });
  }

  // TAB: KEEP / POLITICS / COURTSHIP / JOIN BANDITS OR PIRATES!
  if (tab === 'keep') {
    const localCandidate = state.candidates.find((c) => c.settlementId === s.id && !c.married);
    const hasSpouse = p.family.some((f) => f.relation === 'spouse');

    body.innerHTML = `
      <div class="px-card">
        <div style="font-weight:700; color:var(--text-gold); margin-bottom:4px;">👑 ${fac.leaderName} — ${fac.name}</div>
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">
          ${fac.desc}<br>İlişkiniz: <strong>${fac.relation}</strong> • Mevcut Rolün: <strong>${roleLabel(p.role)}</strong>
        </div>
        <div style="display:flex; flex-direction:column; gap:7px;">
          ${
            s.type === 'bandit_hideout'
              ? `
                <button class="px-btn px-btn-danger" id="act-join-bandits" ${p.role === 'bandit_member' ? 'disabled' : ''}>
                  🗡 Kara Orman Haydutlarına Katıl (Azınlık Kardeşliği)
                </button>
                <div style="font-size:11.5px; color:var(--text-muted);">Haydutlara katılırsan haydut çeteleri sana saldırmaz, kervan yağmalarında itibar ve kara borsa açılır.</div>
              `
              : s.type === 'pirate_cove'
                ? `
                  <button class="px-btn px-btn-danger" id="act-join-pirates" ${p.role === 'pirate_member' ? 'disabled' : ''}>
                    🏴‍☠️ Kızıl Yelken Korsanlarına Katıl (Azınlık Filosu)
                  </button>
                  <div style="font-size:11.5px; color:var(--text-muted);">Korsanlara katılırsan korsan gemileri dostun olur, Akdeniz ticaret gemilerini bordalayıp filona katabilirsin!</div>
                `
                : `
                  <button class="px-btn" id="act-merc" ${p.allegiance === fac.id ? 'disabled' : ''}>
                    📜 Paralı Asker Sözleşmesi İmzala (+55 Dinar/Hafta)
                  </button>
                  <button class="px-btn px-btn-primary" id="act-vassal" ${p.renown < 25 || p.allegiance === fac.id ? 'disabled' : ''}>
                    🛡 Derebeyi (Vasal) Yemini Et (Gereken: 25 Şöhret)
                  </button>
                  ${
                    !s.playerOwned
                      ? `<button class="px-btn px-btn-danger" id="act-siege">🔥 ${s.name} Kalesini Kuşat & Ele Geçir (Garnizon: ${s.garrison})</button>`
                      : `<div class="tag tag-gold">Bu yerleşim senin hanedanına ait! Vergi toplanıyor.</div>`
                  }
                `
          }
        </div>
      </div>

      ${
        localCandidate && !hasSpouse
          ? `
        <div class="px-card" style="border-color:var(--border-brass);">
          <div style="display:flex; gap:10px; align-items:center;">
            <canvas id="cand-portrait" class="portrait-canvas" style="width:56px;height:56px;"></canvas>
            <div style="flex:1;">
              <div style="font-weight:700; color:var(--text-gold);">💍 ${localCandidate.name}</div>
              <div style="font-size:11.5px; color:var(--text-muted);">${localCandidate.title} • İlgi: <strong>${localCandidate.interest}%</strong></div>
              <div style="font-size:11.5px; color:var(--text-emerald);">${localCandidate.bonusText}</div>
            </div>
          </div>
          <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
            <button class="px-btn px-btn-sm" id="act-court">💬 Sohbet & Kur Yap</button>
            <button class="px-btn px-btn-sm" id="act-gift" ${p.gold < 50 ? 'disabled' : ''}>🎁 Hediye Sun (-50D)</button>
            <button class="px-btn px-btn-primary px-btn-sm" id="act-marry" ${localCandidate.interest < 65 ? 'disabled' : ''}>💍 Evlilik Teklif Et (${localCandidate.interest >= 65 ? 'Hazır!' : '65% İlgi Gerekli'})</button>
          </div>
        </div>`
          : ''
      }
    `;

    const cCanvas = body.querySelector('#cand-portrait') as HTMLCanvasElement | null;
    if (cCanvas && localCandidate) drawPixelPortrait(cCanvas, localCandidate.portrait);

    body.querySelector('#act-join-bandits')?.addEventListener('click', () => {
      p.role = 'bandit_member';
      p.allegiance = 'bandits';
      p.mercenaryPay = 30;
      p.infamy += 20;
      state.factions.bandits.relation = Math.max(45, state.factions.bandits.relation + 55);
      sfx.horn();
      addLog(state, 'Kara Orman Haydut Kardeşliğine katıldın! Artık ormanda güvendesin.', 'bad');
      checkQuestProgress(state);
      cbs.onRefresh();
    });

    body.querySelector('#act-join-pirates')?.addEventListener('click', () => {
      p.role = 'pirate_member';
      p.allegiance = 'pirates';
      p.mercenaryPay = 35;
      p.infamy += 20;
      state.factions.pirates.relation = Math.max(45, state.factions.pirates.relation + 55);
      sfx.horn();
      addLog(state, 'Kızıl Yelken Korsanlarına katıldın! Korsan sancağı artık dostun.', 'sea');
      checkQuestProgress(state);
      cbs.onRefresh();
    });

    body.querySelector('#act-merc')?.addEventListener('click', () => {
      p.role = 'mercenary';
      p.allegiance = fac.id;
      p.mercenaryPay = 55;
      fac.relation = Math.min(100, fac.relation + 15);
      sfx.coin();
      addLog(state, `${fac.name} ile paralı asker sözleşmesi imzaladın (+55 Dinar/Hafta).`, 'good');
      checkQuestProgress(state);
      cbs.onRefresh();
    });

    body.querySelector('#act-vassal')?.addEventListener('click', () => {
      if (p.renown < 25) return;
      p.role = 'vassal';
      p.allegiance = fac.id;
      p.mercenaryPay = 85;
      fac.relation = Math.min(100, fac.relation + 30);
      // Grant a fief if possible
      const gift = state.settlements.find((x) => x.factionId === fac.id && !x.playerOwned && x.type !== 'capital');
      if (gift) {
        gift.playerOwned = true;
        addLog(state, `${fac.leaderName} sana ${gift.name} tımarını bağışladı!`, 'good');
      } else {
        addLog(state, `${fac.name} derebeyi oldun!`, 'good');
      }
      sfx.victory();
      checkQuestProgress(state);
      cbs.onRefresh();
    });

    body.querySelector('#act-siege')?.addEventListener('click', () => {
      fac.relation = Math.max(-100, fac.relation - 45);
      cbs.onClose();
      cbs.onStartBattle({
        domain: 'land',
        title: `${s.name} Kuşatması`,
        terrain: 'hills',
        enemyName: `${s.name} Garnizonu`,
        enemyFactionId: s.factionId,
        enemySquads: [
          { type: 'shield_infantry', count: Math.max(4, Math.round(s.garrison * 0.2)), name: 'Kale Muhafızı' },
          { type: 'archer', count: Math.max(3, Math.round(s.garrison * 0.15)), name: 'Sur Okçuları' },
          { type: s.specialtyUnit, count: Math.max(2, Math.round(s.garrison * 0.12)), name: 'Seçkin Garnizon' },
        ],
        goldReward: 220 + s.prosperity * 2,
        renownReward: 40,
        isSiege: true,
        targetSettlementId: s.id,
        windDir: state.windDir,
      });
    });

    if (localCandidate) {
      body.querySelector('#act-court')?.addEventListener('click', () => {
        const gain = 14 + p.stats.diplomacy * 2 + (hasTrait(state, 'charismatic') ? 10 : 0) + (p.traits.includes(localCandidate.trait) ? 10 : 0);
        localCandidate.interest = Math.min(100, localCandidate.interest + gain);
        state.day += 1;
        sfx.click();
        addLog(state, `${localCandidate.name} ile derin bir sohbet ettin (İlgi: ${localCandidate.interest}%).`, 'good');
        cbs.onRefresh();
      });

      body.querySelector('#act-gift')?.addEventListener('click', () => {
        if (p.gold < 50) return;
        p.gold -= 50;
        localCandidate.interest = Math.min(100, localCandidate.interest + 24);
        sfx.coin();
        addLog(state, `${localCandidate.name} hediyeni çok beğendi (İlgi: ${localCandidate.interest}%).`, 'good');
        cbs.onRefresh();
      });

      body.querySelector('#act-marry')?.addEventListener('click', () => {
        if (localCandidate.interest < 65) return;
        localCandidate.married = true;
        p.family.push({
          id: nextId('fam'),
          name: localCandidate.name,
          relation: 'spouse',
          age: 22,
          trait: localCandidate.trait,
          affection: 88,
          factionOrigin: localCandidate.factionId,
          bonusText: localCandidate.bonusText,
          councilRole: 'steward',
          portrait: localCandidate.portrait,
        });
        state.factions[localCandidate.factionId].relation = Math.min(
          100,
          state.factions[localCandidate.factionId].relation + 25
        );
        p.renown += 20;
        sfx.victory();
        addLog(state, `💍 ${localCandidate.name} ile evlendin! ${p.houseName} hanedanı güçlendi.`, 'good');
        checkQuestProgress(state);
        cbs.onRefresh();
      });
    }
  }
}

// ==================== 2. ARMY & VETERAN BONDS PANEL ====================
function renderArmyPanel(panel: HTMLElement, state: GameState, cbs: PanelCallbacks): void {
  const p = state.player;
  const avgBond = getAverageBond(state);
  panel.innerHTML = `
    <div class="drawer-header">
      <h2>⚔ Kara Ordusu & Gazi Bağları</h2>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-content">
      <div class="px-card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <div>Toplam Asker: <strong>${getTotalArmySize(state)}</strong> • Ortalama Bağ: <strong class="val-gold">${avgBond}%</strong></div>
          <div style="font-size:12px; color:var(--text-muted);">Haftalık Maaş: ~${getDailyUpkeep(state) * 3} Dinar • Moral: ${p.morale}%</div>
        </div>
        <button class="px-btn px-btn-primary px-btn-sm" id="act-campfire" ${p.food < 3 ? 'disabled' : ''}>🔥 Kamp Ateşi Kur (-3 Erzak)</button>
      </div>

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">Birliklerin (Savaşta Terfi & Bağ)</div>
      ${p.squads
        .map((sq) => {
          const def = UNIT_TYPES[sq.type];
          const vet = p.veterans.find((v) => v.id === sq.veteranId && v.alive);
          const canUpgrade = Boolean(def.upgradeTo && sq.xp >= 50 && p.gold >= (def.upgradeCost ?? 999));
          return `
            <div class="px-card">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <strong>${vet ? `★ ${vet.name} • ` : ''}${def.name} (${sq.count}/${sq.maxCount})</strong>
                <span class="tag tag-gold">Bağ: ${sq.bond}%</span>
              </div>
              <div style="font-size:11.5px; color:var(--text-muted); margin:4px 0;">
                TP: ${sq.xp}/50 • Moral: ${sq.morale}% • Sağ Çıkılan Savaş: ${sq.battlesSurvived}
              </div>
              <div class="bar-wrap"><div class="bar-inner" style="width:${sq.bond}%; background:var(--text-gold);"></div></div>
              ${
                def.upgradeTo
                  ? `<div style="margin-top:7px;">
                      <button class="px-btn px-btn-primary px-btn-sm" data-upg="${sq.id}" ${canUpgrade ? '' : 'disabled'}>
                        ⬆ ${UNIT_TYPES[def.upgradeTo].name} Olarak Terfi Et (${def.upgradeCost}D, 50 TP)
                      </button>
                    </div>`
                  : ''
              }
            </div>`;
        })
        .join('')}

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">İsimli Gaziler & Yoldaşlar</div>
      ${p.veterans
        .map(
          (v, idx) => `
          <div class="px-card" style="display:flex; gap:10px; align-items:center; opacity:${v.alive ? 1 : 0.55};">
            <canvas id="vet-c-${idx}" class="portrait-canvas" style="width:48px;height:48px;"></canvas>
            <div style="flex:1;">
              <div style="font-weight:700; color:${v.alive ? 'var(--text-gold)' : 'var(--text-crimson)'};">
                ${v.alive ? '★' : '🕯'} ${v.name} "${v.epithet}"
              </div>
              <div style="font-size:11.5px; color:var(--text-muted);">${v.personality}</div>
              <div style="font-size:11px; margin-top:2px;">
                Bağ: <strong>${v.bond}%</strong> • Savaş: ${v.battles} • Zafer/Leş: ${v.kills} ${
                  v.scars.length > 0 ? `• Yaralar: ${v.scars.join(', ')}` : ''
                }
              </div>
            </div>
          </div>`
        )
        .join('')}
    </div>
  `;

  p.veterans.forEach((v, idx) => {
    const c = panel.querySelector(`#vet-c-${idx}`) as HTMLCanvasElement | null;
    if (c) drawPixelPortrait(c, v.portrait);
  });

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });

  panel.querySelector('#act-campfire')?.addEventListener('click', () => {
    if (p.food < 3) return;
    p.food -= 3;
    p.morale = Math.min(100, p.morale + 10);
    for (const sq of p.squads) {
      sq.bond = Math.min(100, sq.bond + 8);
      sq.morale = Math.min(100, sq.morale + 10);
    }
    for (const v of p.veterans) {
      if (v.alive) v.bond = Math.min(100, v.bond + 7);
    }
    sfx.click();
    addLog(state, 'Kamp ateşi yakıldı. Askerlerle omuz omuza yemek yiyip sohbet ettin (+8 Bağ, +10 Moral).', 'good');
    cbs.onRefresh();
  });

  panel.querySelectorAll('[data-upg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sq = p.squads.find((x) => x.id === btn.getAttribute('data-upg'));
      if (!sq) return;
      const def = UNIT_TYPES[sq.type];
      if (!def.upgradeTo || !def.upgradeCost || sq.xp < 50 || p.gold < def.upgradeCost) return;
      p.gold -= def.upgradeCost;
      sq.type = def.upgradeTo;
      sq.xp -= 50;
      sq.bond = Math.min(100, sq.bond + 10);
      sfx.victory();
      addLog(state, `Birliğin ${UNIT_TYPES[sq.type].name} rütbesine terfi etti!`, 'good');
      cbs.onRefresh();
    });
  });
}

// ==================== 3. SEPARATE NAVAL FLEET PANEL ====================
function renderNavyPanel(panel: HTMLElement, state: GameState, cbs: PanelCallbacks): void {
  const p = state.player;
  const docked = state.settlements.find((s) => s.id === p.dockedPortId);

  panel.innerHTML = `
    <div class="drawer-header">
      <h2>⚓ Deniz Donanması (Ayrı Sistem)</h2>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-content">
      <div class="px-card" style="border-color:var(--text-sea);">
        <div style="font-weight:700; color:var(--text-sea);">Akdeniz & Açık Deniz Durumu</div>
        <div style="font-size:12px; margin-top:5px;">
          Konum: <strong>${p.domain === 'sea' ? 'Açık Denizde Seyir Halinde' : docked ? `Limanda Demirli (${docked.name})` : 'Henüz Limanda Gemi Yok'}</strong><br>
          Rüzgar: <strong>${COMPASS_ARROWS[state.windDir]} ${COMPASS_LABELS[state.windDir]}</strong> (Şiddet: ${state.windStrength}/3) • Tatlı Su: <strong>${p.water}</strong><br>
          Filo Asker Taşıma: <strong>${getTotalArmySize(state)} / ${getTotalFleetTroopCap(state)}</strong> • Kazanılan Deniz Savaşı: <strong>${state.navalBattlesWon}</strong>
        </div>
      </div>

      ${
        p.ships.length === 0
          ? `<div class="px-card" style="font-size:13px; color:var(--text-muted);">
              Henüz bir gemin yok! Kıyı şehirlerinden (İstanbul, Venedik, Barselona, İskenderiye, Korsan Koyları vb.) <strong>Liman & Tersane</strong> sekmesine girerek bir Kıyı Kayığı (110 Dinar) veya Savaş Kadırgası satın alabilirsin.
            </div>`
          : p.ships
              .map((sh) => {
                const def = SHIP_TYPES[sh.type];
                return `
                  <div class="px-card">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                      <strong style="color:var(--text-sea);">⛵ ${sh.name} (${def.name})</strong>
                      <span class="tag tag-sea">Mürettebat: ${sh.crew}/${sh.maxCrew}</span>
                    </div>
                    <div style="font-size:11.5px; color:var(--text-muted); margin:4px 0;">
                      Gövde: ${sh.hull}/${sh.maxHull} • Asker Kap.: ${def.troopCapacity} • Ambar: ${def.cargoCapacity} • ${
                        def.ignoresWind ? 'Kürekli (Rüzgarsız Gider)' : 'Yelkenli (Rüzgarla Hızlanır)'
                      }
                    </div>
                    <div class="bar-wrap"><div class="bar-inner" style="width:${Math.round((sh.hull / sh.maxHull) * 100)}%; background:var(--text-sea);"></div></div>
                  </div>`;
              })
              .join('')
      }
    </div>
  `;

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });
}

// ==================== 4. FAMILY & DYNASTY PANEL ====================
function renderFamilyPanel(panel: HTMLElement, state: GameState, cbs: PanelCallbacks): void {
  const p = state.player;
  panel.innerHTML = `
    <div class="drawer-header">
      <h2>👑 Aile & ${p.houseName} Hanedanı</h2>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-content">
      <div class="px-card" style="display:flex; gap:12px; align-items:center;">
        <canvas id="fam-hero" class="portrait-canvas" style="width:64px;height:64px;"></canvas>
        <canvas id="fam-banner" class="banner-canvas" style="width:46px;height:60px;"></canvas>
        <div style="flex:1;">
          <div style="font-weight:700; color:var(--text-gold); font-size:15px;">${p.name} ${p.houseName}</div>
          <div style="font-size:12px; color:var(--text-muted);">${roleLabel(p.role)}</div>
          <div style="margin-top:4px; display:flex; gap:5px; flex-wrap:wrap;">
            ${p.traits.map((t) => `<span class="tag tag-gold">${TRAITS.find((x) => x.id === t)?.name}</span>`).join('')}
          </div>
          <div style="font-size:11.5px; margin-top:5px;">
            Şöhret: <strong>${p.renown}</strong> • Onur: <strong>${p.honor}</strong> • Nam: <strong style="color:var(--text-crimson);">${p.infamy}</strong>
          </div>
        </div>
      </div>

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">Aile Üyeleri & Hanedan Konseyi</div>
      ${
        p.family.length === 0
          ? `<div class="px-card" style="font-size:12.5px; color:var(--text-muted);">
              Henüz evlenmedin. Başkentlerdeki <strong>Kale & Politika</strong> veya korsan/haydut üslerindeki <strong>Topluluk</strong> sekmesinden uygun adaylarla kur yapıp evlenebilir, varis sahibi olabilirsin!
              <div style="margin-top:8px; color:var(--text-gold);">Evlenebileceğin Bazı Adaylar:</div>
              ${state.candidates
                .slice(0, 4)
                .map((c) => {
                  const st = state.settlements.find((x) => x.id === c.settlementId);
                  return `<div style="margin-top:3px;">• <strong>${c.name}</strong> (${st?.name ?? ''})</div>`;
                })
                .join('')}
            </div>`
          : p.family
              .map(
                (fm, idx) => `
                <div class="px-card" style="display:flex; gap:10px; align-items:center;">
                  <canvas id="fam-m-${idx}" class="portrait-canvas" style="width:48px;height:48px;"></canvas>
                  <div style="flex:1;">
                    <div style="font-weight:700; color:var(--text-gold);">
                      ${fm.name} <span class="tag">${fm.relation === 'spouse' ? 'Eş' : 'Çocuk / Varis'} • ${fm.age} Yaş</span>
                    </div>
                    <div style="font-size:11.5px; color:var(--text-emerald); margin-top:2px;">${fm.bonusText}</div>
                    <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Sevgi: ${fm.affection}% • Özellik: ${TRAITS.find((t) => t.id === fm.trait)?.name}</div>
                  </div>
                </div>`
              )
              .join('')
      }
    </div>
  `;

  const hc = panel.querySelector('#fam-hero') as HTMLCanvasElement | null;
  const bc = panel.querySelector('#fam-banner') as HTMLCanvasElement | null;
  if (hc) drawPixelPortrait(hc, p.portrait);
  if (bc) drawPixelBanner(bc, p.banner);
  p.family.forEach((fm, idx) => {
    const c = panel.querySelector(`#fam-m-${idx}`) as HTMLCanvasElement | null;
    if (c) drawPixelPortrait(c, fm.portrait);
  });

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });
}

// ==================== 5. POLITICS & FACTIONS PANEL ====================
function renderPoliticsPanel(
  panel: HTMLElement,
  state: GameState,
  map: WorldMapData,
  cbs: PanelCallbacks
): void {
  const p = state.player;
  const ownedCount = state.settlements.filter((s) => s.playerOwned).length;
  const factionList = Object.values(state.factions).filter((f) => f.id !== 'player');

  panel.innerHTML = `
    <div class="drawer-header">
      <h2>📜 Politika & Topluluklar</h2>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-content">
      <div class="px-card">
        <div style="font-weight:700; color:var(--text-gold);">Diplomatik Konumun: ${roleLabel(p.role)}</div>
        <div style="font-size:12px; color:var(--text-muted); margin:4px 0;">
          Sahip Olduğun Toprak: <strong>${ownedCount}</strong> • Şöhret: <strong>${p.renown}</strong>
        </div>
        <div style="display:flex; gap:6px; margin-top:6px; flex-wrap:wrap;">
          ${
            p.role !== 'independent' && p.role !== 'monarch'
              ? `<button class="px-btn px-btn-sm" id="pol-leave">Bağlılıktan Ayrıl (Bağımsız Ol)</button>`
              : ''
          }
          ${
            p.role !== 'monarch'
              ? `<button class="px-btn px-btn-primary px-btn-sm" id="pol-kingdom" ${ownedCount < 1 ? 'disabled' : ''}>👑 Kendi Krallığını İlan Et (${ownedCount >= 1 ? 'Hazır!' : '1 Kale Ele Geçir'})</button>`
              : `<span class="tag tag-gold">Bağımsız Hükümdarsın!</span>`
          }
        </div>
      </div>

      ${factionList
        .map((f) => {
          const isMinority = f.kind !== 'kingdom';
          const wars = f.atWarWith.map((wid) => state.factions[wid]?.shortName).join(', ');
          return `
            <div class="px-card">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <div>
                  <span style="color:${f.color};">■</span> <strong>${f.name}</strong>
                  ${isMinority ? `<span class="tag tag-red">AZINLIK • KATILINABİLİR</span>` : ''}
                </div>
                <span class="tag ${f.relation >= 20 ? 'tag-green' : f.relation <= -20 ? 'tag-red' : ''}">İlişki: ${f.relation}</span>
              </div>
              <div style="font-size:11.5px; color:var(--text-muted); margin:4px 0;">
                Lider: ${f.leaderName} • Uzmanlık: ${f.specialty}
                ${wars ? `<br><span style="color:#e58b88;">Savaşta: ${wars}</span>` : ''}
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="px-btn px-btn-sm" data-gift="${f.id}" ${p.gold < 60 ? 'disabled' : ''}>🎁 Hediye (-60D, +15 İlişki)</button>
                ${
                  f.relation <= -20
                    ? `<button class="px-btn px-btn-primary px-btn-sm" data-peace="${f.id}" ${p.gold < 120 ? 'disabled' : ''}>🕊 Barış İste (-120D)</button>`
                    : ''
                }
              </div>
            </div>`;
        })
        .join('')}
    </div>
  `;

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });

  panel.querySelector('#pol-leave')?.addEventListener('click', () => {
    p.role = 'independent';
    p.allegiance = null;
    p.mercenaryPay = 0;
    sfx.click();
    addLog(state, 'Eski bağlılığından ayrılıp tekrar özgür oldun.', 'info');
    cbs.onRefresh();
  });

  panel.querySelector('#pol-kingdom')?.addEventListener('click', () => {
    if (ownedCount < 1) return;
    p.role = 'monarch';
    p.allegiance = 'player';
    for (const s of state.settlements) {
      if (s.playerOwned) s.factionId = 'player';
    }
    rebuildPoliticalBorders(map, state.settlements, getFactionColorMap(state));
    cbs.onMapBordersChanged();
    sfx.victory();
    addLog(state, `👑 ${p.houseName} Krallığı resmen ilan edildi! Harita sınırları değişti!`, 'good');
    cbs.onRefresh();
  });

  panel.querySelectorAll('[data-gift]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-gift') as FactionId;
      if (p.gold < 60) return;
      p.gold -= 60;
      state.factions[fid].relation = Math.min(100, state.factions[fid].relation + 15);
      sfx.coin();
      addLog(state, `${state.factions[fid].shortName} elçilerine hediye gönderdin (+15 İlişki).`, 'good');
      cbs.onRefresh();
    });
  });

  panel.querySelectorAll('[data-peace]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fid = btn.getAttribute('data-peace') as FactionId;
      if (p.gold < 120) return;
      p.gold -= 120;
      state.factions[fid].relation = 0;
      sfx.coin();
      addLog(state, `${state.factions[fid].name} ile barış yapıldı!`, 'good');
      cbs.onRefresh();
    });
  });
}

// ==================== 6. QUESTS & LOG PANEL ====================
function renderQuestsPanel(panel: HTMLElement, state: GameState, cbs: PanelCallbacks): void {
  panel.innerHTML = `
    <div class="drawer-header">
      <h2>📖 Görevler & Sefer Günlüğü</h2>
      <button class="px-btn px-btn-sm" id="dr-close">✕</button>
    </div>
    <div class="drawer-content">
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button class="px-btn px-btn-primary px-btn-sm" id="q-save">💾 Oyunu Kaydet</button>
        <button class="px-btn px-btn-danger px-btn-sm" id="q-new">↺ Yeni Karakter Oluştur</button>
      </div>

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">Aktif Hedefler</div>
      ${state.quests
        .map(
          (q) => `
          <div class="px-card" style="opacity:${q.completed ? 0.65 : 1};">
            <div style="font-weight:700; color:${q.completed ? 'var(--text-emerald)' : 'var(--text-gold)'};">
              ${q.completed ? '✔' : '◆'} ${q.title}
            </div>
            <div style="font-size:12px; color:var(--text-muted); margin-top:3px;">${q.desc}</div>
            <div style="font-size:11px; margin-top:4px;">Ödül: +${q.rewardGold} Dinar, +${q.rewardRenown} Şöhret</div>
          </div>`
        )
        .join('')}

      <div style="font-size:12px; color:var(--text-gold); text-transform:uppercase;">Son Olaylar</div>
      <div class="px-card" style="display:flex; flex-direction:column; gap:5px; font-size:12px;">
        ${state.logs
          .slice(0, 15)
          .map((l) => `<div><span style="color:var(--text-muted);">[Gün ${l.day}]</span> ${l.text}</div>`)
          .join('')}
      </div>
    </div>
  `;

  panel.querySelector('#dr-close')?.addEventListener('click', () => {
    sfx.click();
    cbs.onClose();
  });
  panel.querySelector('#q-save')?.addEventListener('click', () => {
    saveGame(state);
    sfx.coin();
    addLog(state, 'Oyun kaydedildi.', 'good');
    cbs.onRefresh();
  });
  panel.querySelector('#q-new')?.addEventListener('click', () => {
    clearSavedGame();
    cbs.onRestartNewGame();
  });
}

function roleLabel(role: GameState['player']['role']): string {
  switch (role) {
    case 'independent':
      return 'Özgür Gezgin';
    case 'mercenary':
      return 'Paralı Asker';
    case 'vassal':
      return 'Derebeyi (Vasal)';
    case 'bandit_member':
      return 'Kara Orman Haydudu';
    case 'pirate_member':
      return 'Kızıl Yelken Korsanı';
    case 'monarch':
      return 'Bağımsız Hükümdar';
  }
}
