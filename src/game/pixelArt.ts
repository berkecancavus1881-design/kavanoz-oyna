import type { BannerConfig, PortraitConfig, SigilId, UnitTypeId, ShipTypeId } from './types';

// Crisp pixel-art portrait, banner, unit, and ship sprite drawers

export function drawPixelPortrait(canvas: HTMLCanvasElement, p: PortraitConfig): void {
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Backdrop
  px(0, 0, 16, 16, '#1a2028');
  px(1, 1, 14, 14, '#232a34');

  // Tunic / Shoulders
  px(3, 12, 10, 4, p.tunicColor);
  px(4, 11, 8, 2, p.tunicColor);
  px(6, 12, 4, 4, '#2a241d'); // collar/strap
  px(7, 12, 2, 1, '#c89b3c'); // clasp

  // Neck & Head
  px(6, 10, 4, 2, p.skinColor);
  px(5, 4, 6, 7, p.skinColor);
  px(4, 5, 8, 5, p.skinColor);

  // Shading on face
  px(4, 9, 1, 1, 'rgba(0,0,0,0.2)');
  px(11, 9, 1, 1, 'rgba(0,0,0,0.2)');

  // Eyes
  px(6, 7, 1, 1, '#111');
  px(9, 7, 1, 1, '#111');
  // Eyebrows
  px(5, 6, 2, 1, p.hairColor);
  px(9, 6, 2, 1, p.hairColor);

  // Hair styles
  if (p.hairStyle === 0) {
    // Short crop
    px(4, 3, 8, 2, p.hairColor);
    px(4, 5, 1, 2, p.hairColor);
    px(11, 5, 1, 2, p.hairColor);
  } else if (p.hairStyle === 1) {
    // Long flowing
    px(4, 3, 8, 2, p.hairColor);
    px(3, 4, 2, 7, p.hairColor);
    px(11, 4, 2, 7, p.hairColor);
  } else if (p.hairStyle === 2) {
    // Warrior braid / tousled
    px(4, 2, 8, 3, p.hairColor);
    px(3, 4, 1, 5, p.hairColor);
    px(12, 4, 1, 5, p.hairColor);
  }
  // style 3 = shaved/bald

  // Beard styles
  if (p.beardStyle === 1) {
    // Goatee
    px(7, 9, 2, 2, p.hairColor);
  } else if (p.beardStyle === 2) {
    // Full beard
    px(5, 9, 6, 3, p.hairColor);
    px(6, 11, 4, 1, p.hairColor);
  } else if (p.beardStyle === 3) {
    // Mustache
    px(6, 9, 4, 1, p.hairColor);
  }

  // Headgear
  if (p.headgear === 1) {
    // Hood
    px(3, 2, 10, 3, '#3c342a');
    px(3, 4, 2, 6, '#3c342a');
    px(11, 4, 2, 6, '#3c342a');
  } else if (p.headgear === 2) {
    // Iron Helm
    px(4, 2, 8, 3, '#8b95a3');
    px(5, 1, 6, 1, '#b6c0ce');
    px(7, 4, 2, 4, '#6a7482'); // nasal guard
  } else if (p.headgear === 3) {
    // Circlet / Crown
    px(4, 3, 8, 2, '#d8af4e');
    px(4, 2, 2, 1, '#f3d27a');
    px(7, 2, 2, 1, '#f3d27a');
    px(10, 2, 2, 1, '#f3d27a');
  } else if (p.headgear === 4) {
    // Corsair Bandana
    px(4, 3, 8, 2, '#9e2b2b');
    px(11, 4, 2, 3, '#7d1e1e');
  }
}

const SIGIL_BITMAPS: Record<SigilId, string[]> = {
  wolf: [
    '01000010',
    '01100110',
    '01111110',
    '11011011',
    '11111111',
    '01100110',
    '00111100',
    '00011000',
  ],
  eagle: [
    '00011000',
    '11011011',
    '11111111',
    '01111110',
    '00111100',
    '00011000',
    '00111100',
    '01000010',
  ],
  anchor: [
    '00011000',
    '00100100',
    '00011000',
    '01111110',
    '00011000',
    '10011001',
    '11011011',
    '01111110',
  ],
  sword: [
    '00011000',
    '00011000',
    '00011000',
    '00011000',
    '00011000',
    '01111110',
    '00011000',
    '00111100',
  ],
  lion: [
    '01100110',
    '11111111',
    '11011011',
    '11111111',
    '01111110',
    '00111100',
    '01100110',
    '01000010',
  ],
  crescent: [
    '00111100',
    '01110000',
    '11100000',
    '11100010',
    '11100000',
    '01110000',
    '00111100',
    '00000000',
  ],
  skull: [
    '00111100',
    '01111110',
    '11011011',
    '11011011',
    '01111110',
    '00101100',
    '00111100',
    '00000000',
  ],
};

