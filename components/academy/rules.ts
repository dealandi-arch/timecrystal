// Daisanshinkan Academy (第三神館, "the Third Divine Hall"): a school for heroes. Enrol in one of three houses, take
// the day's three classes (each a short skill test from one of five subjects), earn a grade and credits, move up the
// years and graduate. Credits also win your house the weekly House Cup. Pure rules, shared by the page and the server.

export type HouseId = 'koryu' | 'seiran' | 'byakko';
export const HOUSES: Record<HouseId, { id: HouseId; name: string; kanji: string; english: string; color: string; motto: string }> = {
  koryu: { id: 'koryu', name: 'Kōryū', kanji: '紅竜', english: 'Crimson Dragon', color: '#ef4444', motto: 'Strike first, strike true.' },
  seiran: { id: 'seiran', name: 'Seiran', kanji: '青嵐', english: 'Blue Storm', color: '#38bdf8', motto: 'Calm mind, swift hands.' },
  byakko: { id: 'byakko', name: 'Byakko', kanji: '白虎', english: 'White Tiger', color: '#e5e7eb', motto: 'Never forget, never falter.' },
};
export const HOUSE_IDS = Object.keys(HOUSES) as HouseId[];

export type ClassId = 'reflex' | 'memory' | 'aim' | 'timing' | 'lore';
export interface ClassDef {
  id: ClassId;
  name: string;
  icon: string;
  teacher: string;
  blurb: string;
  unit: string; // what the score means
  better: 'low' | 'high';
  bands: [number, number, number, number]; // S, A, B, C limits
}
export const CLASSES: Record<ClassId, ClassDef> = {
  reflex: { id: 'reflex', name: 'Reflexes', icon: '⚡', teacher: 'Hayate-sensei', blurb: 'Wait for the crystal to glow, then tap it as fast as you can. Five rounds. Tapping too early costs you.', unit: 'ms on average', better: 'low', bands: [260, 320, 400, 520] },
  memory: { id: 'memory', name: 'Memory', icon: '🧠', teacher: 'Kioku-sensei', blurb: 'Watch the crystals light up, then tap them in the same order. Each round is one longer.', unit: 'long sequence', better: 'high', bands: [10, 8, 6, 4] },
  aim: { id: 'aim', name: 'Aim', icon: '🎯', teacher: 'Neraì-sensei', blurb: 'Hit as many crystal targets as you can in 20 seconds. They move, and they shrink.', unit: 'hits', better: 'high', bands: [30, 24, 18, 12] },
  timing: { id: 'timing', name: 'Timing', icon: '⏱', teacher: 'Tokei-sensei', blurb: 'Stop the sliding shard dead centre. Five tries, and it gets faster.', unit: '% off centre on average', better: 'low', bands: [3, 6, 10, 16] },
  lore: { id: 'lore', name: 'Lore', icon: '📜', teacher: 'Monogatari-sensei', blurb: 'Five questions about the world of Time Crystal. Plain questions, no riddles.', unit: 'right out of 5', better: 'high', bands: [5, 4, 3, 2] },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D';
export const GRADE_CREDITS: Record<Grade, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };
export function gradeOf(classId: ClassId, score: number): Grade {
  const c = CLASSES[classId];
  const grades: Grade[] = ['S', 'A', 'B', 'C'];
  for (let i = 0; i < 4; i++) if (c.better === 'low' ? score <= c.bands[i] : score >= c.bands[i]) return grades[i];
  return 'D';
}
// the score you could possibly get (anything else is a broken run)
export function sane(classId: ClassId, score: number): boolean {
  if (!Number.isFinite(score) || score < 0) return false;
  const max: Record<ClassId, number> = { reflex: 5000, memory: 60, aim: 200, timing: 100, lore: 5 };
  return score <= max[classId];
}

// the years
export const YEARS = [
  { name: '1st year', from: 0 },
  { name: '2nd year', from: 40 },
  { name: '3rd year', from: 100 },
  { name: 'Graduate', from: 180 },
];
export const GRADUATE_AT = YEARS[YEARS.length - 1].from;
export const yearOf = (credits: number) => [...YEARS].reverse().find((y) => credits >= y.from)!;
export const SHARDS_PER_CREDIT = 2;
export const GRADUATION_SHARDS = 300;

