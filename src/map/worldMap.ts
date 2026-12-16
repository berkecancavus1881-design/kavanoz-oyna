import type { FactionId, Settlement, TerrainType } from '../game/types';

export const MAP_W = 360;
export const MAP_H = 210;

const LON_MIN = -12;
const LON_MAX = 50;
const LAT_MAX = 63;
const LAT_MIN = 24;

export function geoToMap(lon: number, lat: number): [number, number] {
  const x = Math.round(((lon - LON_MIN) / (LON_MAX - LON_MIN)) * (MAP_W - 1));
  const y = Math.round(((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * (MAP_H - 1));
  return [
    Math.max(1, Math.min(MAP_W - 2, x)),
    Math.max(1, Math.min(MAP_H - 2, y)),
  ];
}

// Point in polygon test for rasterizing authentic Europe / Mediterranean / MENA landmass
function pointInPoly(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Deterministic pseudo-random hash for crisp pixel dithering & biomes
function hash2d(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, scale: number): number {
  const sx = x / scale;
  const sy = y / scale;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const fx = sx - ix;
  const fy = sy - iy;
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return a * (1 - ux) * (1 - uy) + b * ux * (1 - uy) + c * (1 - ux) * uy + d * ux * uy;
}

// Authentic simplified geographic polygons in (lon, lat)
const LAND_POLYGONS_GEO: [number, number][][] = [
  // Mainland Europe + Western Russia + Balkans + Anatolia + Middle East
  [
    [-9.4, 38.7], [-9.2, 42.9], [-2.0, 43.4], [-1.3, 46.2], [-4.7, 48.4],
    [-1.7, 49.6], [2.0, 51.0], [5.0, 53.3], [8.5, 54.0], [8.3, 57.1],
    [10.6, 57.6], [10.8, 54.2], [14.5, 54.0], [18.8, 54.6], [21.0, 56.0],
    [24.2, 57.2], [24.6, 59.5], [29.5, 60.0], [32.0, 63.5], [52.0, 63.5],
    [52.0, 23.0], [38.5, 23.0], [35.0, 28.0], [34.2, 31.3], [35.4, 33.8],
    [35.9, 36.1], [35.0, 36.8], [32.8, 36.1], [30.4, 36.4], [27.3, 37.0],
    [26.4, 39.4], [27.2, 40.3], [29.2, 40.8], [29.6, 41.2], [32.5, 41.9],
    [36.5, 41.3], [41.4, 41.6], [40.2, 43.4], [37.5, 45.0], [38.8, 47.0],
    [34.0, 46.2], [35.5, 45.2], [33.5, 44.5], [32.5, 45.5], [30.8, 46.5],
    [29.2, 45.0], [28.0, 43.1], [27.8, 41.4], [28.4, 41.0], [26.2, 40.5],
    [24.0, 40.8], [22.7, 40.4], [23.8, 38.0], [22.4, 36.6], [21.3, 38.2],
    [19.4, 40.6], [18.2, 42.6], [15.5, 44.1], [13.7, 45.6], [12.3, 45.4],
    [12.6, 44.0], [15.8, 41.8], [18.4, 40.1], [16.8, 40.4], [15.8, 38.0],
    [14.9, 40.5], [12.0, 42.0], [9.8, 44.1], [7.5, 43.8], [5.0, 43.3],
    [3.2, 42.4], [1.2, 41.1], [-0.4, 38.5], [-2.2, 36.7], [-5.5, 36.0],
    [-7.5, 37.1], [-9.0, 37.0],
  ],
  // Great Britain
  [
    [-5.5, 50.1], [-3.0, 51.3], [-4.8, 52.8], [-3.2, 53.5], [-4.8, 55.2],
    [-5.5, 57.6], [-2.0, 58.6], [-1.8, 57.1], [-2.8, 56.0], [-1.2, 54.6],
    [0.2, 53.4], [1.7, 52.5], [1.4, 51.1], [-1.2, 50.7], [-3.5, 50.3],
  ],
  // Ireland
  [
    [-9.8, 51.8], [-10.0, 53.9], [-8.0, 55.2], [-6.0, 55.1], [-6.1, 53.3],
    [-6.4, 52.2], [-8.5, 51.6],
  ],
  // Scandinavia (Norway + Sweden + Finland)
  [
    [5.2, 59.0], [5.0, 61.5], [8.5, 63.5], [29.0, 63.5], [27.0, 60.5],
    [21.5, 60.5], [21.0, 63.0], [18.5, 61.0], [18.2, 59.3], [16.5, 56.2],
    [13.0, 55.4], [11.5, 57.8], [10.4, 59.2], [8.0, 58.1],
  ],
  // Sicily
  [
    [12.5, 37.8], [15.6, 38.2], [15.1, 36.7], [13.5, 37.1],
  ],
  // Sardinia
  [
    [8.3, 40.9], [9.7, 41.1], [9.6, 39.0], [8.4, 39.0],
  ],
  // Corsica
  [
    [8.6, 42.7], [9.5, 42.9], [9.4, 41.4], [8.7, 41.5],
  ],
  // Crete
  [
    [23.6, 35.5], [26.2, 35.3], [26.1, 34.9], [23.6, 35.1],
  ],
  // Cyprus
  [
    [32.3, 35.1], [34.4, 35.6], [33.9, 34.8], [32.5, 34.7],
  ],
  // Balearic Islands (Pirate stronghold!)
  [
    [2.4, 39.8], [3.4, 39.8], [3.2, 39.3], [2.4, 39.3],
  ],
  // North Africa (Morocco, Algeria, Tunisia, Libya, Egypt)
  [
    [-12.5, 23.0], [-12.5, 31.0], [-9.6, 31.5], [-7.5, 33.6], [-5.8, 35.8],
    [-2.5, 35.1], [0.5, 36.0], [3.2, 36.8], [7.8, 36.9], [10.4, 37.2],
    [11.0, 35.4], [10.2, 33.8], [13.2, 32.9], [15.5, 31.4], [20.0, 32.1],
    [23.0, 32.6], [26.5, 31.4], [29.8, 31.2], [32.3, 31.2], [33.5, 30.2],
    [32.6, 29.0], [34.6, 26.5], [36.5, 23.0],
  ],
];

// Explicit sea carve-outs so strategic straits and inland seas stay crisp & navigable
const SEA_CARVEOUTS_GEO: [number, number][][] = [
  // Sea of Marmara + Bosphorus + Dardanelles navigable naval passage!
  [
    [26.0, 39.8], [27.2, 40.6], [29.2, 41.2], [29.6, 41.4],
    [29.1, 40.7], [27.6, 40.2], [26.3, 39.5],
  ],
  // Suez / Red Sea northern gulf
  [
    [32.5, 29.6], [33.4, 29.5], [35.5, 26.2], [37.5, 23.0],
    [35.2, 23.0], [33.6, 27.0],
  ],
];

// Mountain ellipses in (lon, lat, rx, ry)
const MOUNTAIN_RANGES: [number, number, number, number][] = [
  [10.0, 46.5, 4.6, 1.4],   // Alps
  [0.5, 42.6, 2.5, 0.7],    // Pyrenees
  [24.0, 46.2, 2.4, 2.0],   // Carpathians
  [20.5, 42.5, 2.2, 1.4],   // Balkans / Dinaric
  [33.5, 37.3, 4.0, 0.9],   // Taurus Mountains
  [38.5, 40.5, 3.8, 1.1],   // Pontic / Eastern Anatolia
  [44.5, 42.3, 4.0, 1.3],   // Caucasus
  [-3.5, 33.2, 5.2, 1.2],   // Atlas Mountains
  [13.5, 42.8, 1.2, 2.3],   // Apennines
  [46.5, 34.5, 2.5, 3.0],   // Zagros
];

export interface WorldMapData {
  width: number;
  height: number;
  terrain: TerrainType[];
  owner: (FactionId | null)[];
  isLand: Uint8Array;
  baseTerrainPixels: Uint8ClampedArray; // pre-rendered crisp pixel terrain RGB
  politicalPixels: Uint8ClampedArray;   // HOI political overlay RGBA
  navalPixels: Uint8ClampedArray;       // Naval bathymetry & sea lane view
}

export function createWorldMap(): WorldMapData {
  const size = MAP_W * MAP_H;
  const terrain: TerrainType[] = new Array(size);
  const owner: (FactionId | null)[] = new Array(size).fill(null);
  const isLand = new Uint8Array(size);

  const landPolys = LAND_POLYGONS_GEO.map((poly) => poly.map(([lon, lat]) => geoToMap(lon, lat)));
  const seaCarves = SEA_CARVEOUTS_GEO.map((poly) => poly.map(([lon, lat]) => geoToMap(lon, lat)));

  // Step 1: Rasterize land vs sea
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      let land = false;
      for (const poly of landPolys) {
        if (pointInPoly(x, y, poly)) {
          land = true;
          break;
        }
      }
      if (land) {
        for (const carve of seaCarves) {
          if (pointInPoly(x, y, carve)) {
            land = false;
            break;
          }
        }
      }
      // Subtle pixel coastline organic jitter (keeps coastlines crisp but natural)
      const idx = y * MAP_W + x;
      isLand[idx] = land ? 1 : 0;
    }
  }

  // Ensure Bosphorus & Gibraltar are cleanly navigable by sea (at least 2px channel)
  const carveChannel = (lon1: number, lat1: number, lon2: number, lat2: number, r: number) => {
    const [x1, y1] = geoToMap(lon1, lat1);
    const [x2, y2] = geoToMap(lon2, lat2);
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) + 1;
    for (let s = 0; s <= steps; s++) {
      const cx = Math.round(x1 + ((x2 - x1) * s) / steps);
      const cy = Math.round(y1 + ((y2 - y1) * s) / steps);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && nx < MAP_W && ny >= 0 && ny < MAP_H) {
            isLand[ny * MAP_W + nx] = 0;
          }
        }
      }
    }
  };
  carveChannel(-6.2, 35.95, -5.0, 35.95, 1); // Gibraltar
  carveChannel(26.1, 39.9, 29.3, 41.3, 1);   // Dardanelles -> Marmara -> Bosphorus

  // Step 2: Classify coastal sea vs deep sea and land biomes
  for (let y = 0; y < MAP_H; y++) {
    const lat = LAT_MAX - (y / (MAP_H - 1)) * (LAT_MAX - LAT_MIN);
    for (let x = 0; x < MAP_W; x++) {
      const lon = LON_MIN + (x / (MAP_W - 1)) * (LON_MAX - LON_MIN);
      const idx = y * MAP_W + x;

      if (!isLand[idx]) {
        // Check proximity to land for coastal shoals
        let nearLand = false;
        for (let dy = -3; dy <= 3 && !nearLand; dy++) {
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && nx < MAP_W && ny >= 0 && ny < MAP_H && isLand[ny * MAP_W + nx]) {
              if (dx * dx + dy * dy <= 10) {
                nearLand = true;
                break;
              }
            }
          }
        }
        terrain[idx] = nearLand ? 'coastal_sea' : 'deep_sea';
        continue;
      }

      const n1 = smoothNoise(x, y, 10);
      const n2 = smoothNoise(x + 91, y + 37, 5);

      // Mountains
      let isMtn = false;
      let isHill = false;
      for (const [mlon, mlat, rx, ry] of MOUNTAIN_RANGES) {
        const d = Math.pow((lon - mlon) / rx, 2) + Math.pow((lat - mlat) / ry, 2);
        if (d < 0.72 + (n2 - 0.5) * 0.35) {
          isMtn = true;
          break;
        }
        if (d < 1.35 + (n2 - 0.5) * 0.4) {
          isHill = true;
        }
      }

      if (isMtn) {
        terrain[idx] = 'mountain';
      } else if (lat < 31.8 && !(lon > 29.5 && lon < 32.8 && lat > 27.0)) {
        // Sahara / Libyan / Arabian desert (except fertile Nile valley)
        terrain[idx] = n1 > 0.78 ? 'hills' : 'desert';
      } else if (lon > 37 && lat < 35.5 && !(lon > 42.5 && lon < 45.5)) {
        // Syrian & Arabian desert (except Mesopotamia)
        terrain[idx] = 'desert';
      } else if (lon > 31 && lat > 44.5 && lat < 51.5) {
        terrain[idx] = 'steppe';
      } else if (lon > 29 && lon < 36 && lat > 37.8 && lat < 40.0) {
        terrain[idx] = 'steppe'; // Central Anatolian plateau
      } else if (isHill || (n1 > 0.68 && lat < 46)) {
        terrain[idx] = 'hills';
      } else if (
        (lat > 46 && n1 > 0.43) ||
        (lat > 41 && lon > 18 && lon < 27 && n1 > 0.52) ||
        (lat > 42 && lon < 8 && n1 > 0.58)
      ) {
        terrain[idx] = 'forest';
      } else {
        terrain[idx] = 'plains';
      }
    }
  }

  const baseTerrainPixels = new Uint8ClampedArray(size * 4);
  const politicalPixels = new Uint8ClampedArray(size * 4);
  const navalPixels = new Uint8ClampedArray(size * 4);

  const mapData: WorldMapData = {
    width: MAP_W,
    height: MAP_H,
    terrain,
    owner,
    isLand,
    baseTerrainPixels,
    politicalPixels,
    navalPixels,
  };

  renderBaseTerrainBuffers(mapData);
  return mapData;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function renderBaseTerrainBuffers(map: WorldMapData): void {
  const { width, height, terrain, isLand, baseTerrainPixels, navalPixels } = map;

  const TERRAIN_COLORS: Record<TerrainType, [number, number, number]> = {
    deep_sea: [19, 46, 72],
    coastal_sea: [34, 76, 108],
    plains: [96, 128, 72],
    forest: [58, 92, 54],
    hills: [122, 114, 78],
    mountain: [110, 104, 98],
    desert: [184, 156, 104],
    steppe: [148, 140, 82],
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const t = terrain[idx];
      const base = TERRAIN_COLORS[t];
      const dither = (hash2d(x, y) - 0.5) * 14;

      let r = base[0] + dither;
      let g = base[1] + dither;
      let b = base[2] + dither;

      // Snow caps on high mountains
      if (t === 'mountain' && hash2d(x * 3, y * 3) > 0.72) {
        r = 198;
        g = 198;
        b = 202;
      }

      // Crisp 1-pixel dark coastline edge
      if (isLand[idx]) {
        const coastalEdge =
          (x > 0 && !isLand[idx - 1]) ||
          (x < width - 1 && !isLand[idx + 1]) ||
          (y > 0 && !isLand[idx - width]) ||
          (y < height - 1 && !isLand[idx + width]);
        if (coastalEdge) {
          r *= 0.62;
          g *= 0.62;
          b *= 0.62;
        }
      } else {
        // Subtle pixel wave highlights on ocean
        if ((x + y * 2) % 13 === 0 && hash2d(x, y) > 0.65) {
          r += 14;
          g += 20;
          b += 24;
        }
      }

      const o = idx * 4;
      baseTerrainPixels[o] = Math.max(0, Math.min(255, r));
      baseTerrainPixels[o + 1] = Math.max(0, Math.min(255, g));
      baseTerrainPixels[o + 2] = Math.max(0, Math.min(255, b));
      baseTerrainPixels[o + 3] = 255;

      // Naval mode highlights oceans brightly and mutes inland areas
      if (isLand[idx]) {
        navalPixels[o] = Math.round(baseTerrainPixels[o] * 0.45 + 16);
        navalPixels[o + 1] = Math.round(baseTerrainPixels[o + 1] * 0.45 + 14);
        navalPixels[o + 2] = Math.round(baseTerrainPixels[o + 2] * 0.45 + 12);
        navalPixels[o + 3] = 255;
      } else {
        navalPixels[o] = Math.min(255, Math.round(baseTerrainPixels[o] * 1.15 + 6));
        navalPixels[o + 1] = Math.min(255, Math.round(baseTerrainPixels[o + 1] * 1.25 + 10));
        navalPixels[o + 2] = Math.min(255, Math.round(baseTerrainPixels[o + 2] * 1.3 + 14));
        navalPixels[o + 3] = 255;
      }
    }
  }
}

