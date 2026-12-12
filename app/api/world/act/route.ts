import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '../../../../lib/supabase';
import { type WorldSave, addProficiency, addTeamPoints, crystalsOf, levelOfWorld, loadWorld, saveWorld, requireWorld } from '../../../../lib/worldServer';
import { godlyOwned, hasEverything } from '../../../../lib/maxedAccounts';
import { rarityOf } from '../../../../components/rpg/gacha';
import { CHARACTERS } from '../../../../components/rpg/pixelArt';
import { HOUSE_BY_ID, NPCS, RELICS, RELIC_REACH, SECRET_SHRINE, START_TOWN, TOWNS, npcNear } from '../../../../components/world/atlas';
import { ART_BY_ID, MAX_SMITH, PROFICIENCY, PROFICIENCY_FOR, SECRET_REWARD, SWITCH_COST, WARE_BY_ID, bountyFor, cleanStats, pointsFor, totalKills, dayOf, masteryLevel, smithCost, stackLimit } from '../../../../components/world/economy';
import { cleanLook } from '../../../../components/world/look';
import { FLIGHT_LEVELS, MAX_FLIGHT, flightLevel, trainCost } from '../../../../components/world/flight';
import { FOODS, FOODS_BY_ROLE, MASTER_REWARD, PERSON_BY_ID, SPAR_PRICE, SPAR_ROLES, jobFor, serviceKey, serviceOf } from '../../../../components/world/people';
import { DIG_BY_ID, DIG_REACH, DIG_REWARD, compass, describeIsland, farIslandFor } from '../../../../components/world/quirks';
import { PORTAL_BY_ID, PORTAL_REACH, SECRET_BY_ID, SECRET_REACH, SECRET_REWARD as SPOT_REWARD } from '../../../../components/world/specials';
import { TEAM_POINTS } from '../../../../components/world/teams';
import { HABITATS, MONSTER_BY_ID } from '../../../../components/world/monsters';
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
  const auth = await requireWorld(req);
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
    let moved: { x: number; z: number } | null = null; // the server moved you (a portal, going home)
    let teamPts = 0; // points for your team in Teams Battle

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
      teamPts += TEAM_POINTS.bounty;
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
    } else if (action === 'portal') {
      // step into a portal, come out of its partner
      const portal = PORTAL_BY_ID.get(String(body?.portal ?? ''));
      const exit = portal ? PORTAL_BY_ID.get(portal.to) : null;
      const at = await wherePlayerIs(me);
      if (!portal || !exit || !at || Math.hypot(at.x - portal.x, at.z - portal.z) > PORTAL_REACH + 10) return bad('Step into the portal first.');
      const x = exit.x + 5;
      const z = exit.z;
      w.pos = { x, z, at: now };
      w.portalAt = now;
      moved = { x, z };
      reply = { message: `🌀 ${exit.name}`, warp: { x, z, y: exit.y, name: exit.name } };
    } else if (action === 'recall') {
      // home: your house if you have one, or the starting village
      const wait = 60_000 - (now - (w.recallAt ?? 0));
      if (wait > 0) return bad(`Going home is ready again in ${Math.ceil(wait / 1000)}s.`);
      const { data: h } = await getSupabase().from('world_houses').select('house_id').eq('profile_id', me).maybeSingle();
      const house = h ? HOUSE_BY_ID.get((h as { house_id: string }).house_id) : null;
      const x = house ? house.house.x + Math.sin(house.house.yaw) * 4.5 : START_TOWN.x;
      const z = house ? house.house.z + Math.cos(house.house.yaw) * 4.5 : START_TOWN.z + 3;
      w.pos = { x, z, at: now };
      w.recallAt = now;
      moved = { x, z };
      reply = { message: house ? '🏠 Home sweet home.' : `🏝 Back to ${START_TOWN.name}.`, warp: { x, z, name: house ? 'home' : START_TOWN.name } };
    } else if (action === 'usePass') {
      if ((w.secretPasses ?? 0) < 1) return bad('You don’t have a Secret Isle pass.');
      w.secretPasses = (w.secretPasses ?? 0) - 1;
      w.secretUntil = now + 2 * 3600_000;
      const x = SECRET_SHRINE.x;
      const z = SECRET_SHRINE.z + 6;
      w.pos = { x, z, at: now };
      moved = { x, z };
      reply = { message: '✨ The mist parts for you: welcome to the Secret Isle (for the next 2 hours).', warp: { x, z, name: 'The Secret Isle' } };
    } else if (action === 'secretSpot') {
      const spot = SECRET_BY_ID.get(String(body?.spot ?? ''));
      const at = await wherePlayerIs(me);
      if (!spot || !at || Math.hypot(at.x - spot.x, at.z - spot.z) > SECRET_REACH + 8) return bad('There’s nothing here.');
      if ((w.found ?? []).includes(spot.id)) return bad('You’ve already found this one.');
      w.found = [...(w.found ?? []), spot.id];
      w.coins = coins + SPOT_REWARD.coins;
      w.crystals = crystals + SPOT_REWARD.crystals;
      addProficiency(w, w.hero, SPOT_REWARD.proficiency);
      teamPts += 15;
      reply = { message: `🗝 Secret found: ${spot.name}! 🪙${SPOT_REWARD.coins}, 💠${SPOT_REWARD.crystals} and +${SPOT_REWARD.proficiency} ✦` };
    } else if (action === 'jobTake' || action === 'jobClaim') {
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      const at = await wherePlayerIs(me);
      if (!person || !at || Math.hypot(at.x - person.x, at.z - person.z) > 16) return bad('Walk up to them first.');
      const day = dayOf(now);
      const job = jobFor(person, day);
      if (!job) return bad('They don’t have any work today.');
      const key = `${person.id}:${day}`;
      if ((w.questsDone ?? []).includes(key)) return bad('You’ve already done their job today. Come back tomorrow.');
      if (action === 'jobTake') {
        w.quests = { ...(w.quests ?? {}), [person.id]: { monster: job.monster, need: job.need, base: w.monsters?.[job.monster] ?? 0, day } };
        reply = { message: `Job taken: beat ${job.need} × ${MONSTER_BY_ID.get(job.monster)?.name ?? job.monster}.` };
      } else {
        const q = w.quests?.[person.id];
        if (!q || q.day !== day) return bad('Take the job first.');
        const done = (w.monsters?.[q.monster] ?? 0) - q.base;
        if (done < q.need) return bad(`${done}/${q.need} so far. (Kills save every few seconds.)`);
        const rest = { ...(w.quests ?? {}) };
        delete rest[person.id];
        w.quests = rest;
        w.questsDone = [...(w.questsDone ?? []).slice(-80), key];
        w.coins = coins + job.coins;
        w.xp = (w.xp ?? 0) + job.xp;
        addProficiency(w, w.hero, job.proficiency);
        teamPts += 10;
        reply = { message: `${person.icon} ${person.name}: “Thank you!” 🪙${job.coins}, ${job.xp} XP and +${job.proficiency} ✦` };
      }
    } else if (action === 'food') {
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      const food = FOODS[String(body?.food ?? '')];
      const at = await wherePlayerIs(me);
      if (!person || !food || person.role === 'master' || !(FOODS_BY_ROLE[person.role] ?? []).includes(food.id)) return bad('They don’t sell that.');
      if (!at || Math.hypot(at.x - person.x, at.z - person.z) > 16) return bad('Walk up to them first.');
      if (coins < food.price) return bad(`That costs 🪙${food.price}. You have 🪙${coins}.`);
      w.coins = coins - food.price;
      reply = { message: `${food.icon} ${food.name}! ${food.blurb}`, food: food.id };
    } else if (action === 'spar') {
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      const at = await wherePlayerIs(me);
      if (!person || person.role === 'master' || !SPAR_ROLES.includes(person.role)) return bad('Ask a guard or a hunter.');
      if (!at || Math.hypot(at.x - person.x, at.z - person.z) > 16) return bad('Walk up to them first.');
      if (coins < SPAR_PRICE) return bad(`A fighter costs 🪙${SPAR_PRICE}. You have 🪙${coins}.`);
      w.coins = coins - SPAR_PRICE;
      reply = { message: '⚔ A fighter steps up. Good luck!', fighter: { level: levelOfWorld(w), seed: `${me}:${now}` } };
    } else if (action === 'service') {
      // every kind of islander does one thing for you, once a day each
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      const svc = person ? serviceOf(person) : null;
      if (!person || !svc) return bad('They can’t help with that.');
      const at = await wherePlayerIs(me);
      if (!at || Math.hypot(at.x - person.x, at.z - person.z) > 16) return bad('Walk up to them first.');
      const day = dayOf(now);
      const key = serviceKey(person.id, day);
      if ((w.served ?? []).includes(key)) return bad(`${person.name} already helped you today. Come back tomorrow.`);
      if (coins < svc.price) return bad(`That costs 🪙${svc.price}. You have 🪙${coins}.`);
      w.served = [...(w.served ?? []).slice(-150), key];
      w.coins = coins - svc.price + (svc.coins ?? 0);
      if (svc.xp) w.xp = (w.xp ?? 0) + svc.xp;
      if (svc.crystals) w.crystals = crystals + svc.crystals;
      if (svc.proficiency) addProficiency(w, w.hero, svc.proficiency);
      let message = svc.done;
      const extra: Record<string, unknown> = {};
      if (svc.effect === 'track') {
        // the nearest home of a monster you've never beaten
        const site = HABITATS.filter((h) => !(w.monsters?.[h.kind] ?? 0)).sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0];
        const m = site ? MONSTER_BY_ID.get(site.kind) : null;
        message = site && m ? `Fresh tracks! A ${m.name} (level ${m.level}) lives ${Math.round(Math.hypot(site.x - at.x, site.z - at.z))} m to the ${compass(at.x, at.z, site.x, site.z)}. You’ve never beaten one.` : 'You’ve beaten every kind of monster there is. Nothing left to track!';
        if (site) extra.mark = { x: site.x, z: site.z };
      }
      if (svc.effect === 'island' || svc.effect === 'reveal') {
        const isl = farIslandFor(person.id, day, at.x, at.z);
        message = svc.effect === 'island' ? `Have you been to ${describeIsland(isl, at.x, at.z)}` : `${svc.done} ${describeIsland(isl, at.x, at.z)}`;
        extra.reveal = { x: isl.x, z: isl.z, r: isl.r * 1.4 };
      }
      reply = { message: `${person.icon} ${message}${svc.coins ? ` +🪙${svc.coins}` : ''}${svc.xp ? ` +${svc.xp} XP` : ''}${svc.proficiency ? ` +${svc.proficiency} ✦` : ''}${svc.crystals ? ` +💠${svc.crystals}` : ''}`, effect: svc.effect ?? null, served: w.served, ...extra };
    } else if (action === 'dig') {
      // buried treasure: each spot once a day
      const spot = DIG_BY_ID.get(String(body?.spot ?? ''));
      const at = await wherePlayerIs(me);
      if (!spot || !at || Math.hypot(at.x - spot.x, at.z - spot.z) > DIG_REACH + 8) return bad('There’s nothing buried here.');
      const key = `${spot.id}:${dayOf(now)}`;
      if ((w.dug ?? []).includes(key)) return bad('You already dug here today. It fills up again tomorrow.');
      w.dug = [...(w.dug ?? []).slice(-150), key];
      w.coins = coins + DIG_REWARD.coins;
      w.xp = (w.xp ?? 0) + DIG_REWARD.xp;
      teamPts += 3;
      reply = { message: `🗺 Treasure! 🪙${DIG_REWARD.coins} and ${DIG_REWARD.xp} XP.`, dug: w.dug };
    } else if (action === 'meet') {
      // meeting a master for the first time is worth a reward
      const person = PERSON_BY_ID.get(String(body?.person ?? ''));
      if (!person || person.role !== 'master') return bad('Nobody like that here.');
      const at = await wherePlayerIs(me);
      if (!at || Math.hypot(at.x - person.x, at.z - person.z) > 12) return bad('Walk up to them first.');
      if ((w.met ?? []).includes(person.id)) return bad('You’ve already met them.');
      w.met = [...(w.met ?? []), person.id];
      teamPts += TEAM_POINTS.master;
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
      teamPts += TEAM_POINTS.relic;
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
      if (moved) await getSupabase().from('world_players').update({ x: moved.x, z: moved.z }).eq('profile_id', me);
      if (teamPts) await addTeamPoints(me, teamPts);
      return NextResponse.json({ ...reply, coins: w.coins ?? 0, crystals: crystalsOf(w), inv: w.inv ?? {}, smith: w.smith ?? 0, stats: w.stats ?? {}, hero: w.hero ?? null, arts: w.arts ?? {}, look: w.look ?? null, bounty: w.bounty ?? null, bountyDone: w.bountyDone ?? [], relics: w.relics ?? [], secretDone: !!w.secretDone, xp: w.xp ?? 0, mastery: w.mastery ?? {}, flight: w.flight ?? { level: 0, xp: 0 }, bonusPoints: w.bonusPoints ?? 0, met: w.met ?? [], served: w.served ?? [], dug: w.dug ?? [] });
    }
  }
  return bad('Busy. Try again.', 409);
}