export function drawPixelBanner(canvas: HTMLCanvasElement, b: BannerConfig): void {
  canvas.width = 12;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 12, 16);

  // Pole
  ctx.fillStyle = '#8b6a3e';
  ctx.fillRect(0, 0, 12, 1);

  // Shield/Banner cloth
  ctx.fillStyle = b.bgColor;
  ctx.fillRect(1, 1, 10, 11);
  ctx.fillRect(2, 12, 8, 2);
  ctx.fillRect(4, 14, 4, 1);
  ctx.fillRect(5, 15, 2, 1);

  // Trim
  ctx.fillStyle = b.fgColor;
  ctx.fillRect(1, 1, 10, 1);

  // Sigil
  const map = SIGIL_BITMAPS[b.sigil];
  for (let r = 0; r < map.length; r++) {
    for (let c = 0; c < map[r].length; c++) {
      if (map[r][c] === '1') {
        ctx.fillRect(2 + c, 3 + r, 1, 1);
      }
    }
  }
}

// Draw pixel unit sprite on tactical hex canvas centered at (cx, cy) with pixel size s
export function drawPixelUnit(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  type: UnitTypeId,
  teamColor: string,
  facingRight: boolean
): void {
  const dir = facingRight ? 1 : -1;
  const px = (dx: number, dy: number, w: number, h: number, color: string) => {
    const rx = facingRight ? cx + dx * s : cx - (dx + w) * s;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(rx), Math.round(cy + dy * s), Math.ceil(w * s), Math.ceil(h * s));
  };

  // Ground shadow
  px(-4, 5, 8, 2, 'rgba(0,0,0,0.4)');

  if (type === 'heavy_cavalry' || type === 'horse_archer') {
    // Pixel Horse
    const horseColor = type === 'heavy_cavalry' ? '#5e432c' : '#8c6742';
    px(-5, 0, 9, 4, horseColor);
    px(2, -3, 3, 4, horseColor); // neck/head
    px(4, -2, 2, 2, horseColor); // snout
    px(-5, 4, 2, 3, '#3b2818'); // hind leg
    px(2, 4, 2, 3, '#3b2818'); // front leg
    if (type === 'heavy_cavalry') {
      px(-4, 0, 7, 2, teamColor); // barding
    }
    // Rider
    px(-2, -5, 4, 5, teamColor);
    px(-1, -8, 3, 3, '#d7b28e');
    px(-2, -9, 4, 2, type === 'heavy_cavalry' ? '#b8c4d1' : '#5e4228');
    if (type === 'heavy_cavalry') {
      // Lance
      px(2, -4, 7, 1, '#d8d8d8');
      px(7, -5, 2, 2, teamColor);
    } else {
      // Bow
      px(2, -6, 1, 5, '#b6854c');
      px(3, -5, 1, 3, '#eee');
    }
  } else {
    // Infantry legs
    px(-2, 2, 2, 4, '#2a241e');
    px(1, 2, 2, 4, '#2a241e');
    // Torso
    px(-3, -3, 6, 5, teamColor);
    // Head
    px(-2, -6, 4, 3, '#dfb995');

    if (type === 'peasant_militia') {
      px(-2, -7, 4, 1, '#6b533b');
      // Pitchfork / spear
      px(3, -7, 1, 10, '#8d6c45');
      px(2, -8, 3, 1, '#a9b3be');
    } else if (type === 'shield_infantry') {
      px(-2, -8, 4, 2, '#9ba6b4'); // helm
      // Big shield
      px(2, -3, 3, 6, '#c79b43');
      px(3, -2, 1, 4, teamColor);
      // Sword
      px(-5, -4, 2, 1, '#d4dde8');
      px(-5, -6, 1, 3, '#d4dde8');
    } else if (type === 'pikeman') {
      px(-2, -8, 4, 2, '#85909e');
      // Long pike
      px(2, -9, 1, 13, '#8c693e');
      px(2, -11, 2, 2, '#dce5ef');
    } else if (type === 'archer') {
      px(-2, -8, 4, 2, '#3d5c3a'); // hood
      px(3, -6, 1, 7, '#a87842'); // longbow
      px(4, -5, 1, 5, '#e8e0cf');
      px(-4, -4, 1, 4, '#7d5228'); // quiver
    } else if (type === 'bandit_raider') {
      px(-2, -8, 4, 2, '#2d2926'); // dark hood
      px(3, -5, 2, 6, '#b8c0c8'); // axe
      px(4, -6, 2, 3, '#d0d7de');
    } else if (type === 'sea_marine') {
      px(-2, -7, 4, 2, '#9c2d2d'); // bandana
      px(3, -4, 3, 1, '#dbe3ec'); // cutlass
      px(5, -6, 1, 3, '#dbe3ec');
    }
  }
  void dir;
}