// Recompute HOI-style territory borders whenever settlements change hands!
export function rebuildPoliticalBorders(
  map: WorldMapData,
  settlements: Settlement[],
  factionColors: Record<FactionId, string>
): void {
  const { width, height, isLand, owner, baseTerrainPixels, politicalPixels } = map;

  // Exclude outlaw hideouts/coves from painting huge empires — keep them minority enclaves!
  const territorySeeds = settlements.map((s) => ({
    x: s.x,
    y: s.y,
    factionId: s.factionId,
    weight:
      s.type === 'bandit_hideout' || s.type === 'pirate_cove'
        ? 0.22 // tiny minority enclave radius!
        : s.type === 'capital'
          ? 1.15
          : 1.0,
  }));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!isLand[idx]) {
        owner[idx] = null;
        continue;
      }
      let bestFaction: FactionId | null = null;
      let bestScore = Infinity;
      for (const seed of territorySeeds) {
        const dx = x - seed.x;
        const dy = y - seed.y;
        const dist = Math.sqrt(dx * dx + dy * dy) / seed.weight;
        if (dist < bestScore) {
          bestScore = dist;
          bestFaction = seed.factionId;
        }
      }
      owner[idx] = bestFaction;
    }
  }

  // Paint HOI-style blended political colors + sharp dark faction borders
  const rgbCache: Partial<Record<FactionId, [number, number, number]>> = {};
  for (const k of Object.keys(factionColors) as FactionId[]) {
    rgbCache[k] = hexToRgb(factionColors[k]);
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * 4;
      if (!isLand[idx]) {
        politicalPixels[o] = baseTerrainPixels[o];
        politicalPixels[o + 1] = baseTerrainPixels[o + 1];
        politicalPixels[o + 2] = baseTerrainPixels[o + 2];
        politicalPixels[o + 3] = 255;
        continue;
      }

      const fac = owner[idx];
      const fc = fac ? rgbCache[fac] ?? [120, 120, 120] : [120, 120, 120];

      const isBorder =
        (x > 0 && isLand[idx - 1] && owner[idx - 1] !== fac) ||
        (x < width - 1 && isLand[idx + 1] && owner[idx + 1] !== fac) ||
        (y > 0 && isLand[idx - width] && owner[idx - width] !== fac) ||
        (y < height - 1 && isLand[idx + width] && owner[idx + width] !== fac);

      const isCoast =
        (x > 0 && !isLand[idx - 1]) ||
        (x < width - 1 && !isLand[idx + 1]) ||
        (y > 0 && !isLand[idx - width]) ||
        (y < height - 1 && !isLand[idx + width]);

      if (isCoast) {
        politicalPixels[o] = Math.round(fc[0] * 0.35);
        politicalPixels[o + 1] = Math.round(fc[1] * 0.35);
        politicalPixels[o + 2] = Math.round(fc[2] * 0.35);
      } else if (isBorder) {
        // Crisp HOI inner border stripe
        politicalPixels[o] = Math.round(fc[0] * 0.55 + 15);
        politicalPixels[o + 1] = Math.round(fc[1] * 0.55 + 10);
        politicalPixels[o + 2] = Math.round(fc[2] * 0.55 + 10);
      } else {
        // Blend 54% faction color + 46% textured terrain so mountains/forests remain visible!
        politicalPixels[o] = Math.round(baseTerrainPixels[o] * 0.46 + fc[0] * 0.54);
        politicalPixels[o + 1] = Math.round(baseTerrainPixels[o + 1] * 0.46 + fc[1] * 0.54);
        politicalPixels[o + 2] = Math.round(baseTerrainPixels[o + 2] * 0.46 + fc[2] * 0.54);
      }
      politicalPixels[o + 3] = 255;
    }
  }
}

