import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { requireSession } from '../../../../lib/collectionServer';
import { type WorldSave, addProficiency, crystalsOf, levelOfWorld, loadWorld, saveWorld } from '../../../../lib/worldServer';
import { godlyOwned, hasEverything } from '../../../../lib/maxedAccounts';
import { rarityOf } from '../../../../components/rpg/gacha';
import { CHARACTERS } from '../../../../components/rpg/pixelArt';
import { NPCS, RELICS, RELIC_REACH, SECRET_SHRINE, TOWNS, npcNear } from '../../../../components/world/atlas';
import { ART_BY_ID, MAX_SMITH, PROFICIENCY, PROFICIENCY_FOR, SECRET_REWARD, SWITCH_COST, WARE_BY_ID, bountyFor, cleanStats, pointsFor, totalKills, dayOf, masteryLevel, smithCost, stackLimit } from '../../../../components/world/economy';
import { cleanLook } from '../../../../components/world/look';
import { FLIGHT_LEVELS, MAX_FLIGHT, flightLevel, trainCost } from '../../../../components/world/flight';
import { MASTER_REWARD, PERSON_BY_ID } from '../../../../components/world/people';
import { ITEM_BY_ID, usesOf } from '../../../../components/world/items';

export const dynamic = 'force-dynamic';

// Everything you do with the townspeople, your stats and your hero, checked on the server. There is no warping:
// the only way between islands is to swim, fly or sail.
//   POST { action, ... }
//   buy { ware }          shop, or the boat from a Navigator      use { ware }     drink a potion, launch your boat...
//   smith                 blacksmith        bountyTake { town }  bountyClaim      stats { stats }  level-up points
//   art { hero, art }     mastery arts      hero { hero }        change the hero you play (costs crystals)
//   look { look }         the tailor        relic { relic }      the secret quest     secret     claim the Secret Isle
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const NEAR_MS = 15000;

async function wherePlayerIs(me: string): Promise<{ x: number; z: number } | null> {
  const { data } = await getSupabase().from('world_players').select('x, z, updated_at').eq('profile_id', me).maybeSingle();
  const row = data as { x: number; z: number; updated_at: string } | null;
  return row && Date.now() - new Date(row.updated_at).getTime() < NEAR_MS ? { x: row.x, z: row.z } : null;
}
async function ownsHero(me: string, hero: string) {
  if (rarityOf(hero) === 'common') return true;
  const { data } = await getSupabase().from('profiles').select('nickname, owned_characters').eq('id', me).maybeSingle();
  const row = data as { nickname?: string; owned_characters?: string[] | null } | null;
  const owned = hasEverything(row?.nickname) ? godlyOwned(row?.owned_characters ?? []) : row?.owned_characters ?? [];
  return owned.includes(hero);
}