// today's three classes (the same for everyone, a new mix every day)
export const dayOf = (now: number) => Math.floor(now / 86400000);
export function timetable(day: number): ClassId[] {
  let h = (day * 2654435761) >>> 0;
  const pool = [...CLASS_IDS];
  const out: ClassId[] = [];
  while (out.length < 3) {
    h = (h * 1103515245 + 12345) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}
// the House Cup runs Monday to Sunday (UTC)
export function weekStart(now: number): number {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
}

// Lore class: plain facts about the game
export interface Question {
  q: string;
  options: string[];
  answer: number;
}
export const LORE: Question[] = [
  { q: 'How many days does a division season last?', options: ['7', '14', '30', '10'], answer: 1 },
  { q: 'What does “Regnum” mean?', options: ['Kingdom', 'Crystal', 'Dragon', 'Storm'], answer: 0 },
  { q: 'In Regnum, what do you hire people with?', options: ['Emerald Shards', 'Aizodon', 'Crowns', 'Coins'], answer: 2 },
  { q: 'In a Rift Run, which floors are boss floors?', options: ['Every 3rd', 'Every 5th', 'Every 10th', 'Only the last'], answer: 1 },
  { q: 'What is the Cup of Unity’s own money called?', options: ['Maromono', 'Aizodon', 'Crowns', 'Glory'], answer: 0 },
  { q: 'How many Paths (stories) are there?', options: ['3', '4', '6', '11'], answer: 2 },
  { q: 'Which hero is the strongest of all?', options: ['Parkster', 'Avcooon', 'Debug', 'Nimbus'], answer: 1 },
  { q: 'What do you spend Aizodon on?', options: ['Summoning heroes', 'Levelling up heroes', 'Boats', 'Hiring people'], answer: 1 },
  { q: 'How many players from Division 1 play the finals?', options: ['2', '3', '4', '8'], answer: 2 },
  { q: 'What is special about the island Bouncia?', options: ['Low gravity', 'Eternal night', 'Deep mud', 'Slippery ice'], answer: 0 },
  { q: 'What happens if you press Skip in the finals?', options: ['You get more time', 'You’re eliminated', 'Nothing', 'Your opponent is eliminated'], answer: 1 },
  { q: 'On the Island, beating how many monsters gives a stat point?', options: ['5', '10', '15', '50'], answer: 2 },
  { q: 'In Crystal Stack, what happens to the part of a slab that hangs over?', options: ['It’s cut off', 'It grows', 'It bounces', 'It turns to crystal'], answer: 0 },
  { q: 'Who guides you through Story mode?', options: ['Archivist Oren', 'Hayate-sensei', 'Bop the Bounce Master', 'Captain Ilsa'], answer: 0 },
  { q: 'Which island quirk makes monsters give double XP?', options: ['Gold Rush', 'Hunting Grounds', 'Slow Time', 'Healing Springs'], answer: 1 },
  { q: 'What do you need to collect to open the Secret Isle?', options: ['3 relics', '10 coins', 'A boat', 'A Warp Crystal'], answer: 0 },
  { q: 'What do your Crystal Stack points in a division equal?', options: ['Your place', 'Your best tower this season', 'Your number of towers', 'Nothing'], answer: 1 },
  { q: 'Which currency do you spend to summon heroes in the gacha?', options: ['Emerald Shards', 'Glory', 'Crowns', 'Credits'], answer: 0 },
  { q: 'What is your 7-digit number when you sign up called?', options: ['Initial ID', 'Hero code', 'Crystal key', 'Rank'], answer: 0 },
  { q: 'How many houses does Daisanshinkan Academy have?', options: ['2', '3', '4', '5'], answer: 1 },
];
// five questions for a class, different each day and each class
export function loreFor(day: number, salt = 0): Question[] {
  let h = ((day + 7) * 40503 + salt * 977) >>> 0;
  const pool = LORE.map((_, i) => i);
  const out: Question[] = [];
  while (out.length < 5) {
    h = (h * 1664525 + 1013904223) >>> 0;
    out.push(LORE[pool.splice(h % pool.length, 1)[0]]);
  }
  return out;
}