export function findNearestTileOfDomain(
  map: WorldMapData,
  cx: number,
  cy: number,
  wantLand: boolean,
  maxRadius = 12
): [number, number] | null {
  const sx = Math.max(0, Math.min(map.width - 1, Math.round(cx)));
  const sy = Math.max(0, Math.min(map.height - 1, Math.round(cy)));
  if (Boolean(map.isLand[sy * map.width + sx]) === wantLand) {
    return [sx, sy];
  }
  for (let r = 1; r <= maxRadius; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = sx + dx;
        const ny = sy + dy;
        if (nx >= 1 && nx < map.width - 1 && ny >= 1 && ny < map.height - 1) {
          if (Boolean(map.isLand[ny * map.width + nx]) === wantLand) {
            return [nx, ny];
          }
        }
      }
    }
  }
  return null;
}

// Fast step-towards helper that respects land vs sea domain!
export function stepToward(
  map: WorldMapData,
  x: number,
  y: number,
  tx: number,
  ty: number,
  speed: number,
  domain: 'land' | 'sea'
): { x: number; y: number; arrived: boolean; blocked: boolean } {
  const dx = tx - x;
  const dy = ty - y;
  const dist = Math.hypot(dx, dy);
  if (dist <= speed) {
    return { x: tx, y: ty, arrived: true, blocked: false };
  }

  const wantLand = domain === 'land';
  const baseAngle = Math.atan2(dy, dx);
  const candidateAngles = [0, 0.38, -0.38, 0.78, -0.78, 1.2, -1.2, 1.65, -1.65];

  for (const offset of candidateAngles) {
    const ang = baseAngle + offset;
    const nx = x + Math.cos(ang) * speed;
    const ny = y + Math.sin(ang) * speed;
    const ix = Math.round(nx);
    const iy = Math.round(ny);
    if (ix < 1 || ix >= map.width - 1 || iy < 1 || iy >= map.height - 1) continue;
    const tileIsLand = map.isLand[iy * map.width + ix] === 1;
    if (tileIsLand === wantLand) {
      return { x: nx, y: ny, arrived: false, blocked: false };
    }
  }

  return { x, y, arrived: false, blocked: true };
}
