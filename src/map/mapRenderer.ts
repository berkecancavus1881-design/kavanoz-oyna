import type { GameState, Settlement, WorldEntity } from '../game/types';
import type { WorldMapData } from './worldMap';

export interface Camera {
  x: number; // world x at center of screen
  y: number; // world y at center of screen
  zoom: number; // screen pixels per map pixel (e.g., 3.5 .. 12)
}

export class WorldMapRenderer {
  private offscreen: HTMLCanvasElement;
  private offCtx: CanvasRenderingContext2D;
  private cachedMode: string = '';
  private dirty = true;

  constructor(private map: WorldMapData) {
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = map.width;
    this.offscreen.height = map.height;
    const ctx = this.offscreen.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.offCtx = ctx;
  }

  public markDirty(): void {
    this.dirty = true;
  }

  private syncOffscreen(mode: GameState['mapMode']): void {
    if (!this.dirty && this.cachedMode === mode) return;
    const img = this.offCtx.createImageData(this.map.width, this.map.height);
    const src =
      mode === 'political'
        ? this.map.politicalPixels
        : mode === 'naval'
          ? this.map.navalPixels
          : this.map.baseTerrainPixels;
    img.data.set(src);
    this.offCtx.putImageData(img, 0, 0);
    this.cachedMode = mode;
    this.dirty = false;
  }

  public screenToWorld(
    sx: number,
    sy: number,
    canvasW: number,
    canvasH: number,
    cam: Camera
  ): [number, number] {
    const wx = (sx - canvasW / 2) / cam.zoom + cam.x;
    const wy = (sy - canvasH / 2) / cam.zoom + cam.y;
    return [wx, wy];
  }

  public worldToScreen(
    wx: number,
    wy: number,
    canvasW: number,
    canvasH: number,
    cam: Camera
  ): [number, number] {
    const sx = (wx - cam.x) * cam.zoom + canvasW / 2;
    const sy = (wy - cam.y) * cam.zoom + canvasH / 2;
    return [sx, sy];
  }

  public render(
    canvas: HTMLCanvasElement,
    state: GameState,
    cam: Camera,
    timeSec: number,
    hoveredSettlement: Settlement | null,
    hoveredEntity: WorldEntity | null
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cw = canvas.width;
    const ch = canvas.height;

    this.syncOffscreen(state.mapMode);

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0c1f30';
    ctx.fillRect(0, 0, cw, ch);

    // Draw crisp pixelated HOI world map
    const [left, top] = this.worldToScreen(0, 0, cw, ch, cam);
    const drawW = this.map.width * cam.zoom;
    const drawH = this.map.height * cam.zoom;
    ctx.drawImage(this.offscreen, Math.round(left), Math.round(top), Math.round(drawW), Math.round(drawH));

    // Naval trade lanes in naval mode
    if (state.mapMode === 'naval') {
      this.drawSeaLanes(ctx, state, cw, ch, cam, timeSec);
    }

    // Faction territory labels in HOI style (when zoomed out or political mode)
    if (state.mapMode === 'political') {
      this.drawFactionLabels(ctx, state, cw, ch, cam);
    }

    // Draw dotted movement path for player
    const p = state.player;
    if (Math.hypot(p.targetX - p.x, p.targetY - p.y) > 0.6) {
      const [px1, py1] = this.worldToScreen(p.x, p.y, cw, ch, cam);
      const [px2, py2] = this.worldToScreen(p.targetX, p.targetY, cw, ch, cam);
      ctx.save();
      ctx.strokeStyle = p.domain === 'sea' ? '#70c8ff' : '#f2cf72';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
      ctx.stroke();
      ctx.fillStyle = p.domain === 'sea' ? '#70c8ff' : '#f2cf72';
      ctx.fillRect(Math.round(px2 - 3), Math.round(py2 - 3), 6, 6);
      ctx.restore();
    }

    // Draw Settlements (cities, castles, ports, bandit hideouts, pirate coves)
    for (const s of state.settlements) {
      this.drawSettlement(ctx, s, state, cw, ch, cam, hoveredSettlement?.id === s.id);
    }

    // Draw anchored player fleet icon if player is on land and has ships docked at a port
    if (p.domain === 'land' && p.ships.length > 0 && p.dockedPortId) {
      const port = state.settlements.find((s) => s.id === p.dockedPortId);
      if (port && port.seaX !== undefined && port.seaY !== undefined) {
        const [sx, sy] = this.worldToScreen(port.seaX, port.seaY, cw, ch, cam);
        ctx.fillStyle = '#0e1720';
        ctx.fillRect(Math.round(sx - 6), Math.round(sy - 5), 12, 10);
        ctx.fillStyle = '#5aa9d6';
        ctx.fillRect(Math.round(sx - 4), Math.round(sy - 2), 8, 4);
        ctx.fillStyle = '#f2e8d4';
        ctx.fillRect(Math.round(sx - 1), Math.round(sy - 6), 3, 4);
      }
    }

    // Draw roaming AI entities (lords, caravans, bandits, pirates, fleets)
    for (const ent of state.entities) {
      this.drawEntity(ctx, ent, state, cw, ch, cam, timeSec, hoveredEntity?.id === ent.id);
    }

    // Draw Player Warband or Fleet
    this.drawPlayer(ctx, state, cw, ch, cam, timeSec);
  }

