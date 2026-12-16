import type { BannerConfig, OriginId, PortraitConfig, SigilId, TraitId } from '../game/types';
import { ORIGINS, STARTING_REGIONS, TRAITS } from '../game/data';
import { drawPixelBanner, drawPixelPortrait } from '../game/pixelArt';
import { computeCharacterStats, type NewGameConfig } from '../game/worldSim';
import { sfx } from '../game/sound';

const SKIN_COLORS = ['#f0cdb0', '#dfb48c', '#c99567', '#9e6b43'];
const HAIR_COLORS = ['#1d1612', '#52341e', '#99652f', '#a63820', '#c7a763'];
const BANNER_COLORS = ['#9e2b2b', '#2b598a', '#2c7548', '#a67b26', '#2e2b33', '#1f706b', '#874523'];
const SIGILS: { id: SigilId; label: string }[] = [
  { id: 'wolf', label: 'Kurt' },
  { id: 'eagle', label: 'Kartal' },
  { id: 'anchor', label: 'Çapa' },
  { id: 'sword', label: 'Kılıç' },
  { id: 'lion', label: 'Aslan' },
  { id: 'crescent', label: 'Hilal' },
  { id: 'skull', label: 'Kurukafa' },
];

export function mountCharacterCreator(
  root: HTMLElement,
  hasSave: boolean,
  onStartNew: (cfg: NewGameConfig) => void,
  onContinueSave: () => void
): void {
  let name = 'Alparslan';
  let houseName = 'Demirkan';
  let origin: OriginId = 'peasant';
  let traits: TraitId[] = ['brave', 'strategist'];
  let startSettlementId = 'constantinople';

  const portrait: PortraitConfig = {
    skinColor: SKIN_COLORS[1],
    hairColor: HAIR_COLORS[0],
    hairStyle: 0,
    beardStyle: 1,
    headgear: 2,
    tunicColor: BANNER_COLORS[0],
  };

  const banner: BannerConfig = {
    bgColor: BANNER_COLORS[0],
    fgColor: '#e7c16b',
    sigil: 'wolf',
  };

  const screen = document.createElement('div');
  screen.className = 'creator-screen';
  root.innerHTML = '';
  root.appendChild(screen);

  const render = () => {
    const stats = computeCharacterStats(origin, traits);
    portrait.tunicColor = banner.bgColor;

    screen.innerHTML = `
      <div class="px-panel creator-shell">
        <header class="creator-header">
          <div class="creator-title-group">
            <h1>⚔ DEMİR VE DENİZ</h1>
            <p>Orta Çağ Piksel Açık Dünya • Beş Parasız Başla, Kendi Ordunu, Donanmanı ve Hanedanını Kur</p>
          </div>
          ${
            hasSave
              ? `<button class="px-btn px-btn-primary" id="cc-continue">▶ Kayıtlı Oyuna Devam Et</button>`
              : `<span class="tag tag-gold">0 Dinar • Sıfırdan Başlangıç</span>`
          }
        </header>

        <div class="creator-body">
          <!-- LEFT COLUMN: PIXEL PORTRAIT, BANNER & LIVE STATS -->
          <div class="creator-preview">
            <div class="portrait-box">
              <div class="portrait-canvases">
                <canvas id="cc-portrait" class="portrait-canvas"></canvas>
                <canvas id="cc-banner" class="banner-canvas"></canvas>
              </div>
              <div style="width:100%; display:flex; flex-direction:column; gap:6px;">
                <input id="cc-name" class="px-input" placeholder="Karakter Adı" value="${name}" maxlength="20" />
                <input id="cc-house" class="px-input" placeholder="Hanedan Adı" value="${houseName}" maxlength="20" />
              </div>

              <div style="width:100%; display:grid; grid-template-columns:1fr 1fr; gap:5px;">
                <button class="px-btn px-btn-sm" id="cc-hair">Saç Değiştir</button>
                <button class="px-btn px-btn-sm" id="cc-beard">Sakal Değiştir</button>
                <button class="px-btn px-btn-sm" id="cc-helm">Başlık Değiştir</button>
                <button class="px-btn px-btn-sm" id="cc-sigil">Arma: ${SIGILS.find((s) => s.id === banner.sigil)?.label}</button>
              </div>

              <div style="width:100%;">
                <div style="font-size:11px; color:var(--text-muted); margin-bottom:4px;">Ten & Sancak Rengi</div>
                <div class="swatch-row" style="margin-bottom:6px;">
                  ${SKIN_COLORS.map(
                    (c) => `<button class="swatch ${portrait.skinColor === c ? 'selected' : ''}" data-skin="${c}" style="background:${c}"></button>`
                  ).join('')}
                </div>
                <div class="swatch-row">
                  ${BANNER_COLORS.map(
                    (c) => `<button class="swatch ${banner.bgColor === c ? 'selected' : ''}" data-bcol="${c}" style="background:${c}"></button>`
                  ).join('')}
                </div>
              </div>
            </div>

            <div class="px-card">
              <div class="creator-section-title">Karakter Yetenekleri</div>
              ${renderStatBar('Savaş Taktiği', stats.tactics)}
              ${renderStatBar('Liderlik & Bağ', stats.leadership)}
              ${renderStatBar('Denizcilik', stats.seamanship)}
              ${renderStatBar('Politika & İkna', stats.diplomacy)}
              ${renderStatBar('Ticaret', stats.trade)}
              ${renderStatBar('Kurnazlık', stats.guile)}
            </div>
          </div>

          <!-- RIGHT COLUMN: ORIGIN, PERSONALITY TRAITS, STARTING REGION -->
          <div>
            <div class="creator-section-title">
              <span>1. Geçmişin (Nasıl Büyüdün?)</span>
              <span class="tag">Beş Parasız: 0 Dinar</span>
            </div>
            <div class="choice-grid">
              ${ORIGINS.map(
                (o) => `
                <button class="choice-card ${origin === o.id ? 'selected' : ''}" data-origin="${o.id}">
                  <div class="choice-card-title">${o.name}</div>
                  <div class="choice-card-desc">${o.desc}</div>
                  <div class="choice-card-bonus">${o.bonusText}</div>
                </button>`
              ).join('')}
            </div>

            <div class="creator-section-title">
              <span>2. Karakteristik Özellikler (2 Adet Seç)</span>
              <span class="tag tag-gold">${traits.length} / 2 Seçili</span>
            </div>
            <div class="choice-grid">
              ${TRAITS.map(
                (t) => `
                <button class="choice-card ${traits.includes(t.id) ? 'selected' : ''}" data-trait="${t.id}">
                  <div class="choice-card-title">${t.name}</div>
                  <div class="choice-card-desc">${t.desc}</div>
                  <div class="choice-card-bonus">${t.bonusText}</div>
                </button>`
              ).join('')}
            </div>

            <div class="creator-section-title">
              <span>3. Başlangıç Bölgesi (Avrupa, Akdeniz & Orta Doğu)</span>
            </div>
            <div class="choice-grid">
              ${STARTING_REGIONS.map(
                (r) => `
                <button class="choice-card ${startSettlementId === r.id ? 'selected' : ''}" data-region="${r.id}">
                  <div class="choice-card-title">${r.name}</div>
                  <div class="choice-card-desc">${r.desc}</div>
                </button>`
              ).join('')}
            </div>
          </div>
        </div>

        <footer class="creator-footer">
          <div style="font-size:12.5px; color:var(--text-muted);">
            İpucu: <strong>0 Dinar</strong> ile başlarsın. İlk akçeni handa çalışarak, arena düellosuyla veya küçük çapulcuları yenerek kazan!
          </div>
          <button class="px-btn px-btn-primary" id="cc-start" style="font-size:15px; padding:10px 22px;">
            ⚔ Yolculuğa Başla
          </button>
        </footer>
      </div>
    `;

    // Draw live pixel portrait & banner
    const pCanvas = screen.querySelector('#cc-portrait') as HTMLCanvasElement;
    const bCanvas = screen.querySelector('#cc-banner') as HTMLCanvasElement;
    if (pCanvas) drawPixelPortrait(pCanvas, portrait);
    if (bCanvas) drawPixelBanner(bCanvas, banner);

    // Events
    screen.querySelector('#cc-continue')?.addEventListener('click', () => {
      sfx.click();
      onContinueSave();
    });

    const nameIn = screen.querySelector('#cc-name') as HTMLInputElement;
    const houseIn = screen.querySelector('#cc-house') as HTMLInputElement;
    nameIn?.addEventListener('input', () => (name = nameIn.value));
    houseIn?.addEventListener('input', () => (houseName = houseIn.value));

    screen.querySelector('#cc-hair')?.addEventListener('click', () => {
      portrait.hairStyle = (portrait.hairStyle + 1) % 4;
      portrait.hairColor = HAIR_COLORS[(HAIR_COLORS.indexOf(portrait.hairColor) + 1) % HAIR_COLORS.length];
      sfx.click();
      render();
    });
    screen.querySelector('#cc-beard')?.addEventListener('click', () => {
      portrait.beardStyle = (portrait.beardStyle + 1) % 4;
      sfx.click();
      render();
    });
    screen.querySelector('#cc-helm')?.addEventListener('click', () => {
      portrait.headgear = (portrait.headgear + 1) % 5;
      sfx.click();
      render();
    });
    screen.querySelector('#cc-sigil')?.addEventListener('click', () => {
      const idx = SIGILS.findIndex((s) => s.id === banner.sigil);
      banner.sigil = SIGILS[(idx + 1) % SIGILS.length].id;
      sfx.click();
      render();
    });

    screen.querySelectorAll('[data-skin]').forEach((el) => {
      el.addEventListener('click', () => {
        portrait.skinColor = el.getAttribute('data-skin')!;
        sfx.click();
        render();
      });
    });
    screen.querySelectorAll('[data-bcol]').forEach((el) => {
      el.addEventListener('click', () => {
        banner.bgColor = el.getAttribute('data-bcol')!;
        sfx.click();
        render();
      });
    });

    screen.querySelectorAll('[data-origin]').forEach((el) => {
      el.addEventListener('click', () => {
        origin = el.getAttribute('data-origin') as OriginId;
        sfx.click();
        render();
      });
    });

    screen.querySelectorAll('[data-trait]').forEach((el) => {
      el.addEventListener('click', () => {
        const tid = el.getAttribute('data-trait') as TraitId;
        if (traits.includes(tid)) {
          if (traits.length > 1) traits = traits.filter((x) => x !== tid);
        } else {
          const tDef = TRAITS.find((x) => x.id === tid);
          if (tDef?.incompatibleWith) {
            traits = traits.filter((x) => x !== tDef.incompatibleWith);
          }
          if (traits.length >= 2) traits.shift();
          traits.push(tid);
        }
        sfx.click();
        render();
      });
    });

    screen.querySelectorAll('[data-region]').forEach((el) => {
      el.addEventListener('click', () => {
        startSettlementId = el.getAttribute('data-region')!;
        sfx.click();
        render();
      });
    });

    screen.querySelector('#cc-start')?.addEventListener('click', () => {
      sfx.horn();
      onStartNew({
        name: name.trim() || 'Gezgin',
        houseName: houseName.trim() || 'Demir',
        origin,
        traits: [...traits],
        startSettlementId,
        portrait: { ...portrait },
        banner: { ...banner },
      });
    });
  };

  render();
}

function renderStatBar(label: string, val: number): string {
  const pct = Math.min(100, (val / 12) * 100);
  return `
    <div class="stat-bar-row">
      <span>${label}</span>
      <div style="display:flex; align-items:center; gap:6px;">
        <div class="stat-track"><div class="stat-fill" style="width:${pct}%"></div></div>
        <strong style="width:18px; text-align:right; font-family:var(--font-mono); color:var(--text-gold);">${val}</strong>
      </div>
    </div>
  `;
}