// Draw pixel medieval ship sprite on tactical naval hex canvas
export function drawPixelShip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  type: ShipTypeId,
  teamColor: string,
  facingRight: boolean
): void {
  const px = (dx: number, dy: number, w: number, h: number, color: string) => {
    const rx = facingRight ? cx + dx * s : cx - (dx + w) * s;
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(rx), Math.round(cy + dy * s), Math.ceil(w * s), Math.ceil(h * s));
  };

  // Water wake
  px(-8, 4, 16, 2, 'rgba(180,230,255,0.35)');

  if (type === 'skiff') {
    px(-5, 1, 10, 3, '#7b5533');
    px(-4, 3, 8, 1, '#543820');
    px(0, -6, 1, 7, '#5c3f24');
    px(1, -5, 4, 4, '#ede2cc');
    px(1, -4, 4, 1, teamColor);
  } else if (type === 'galley') {
    // Sleek long hull + brass ram
    px(-8, 1, 15, 3, '#6b4728');
    px(-7, 3, 13, 1, '#472e19');
    px(7, 2, 3, 1, '#d4a947'); // ram prow
    // Oars
    px(-5, 4, 1, 2, '#c49b6c');
    px(-2, 4, 1, 2, '#c49b6c');
    px(1, 4, 1, 2, '#c49b6c');
    px(4, 4, 1, 2, '#c49b6c');
    // Lateen sail
    px(0, -8, 1, 9, '#543820');
    px(-4, -7, 8, 5, '#efe6d5');
    px(-3, -5, 6, 2, teamColor);
  } else if (type === 'cog') {
    // Heavy merchant/troop cog with castles
    px(-7, 0, 14, 4, '#704b2b');
    px(-7, -2, 3, 2, '#5a3a20'); // stern castle
    px(4, -2, 3, 2, '#5a3a20');  // forecastle
    px(0, -9, 1, 9, '#4a311b');
    px(-4, -8, 8, 6, '#f2e8d4');
    px(-2, -7, 4, 4, teamColor);
  } else if (type === 'caravel') {
    // Two-masted sleek ocean vessel
    px(-7, 1, 14, 3, '#7c5330');
    px(-7, -1, 4, 2, '#624024');
    px(-2, -9, 1, 10, '#4f341c');
    px(3, -7, 1, 8, '#4f341c');
    px(-5, -8, 6, 5, '#f6efe0');
    px(1, -6, 5, 4, '#efe4ce');
    px(-4, -6, 4, 2, teamColor);
    px(2, -5, 3, 1, teamColor);
  } else {
    // Corsair Xebec
    px(-8, 1, 16, 3, '#3b2b22');
    px(7, 0, 2, 2, '#b63838');
    px(-3, -9, 1, 10, '#2e2018');
    px(2, -8, 1, 9, '#2e2018');
    px(-6, -8, 6, 5, '#2b2421');
    px(0, -7, 6, 4, '#2b2421');
    px(-4, -6, 3, 2, teamColor);
    px(2, -6, 2, 2, '#e8dcc4');
  }
}