  private drawSeaLanes(
    ctx: CanvasRenderingContext2D,
    _state: GameState,
    cw: number,
    ch: number,
    cam: Camera,
    timeSec: number
  ): void {
    // Authentic maritime routes (lon, lat) staying strictly over Mediterranean, Black Sea & Atlantic waters!
    const routesGeo: [number, number][][] = [
      // Venice -> Adriatic -> Ionian -> Aegean -> Istanbul -> Black Sea -> Trabzon
      [[12.8, 44.8], [16.5, 42.2], [19.5, 38.5], [23.8, 36.4], [25.6, 38.8], [28.9, 40.9], [33.5, 42.6], [39.5, 41.5]],
      // Venice -> Ionian -> Alexandria -> Antioch
      [[16.5, 42.2], [18.5, 36.2], [24.0, 33.8], [29.8, 31.7], [34.5, 34.0], [35.7, 36.1]],
      // Genoa -> Tyrrhenian -> Palermo -> Tunis -> Alexandria
      [[8.9, 44.0], [11.0, 41.0], [13.5, 38.4], [10.8, 37.0], [16.5, 34.0], [24.0, 33.8]],
      // Barcelona -> Balearic Pirate Cove -> Tunis
      [[2.4, 41.0], [3.0, 39.2], [6.8, 38.0], [10.8, 37.0]],
      // Barcelona -> Gibraltar -> Lisbon -> English Channel -> London -> North Sea -> Oslo
      [[2.4, 41.0], [0.5, 37.5], [-5.4, 35.95], [-9.4, 38.6], [-10.0, 43.8], [-5.5, 49.4], [0.5, 51.2], [4.5, 55.5], [9.8, 59.2]],
    ];

    const LON_MIN = -12;
    const LON_MAX = 50;
    const LAT_MAX = 63;
    const LAT_MIN = 24;
    const toMap = (lon: number, lat: number): [number, number] => [
      ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * (this.map.width - 1),
      ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * (this.map.height - 1),
    ];

    ctx.save();
    ctx.strokeStyle = 'rgba(105, 195, 245, 0.48)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -timeSec * 12;

    for (const route of routesGeo) {
      ctx.beginPath();
      route.forEach(([lon, lat], idx) => {
        const [mx, my] = toMap(lon, lat);
        const [sx, sy] = this.worldToScreen(mx, my, cw, ch, cam);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFactionLabels(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    cw: number,
    ch: number,
    cam: Camera
  ): void {
    // Anchor HOI-style kingdom labels squarely over each realm's core heartland so they never float over sea
    const anchorsGeo: Partial<Record<string, [number, number]>> = {
      anatolia: [34.5, 39.2],
      empire: [12.0, 48.6],
      franks: [2.2, 46.8],
      iberia: [-4.2, 40.5],
      venice: [16.5, 44.3],
      maghreb: [18.5, 28.5],
      nordic: [12.5, 61.2],
    };

    const LON_MIN = -12;
    const LON_MAX = 50;
    const LAT_MAX = 63;
    const LAT_MIN = 24;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontSize = Math.max(11, Math.min(18, Math.round(cam.zoom * 2.8)));
    ctx.font = `700 ${fontSize}px "Pixelify Sans", monospace`;

    for (const [fid, coords] of Object.entries(anchorsGeo)) {
      if (!coords) continue;
      const fac = state.factions[fid as keyof typeof state.factions];
      if (!fac) continue;
      const mx = ((coords[0] - LON_MIN) / (LON_MAX - LON_MIN)) * (this.map.width - 1);
      const my = ((LAT_MAX - coords[1]) / (LAT_MAX - LAT_MIN)) * (this.map.height - 1);
      const [sx, sy] = this.worldToScreen(mx, my, cw, ch, cam);
      ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
      ctx.fillText(fac.shortName.toUpperCase(), sx + 1, sy + 1);
      ctx.fillStyle = 'rgba(246, 236, 212, 0.86)';
      ctx.fillText(fac.shortName.toUpperCase(), sx, sy);
    }
    ctx.restore();
  }

  private drawSettlement(
    ctx: CanvasRenderingContext2D,
    s: Settlement,
    state: GameState,
    cw: number,
    ch: number,
    cam: Camera,
    hovered: boolean
  ): void {
    const [sx, sy] = this.worldToScreen(s.x, s.y, cw, ch, cam);
    if (sx < -40 || sx > cw + 40 || sy < -40 || sy > ch + 40) return;

    const fac = state.factions[s.factionId];
    const p = Math.max(2, Math.round(cam.zoom * 0.45));

    // Selection halo
    if (hovered || state.player.currentSettlementId === s.id) {
      ctx.strokeStyle = '#f3d177';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(sx - p * 3.5), Math.round(sy - p * 3.5), p * 7, p * 7);
    }

    const px = (dx: number, dy: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(sx + dx * p), Math.round(sy + dy * p), Math.ceil(w * p), Math.ceil(h * p));
    };

    if (s.type === 'bandit_hideout') {
      // Dark tent & skull campfire
      px(-2, -1, 4, 3, '#1e1815');
      px(-1, -2, 2, 1, '#9e3838');
      px(2, 0, 1, 2, '#e28836'); // fire
    } else if (s.type === 'pirate_cove') {
      // Black flag cove dock
      px(-2, 0, 5, 2, '#5c3c22');
      px(-1, -3, 1, 3, '#222');
      px(0, -3, 3, 2, '#181818');
      px(1, -3, 1, 1, '#eee'); // skull dot
    } else if (s.type === 'capital' || s.type === 'city') {
      // Pixel walled city with towers & faction roof
      px(-3, -1, 6, 4, '#24201c');
      px(-3, -3, 2, 5, '#cfc5b4');
      px(1, -3, 2, 5, '#cfc5b4');
      px(-1, -2, 2, 4, '#b8ae9c');
      px(-3, -4, 2, 1, fac.color);
      px(1, -4, 2, 1, fac.color);
      if (s.type === 'capital') {
        px(-1, -5, 2, 2, '#e7c16b'); // golden spire
      }
    } else if (s.type === 'castle') {
      px(-2, -2, 5, 4, '#9a9fa8');
      px(-2, -3, 1, 1, '#c3c8d1');
      px(0, -3, 1, 1, '#c3c8d1');
      px(2, -3, 1, 1, '#c3c8d1');
      px(0, 0, 1, 2, '#2a221a');
      px(-1, -4, 3, 1, fac.color);
    } else if (s.type === 'port') {
      px(-2, -1, 4, 3, '#c8bc9e');
      px(-2, -2, 4, 1, fac.color);
      px(2, 1, 2, 1, '#5aa9d6'); // harbor dock marker
    } else {
      // Village
      px(-2, 0, 4, 2, '#a88454');
      px(-1, -1, 2, 1, '#7c4c2a');
    }

    // Coastal anchor dot for ports/coastal cities
    if (s.isCoastal && s.type !== 'pirate_cove') {
      px(-3, 2, 1, 1, '#5aa9d6');
    }

    // Label when zoomed in enough or hovered
    if (cam.zoom >= 3.8 || hovered || s.type === 'capital') {
      ctx.save();
      ctx.font = `600 ${s.type === 'capital' ? 12 : 11}px "Pixelify Sans", monospace`;
      ctx.textAlign = 'center';
      const labelY = Math.round(sy + p * 4 + 9);
      const text = s.playerOwned ? `★ ${s.name}` : s.name;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(12, 14, 18, 0.78)';
      ctx.fillRect(Math.round(sx - tw / 2 - 3), labelY - 10, Math.round(tw + 6), 13);
      ctx.fillStyle =
        s.type === 'bandit_hideout' || s.type === 'pirate_cove'
          ? '#f0948c'
          : s.playerOwned
            ? '#f3d177'
            : '#eee4d0';
      ctx.fillText(text, Math.round(sx), labelY);
      ctx.restore();
    }
  }

  private drawEntity(
    ctx: CanvasRenderingContext2D,
    ent: WorldEntity,
    state: GameState,
    cw: number,
    ch: number,
    cam: Camera,
    timeSec: number,
    hovered: boolean
  ): void {
    const [sx, sy] = this.worldToScreen(ent.x, ent.y, cw, ch, cam);
    if (sx < -24 || sx > cw + 24 || sy < -24 || sy > ch + 24) return;

    const bob = Math.sin(timeSec * 5 + ent.x) * 1.4;
    const fac = state.factions[ent.factionId];
    const p = Math.max(2, Math.round(cam.zoom * 0.36));

    const px = (dx: number, dy: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(sx + dx * p),
        Math.round(sy + bob + dy * p),
        Math.ceil(w * p),
        Math.ceil(h * p)
      );
    };

    if (ent.domain === 'sea') {
      // Pixel ship on sea
      px(-3, 0, 6, 2, ent.kind === 'pirate' ? '#2c221d' : '#6c4928');
      px(0, -4, 1, 4, '#3d2817');
      px(-2, -3, 4, 2, ent.kind === 'pirate' ? '#1e1b1a' : '#efe6d5');
      px(-1, -3, 2, 1, fac.color);
    } else {
      // Pixel warband / caravan on land
      px(-2, -1, 4, 3, fac.color);
      px(-1, -3, 2, 2, '#dfb995');
      if (ent.kind === 'bandit') {
        px(-1, -4, 2, 1, '#222');
      } else if (ent.kind === 'caravan') {
        px(-3, 0, 2, 2, '#c89b3c');
      } else {
        px(2, -4, 1, 5, '#dce5ef'); // banner spear
        px(3, -4, 2, 2, fac.color);
      }
    }

    if (hovered) {
      ctx.strokeStyle = ent.hostileToPlayer ? '#e85a56' : '#e7c16b';
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(sx - p * 4), Math.round(sy - p * 4), p * 8, p * 8);
    }
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    cw: number,
    ch: number,
    cam: Camera,
    timeSec: number
  ): void {
    const p = state.player;
    const [sx, sy] = this.worldToScreen(p.x, p.y, cw, ch, cam);
    const bob = Math.sin(timeSec * 6) * 1.5;
    const s = Math.max(2, Math.round(cam.zoom * 0.45));

    // Pulsing golden ring so player is ALWAYS immediately visible on the HOI map
    const pulse = 1 + Math.sin(timeSec * 4) * 0.15;
    ctx.strokeStyle = p.domain === 'sea' ? '#6cc7ff' : '#f3d177';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, s * 3.8 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    const px = (dx: number, dy: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(sx + dx * s),
        Math.round(sy + bob + dy * s),
        Math.ceil(w * s),
        Math.ceil(h * s)
      );
    };

    if (p.domain === 'sea') {
      // Player flagship pixel sprite
      px(-4, 0, 8, 2, '#734b28');
      px(-3, 2, 6, 1, '#4c3018');
      px(0, -5, 1, 5, '#4c3018');
      px(-3, -4, 6, 3, '#f7efe0');
      px(-2, -3, 4, 1, p.banner.bgColor);
      px(0, -6, 2, 1, p.banner.fgColor);
    } else {
      // Player mounted warband + personal banner
      px(-3, 0, 5, 2, '#69472a'); // horse
      px(-1, -3, 3, 3, p.banner.bgColor); // rider tunic
      px(-1, -5, 2, 2, p.portrait.skinColor);
      px(-1, -6, 2, 1, '#c5cfdb'); // helm
      px(2, -7, 1, 8, '#d4d8df'); // banner pole
      px(3, -7, 3, 3, p.banner.bgColor);
      px(4, -6, 1, 1, p.banner.fgColor);
    }
  }
}