export async function POST(req: NextRequest) {
  const auth = requireSession(req);
  if (!auth.ok) return auth.response;
  const me = auth.profileId;
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? '');
  for (let attempt = 0; attempt < 3; attempt++) {
    const { ready, world } = await loadWorld(me);
    if (!ready) return bad('The world isn’t set up yet. The site owner has to run the new SQL.', 503);
    const w: WorldSave = JSON.parse(JSON.stringify(world));
    const coins = w.coins ?? 0;
    const crystals = crystalsOf(w);
    const now = Date.now();
    let reply: Record<string, unknown> = {};

    if (action === 'buy') {
      const ware = WARE_BY_ID.get(body?.ware);
      if (!ware) return bad('That isn’t for sale.');
      // the boat is sold by Navigators, everything else by Shopkeepers
      const at = await wherePlayerIs(me);
      if (!at || !npcNear(at.x, at.z, ware.id === 'boat' ? 'navigator' : 'shop')) return bad(ware.id === 'boat' ? 'Boats are sold by Navigators in towns.' : 'Visit a Shopkeeper to buy that.');
      if (coins < ware.price) return bad(`That costs 🪙${ware.price.toLocaleString()}. You have 🪙${coins.toLocaleString()}.`);
      if ((w.inv?.[ware.id] ?? 0) >= stackLimit(ware.id)) return bad(`You can only carry ${stackLimit(ware.id)}.`);
      w.coins = coins - ware.price;
      w.inv = { ...(w.inv ?? {}), [ware.id]: (w.inv?.[ware.id] ?? 0) + 1 };
      reply = { message: `Bought ${ware.icon} ${ware.name}.` };
    } else if (action === 'use') {
      const ware = WARE_BY_ID.get(body?.ware);
      if (!ware || (w.inv?.[ware.id] ?? 0) < 1) return bad('You don’t have one.');
      w.inv = { ...(w.inv ?? {}), [ware.id]: (w.inv?.[ware.id] ?? 0) - 1 };
      reply = { used: ware.id };
    } else if (action === 'smith') {
      const level = w.smith ?? 0;
      if (level >= MAX_SMITH) return bad('Your strikes can’t get any sharper.');
      const at = await wherePlayerIs(me);
      if (!at || !npcNear(at.x, at.z, 'smith')) return bad('Visit a Blacksmith.');
      const cost = smithCost(level);
      if (coins < cost) return bad(`The next upgrade costs 🪙${cost}. You have 🪙${coins}.`);
      w.coins = coins - cost;
      w.smith = level + 1;
      reply = { message: `Upgraded to +${w.smith}.` };
    } else if (action === 'bountyTake') {
      const town = TOWNS.find((t) => t.id === body?.town);
      const at = await wherePlayerIs(me);
      if (!town || !at || !NPCS.some((n) => n.kind === 'bounty' && n.town === town.id && Math.hypot(n.x - at.x, n.z - at.z) < 8)) return bad('Talk to the Bounty Master to take a bounty.');
      const day = dayOf(now);
      if ((w.bountyDone ?? []).includes(`${town.id}:${day}`)) return bad('You’ve done today’s bounty here. Come back tomorrow.');
      const b = bountyFor(town.id, day)!;
      w.bounty = { town: town.id, day, base: w.monsters?.[b.monster] ?? 0 };
      reply = { message: `Bounty taken: defeat ${b.need}.` };
    } else if (action === 'bountyClaim') {
      if (!w.bounty) return bad('You don’t have a bounty.');
      const b = bountyFor(w.bounty.town, w.bounty.day);
      if (!b) return bad('That bounty has gone.');
      const done = (w.monsters?.[b.monster] ?? 0) - w.bounty.base;
      if (done < b.need) return bad(`${done}/${b.need} so far.`);
      w.coins = coins + b.coins;
      w.crystals = crystals + b.crystals;
      w.xp = (w.xp ?? 0) + b.xp;
      w.bountyDone = [...(w.bountyDone ?? []).slice(-40), `${b.town}:${b.day}`];
      w.bounty = null;
      const prof = addProficiency(w, w.hero, PROFICIENCY_FOR.bounty(b.xp));
      reply = { message: `Bounty done! 🪙${b.coins}, 💠${b.crystals}, ${b.xp} XP${prof ? ` and +${prof} ✦ proficiency` : ''}.`, proficiency: prof };
    } else if (action === 'stats') {
      const stats = cleanStats(body?.stats, pointsFor(levelOfWorld(w), totalKills(w.monsters), w.bonusPoints ?? 0));
      if (!stats) return bad('You don’t have that many points.');
      // adding points is free; taking any back costs crystals
      const old = w.stats ?? {};
      if ((Object.keys(stats) as (keyof typeof stats)[]).some((k) => stats[k] < (old[k] ?? 0))) {
        if (crystals < 2) return bad('Moving points back costs 💠2.');
        w.crystals = crystals - 2;
      }
      w.stats = stats;
      reply = { message: 'Points saved.' };
    } else if (action === 'art') {
      const hero = String(body?.hero ?? '');
      const art = ART_BY_ID.get(body?.art);
      if (!art || !CHARACTERS.some((c) => c.id === hero)) return bad('Unknown art.');
      if (masteryLevel(w.mastery?.[hero] ?? 0) < art.needs) return bad(`${art.name} needs ${PROFICIENCY[art.needs]} proficiency (rank ${art.needs}) with this hero.`);
      if ((w.arts?.[hero] ?? []).includes(art.id)) return bad('You already know it.');
      if (crystals < art.cost) return bad(`It costs 💠${art.cost}. You have 💠${crystals}.`);
      w.crystals = crystals - art.cost;
      w.arts = { ...(w.arts ?? {}), [hero]: [...(w.arts?.[hero] ?? []), art.id] };
      reply = { message: `Learned ${art.icon} ${art.name}!` };
    } else if (action === 'hero') {
      const hero = String(body?.hero ?? '');
      if (!CHARACTERS.some((c) => c.id === hero)) return bad('Unknown hero.');
      if (!(await ownsHero(me, hero))) return bad('You haven’t unlocked that hero.', 403);
      if (w.hero && w.hero !== hero) {
        if (crystals < SWITCH_COST) return bad(`Changing your island hero costs 💠${SWITCH_COST}. You have 💠${crystals}.`);
        w.crystals = crystals - SWITCH_COST;
      }
      w.hero = hero;
      reply = { message: 'Ready.' };
    } else if (action === 'meet') {
      // meeting a master for the first time is worth a reward
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      if (!person || person.role !== 'master') return bad('Nobody like that here.');
      const at = await wherePlayerIs(me);
      if (!at || Math.hypot(at.x - person.x, at.z - person.z) > 12) return bad('Walk up to them first.');
      if ((w.met ?? []).includes(person.id)) return bad('You’ve already met them.');
      w.met = [...(w.met ?? []), person.id];
      w.coins = coins + MASTER_REWARD.coins;
      addProficiency(w, w.hero, MASTER_REWARD.proficiency);
      reply = { message: `${person.icon} You met ${person.name}! 🪙${MASTER_REWARD.coins} and +${MASTER_REWARD.proficiency} ✦` };
    } else if (action === 'train') {
      // the Sky Trainer: buy the next level of your Flight skill
      const at = await wherePlayerIs(me);
      if (!at || !npcNear(at.x, at.z, 'sky')) return bad('Visit a Sky Trainer in any town.');
      const xp = w.flight?.xp ?? 0;
      const level = flightLevel(xp);
      if (level >= MAX_FLIGHT) return bad('Your Flight skill is already at the top.');
      const cost = trainCost(level);
      if (coins < cost) return bad(`Training to Flight ${level + 1} costs 🪙${cost.toLocaleString()}. You have 🪙${coins.toLocaleString()}.`);
      w.coins = coins - cost;
      w.flight = { level: level + 1, xp: FLIGHT_LEVELS[level + 1] };
      reply = { message: `🪽 Flight skill ${level + 1}! More stamina, speed and climb.` };
    } else if (action === 'look') {
      const look = cleanLook(body?.look);
      if (!look) return bad('That look isn’t possible.');
      w.look = look;
      reply = { message: 'Looking good!' };
    } else if (action === 'relic') {
      const relic = RELICS.find((r) => r.id === body?.relic);
      const at = await wherePlayerIs(me);
      if (!relic || !at || Math.hypot(relic.x - at.x, relic.z - at.z) > RELIC_REACH + 4) return bad('There’s nothing here.');
      if ((w.relics ?? []).includes(relic.id)) return bad('You already have it.');
      w.relics = [...(w.relics ?? []), relic.id];
      addProficiency(w, w.hero, PROFICIENCY_FOR.relic);
      reply = { message: w.relics.length === RELICS.length ? '✨ All three relics! The mist round the Secret Isle has lifted.' : `Found the ${relic.name} (${w.relics.length}/${RELICS.length}).` };
    } else if (action === 'secret') {
      if ((w.relics ?? []).length < RELICS.length) return bad('The mist still hides the island.');
      if (w.secretDone) return bad('You’ve already claimed the Secret Isle’s reward.');
      const at = await wherePlayerIs(me);
      if (!at || Math.hypot(at.x - SECRET_SHRINE.x, at.z - SECRET_SHRINE.z) > 12) return bad('Reach the shrine on the Secret Isle.');
      w.secretDone = true;
      addProficiency(w, w.hero, PROFICIENCY_FOR.secret);
      w.crystals = crystals + SECRET_REWARD.crystals;
      w.coins = coins + SECRET_REWARD.coins;
      const crown = ITEM_BY_ID.get('wardencrown')!;
      const { count } = await getSupabase().from('world_item_owners').select('item_id', { count: 'exact', head: true }).eq('item_id', crown.id);
      let gotCrown = false;
      if ((count ?? 0) < crown.cap) gotCrown = !(await getSupabase().from('world_item_owners').insert({ item_id: crown.id, profile_id: me, uses: usesOf(crown) })).error;
      reply = { message: `The Secret Isle is yours: 💠${SECRET_REWARD.crystals}, 🪙${SECRET_REWARD.coins}${gotCrown ? ' and the Warden’s Crown!' : '.'}`, crown: gotCrown };
    } else return bad('Unknown action.');

    if (await saveWorld(me, w)) {
      return NextResponse.json({ ...reply, coins: w.coins ?? 0, crystals: crystalsOf(w), inv: w.inv ?? {}, smith: w.smith ?? 0, stats: w.stats ?? {}, hero: w.hero ?? null, arts: w.arts ?? {}, look: w.look ?? null, bounty: w.bounty ?? null, bountyDone: w.bountyDone ?? [], relics: w.relics ?? [], secretDone: !!w.secretDone, xp: w.xp ?? 0, mastery: w.mastery ?? {}, flight: w.flight ?? { level: 0, xp: 0 }, bonusPoints: w.bonusPoints ?? 0, met: w.met ?? [] });
    }
  }
  return bad('Busy. Try again.', 409);
}
