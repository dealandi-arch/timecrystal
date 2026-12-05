// Your avatar in the world: hairstyle, hair colour, skin, shirt, shirt colour, trousers and a hat. Pure data, shared by
// the creator, the game and the server (which checks a look is real before saving it).

// 24 hues x 9 shades, plus 16 greys: 232 colours.
function palette(): string[] {
  const out: string[] = [];
  const shades: [number, number][] = [[95, 85], [90, 72], [85, 62], [80, 52], [75, 44], [70, 36], [65, 28], [45, 60], [30, 45]];
  for (let h = 0; h < 24; h++) for (const [s, l] of shades) out.push(hsl(h * 15, s, l));
  for (let g = 0; g < 16; g++) out.push(hsl(0, 0, Math.round(4 + g * 6.2)));
  return out;
}
function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
export const COLORS = palette(); // 232
// 40 natural skin tones, then every colour above for fantasy skin: 272.
export const SKINS = [
  ...Array.from({ length: 40 }, (_, i) => {
    const t = i / 39;
    return hsl(18 + t * 14, 35 + t * 20, 88 - t * 70);
  }),
  ...COLORS,
];
export const HAIRS = ['Bald', 'Buzz cut', 'Short', 'Side part', 'Spiky', 'Mohawk', 'Afro', 'Bob', 'Long', 'Ponytail', 'Pigtails', 'Bun', 'Braids', 'Curly', 'Mullet', 'Fringe', 'Undercut', 'Top knot', 'Wavy', 'Dreads', 'Swept back', 'Flat top', 'Long spikes', 'Wolf cut'];
export const SHIRTS = ['T-shirt', 'Tank top', 'Hoodie', 'Jacket', 'Stripes', 'Armour', 'Robe', 'Dress', 'Vest', 'Suit', 'Sports top', 'Cape', 'Overalls', 'Sweater', 'Kimono', 'Lab coat'];
export const HATS = ['No hat', 'Cap', 'Beanie', 'Top hat', 'Cowboy hat', 'Crown', 'Halo', 'Wizard hat', 'Horns', 'Headband', 'Flower', 'Helmet', 'Pirate hat', 'Bunny ears', 'Cat ears', 'Propeller cap'];

export interface Look {
  hair: number;
  hairColor: number;
  skin: number;
  shirt: number;
  shirtColor: number;
  pants: number;
  hat: number;
  hatColor: number;
}
export const LOOK_FIELDS: { id: keyof Look; name: string; count: number }[] = [
  { id: 'hair', name: 'Hairstyle', count: HAIRS.length },
  { id: 'hairColor', name: 'Hair colour', count: COLORS.length },
  { id: 'skin', name: 'Skin', count: SKINS.length },
  { id: 'shirt', name: 'Shirt style', count: SHIRTS.length },
  { id: 'shirtColor', name: 'Shirt colour', count: COLORS.length },
  { id: 'pants', name: 'Trousers colour', count: COLORS.length },
  { id: 'hat', name: 'Hat', count: HATS.length },
  { id: 'hatColor', name: 'Hat colour', count: COLORS.length },
];
export const DEFAULT_LOOK: Look = { hair: 2, hairColor: 222, skin: 12, shirt: 0, shirtColor: 140, pants: 200, hat: 0, hatColor: 4 };

export function cleanLook(raw: unknown): Look | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out = { ...DEFAULT_LOOK };
  for (const f of LOOK_FIELDS) {
    const n = Number(r[f.id]);
    if (!Number.isInteger(n) || n < 0 || n >= f.count) return null;
    out[f.id] = n;
  }
  return out;
}
export const randomLook = (random: () => number = Math.random): Look =>
  Object.fromEntries(LOOK_FIELDS.map((f) => [f.id, Math.floor(random() * f.count)])) as unknown as Look;
export const sameLook = (a: Look | null | undefined, b: Look | null | undefined) => !!a && !!b && LOOK_FIELDS.every((f) => a[f.id] === b[f.id]);
