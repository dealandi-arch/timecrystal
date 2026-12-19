'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CHARACTERS, getCharacterLook, getSpriteCanvas } from './rpg/pixelArt';

// What's new: pops up once per browser for each update, and can be reopened from the home page.
// Versions are humble and follow how big an update is: X.Y.Z, where a fix or small change adds to Z (19.5.1 → 19.5.2),
// a normal update adds to Y (19.5 → 19.6), and only a huge one adds to X (19 → 20).
export const CURRENT_UPDATE = '19.7.0';
const SEEN_KEY = 'timeCrystalSeenUpdate';
export const SHOW_UPDATES_EVENT = 'timeCrystal:showUpdates';

const NOTES: { icon: string; title: string; text: string; href?: string; update?: string }[] = [
  // Newest first. Every update gets an entry here (tagged with its version) and a bump of CURRENT_UPDATE above.
  {
    update: '19.7.0',
    icon: '🏟️',
    title: 'New mode: Crystal Royale',
    text: 'A battle royale for up to 12 players. Make a room, share its code, and vote for one of six very wide stages: Crystal Colosseum, Neon Rooftops, Sunken Temple, Frost Yard, Sky Foundry and Moonlit Gardens. A tied vote is settled at random, or the host can pick. Choose from five main weapons, dash, and ride launch pads to the high ground. Everyone has three lives, a ring closes in, and the last one standing wins.',
    href: '/royale',
  },
  {
    update: '19.7.0',
    icon: '🎬',
    title: 'You can turn animations off',
    text: 'In Preferences, or in a level’s Settings, untick Animations for no cinematics, no loading screen and no moving effects. Special attacks then hit straight away.',
    href: '/settings',
  },
  {
    update: '19.6.1',
    icon: '🔑',
    title: 'Logging in fixed',
    text: 'A busy server could make you look logged out, or tell you your password was wrong when it wasn’t. Now the site asks again instead, and only real wrong passwords count. Someone else guessing your password can’t easily lock you out any more, and if something does go wrong you’re told what it is.',
  },
  {
    update: '19.6.0',
    icon: '⛩',
    title: 'New: Daisanshinkan Academy',
    text: 'A school for heroes. Join one of three houses (紅竜 Kōryū, 青嵐 Seiran or 白虎 Byakko) and take three classes a day: Reflexes, Memory, Aim, Timing and Lore. Each class has its own sensei. Earn grades from S to D, collect credits (and Emerald Shards), climb from 1st year to graduation, and win the weekly House Cup for your house.',
    href: '/academy',
  },
  {
    update: '19.6.0',
    icon: '🔔',
    title: 'Notifications on your phone and computer',
    text: 'Turn on notifications to hear about battle challenges, your finals, chat and notices from the admins, even when Time Crystal is closed. You’re asked the first time you come in (and again after 5 days if you say not now), and you can turn them on, test them or choose what you get any time in ⚙️ Preferences. On an iPhone or iPad, add the site to your Home Screen first.',
    href: '/settings',
  },
  {
    update: '19.6.0',
    icon: '💠',
    title: 'A loading screen',
    text: 'When you open Time Crystal, a spinning crystal shows for a moment while everything loads, so nothing starts half-ready.',
  },
  {
    update: '19.6.0',
    icon: '🏆',
    title: 'Finals won in many ways, and a winners history',
    text: 'A finals tie is now won in many ways: 2 race legs, the deepest Rift run, the tallest Crystal Stack, the most Regnum Glory and up to 2 Player Fights. Only what you play during the finals round counts. Finalists are told when to play, and reminded when less than a day is left. Pressing Skip puts you out, and your opponent goes through. The Divisions page now shows every season’s champion and runner-up.',
    href: '/league',
  },
  {
    update: '19.6.0',
    icon: '🏅',
    title: 'Jump up two divisions',
    text: 'If someone in a division’s promotion zone has 0 points at the end of the season, they stay where they are, and the 1st place of the division below jumps straight up two divisions in their place. Every division stays the same size, so the bottom of the table goes down as usual.',
    href: '/league',
  },
  {
    update: '19.6.0',
    icon: '💎',
    title: 'Crystal Stack and Regnum score their real numbers',
    text: 'In the divisions, your Crystal Stack points are now your best tower of the season (a best of 61 is 61 points), and your Regnum points are the Glory you earned this season (12 Glory is 12 points, not 0).',
    href: '/league',
  },
  {
    update: '19.6.0',
    icon: '💎',
    title: 'Crystal Stack towers always save',
    text: 'Every tower you finish now goes straight onto the Crystal Stack world rank. No more runs turned away. If the connection drops, your tower is kept and saved the next time you open Crystal Stack.',
    href: '/stack',
  },
  {
    update: '19.6.0',
    icon: '🏠',
    title: 'A tidier home page, and tutorials',
    text: 'Your account is now at the top of the home page: sign up, log in, My profile, Chat, Admin and log out, without opening a level first. Everything else is in groups (Compete, Events, Worlds & kingdoms, More ways to play, Heroes & money, Community), with a big Divisions button that tells you how to score. Every group has a 📘 How it works link, and the new Tutorials page explains everything in a few steps each.',
    href: '/tutorials',
  },
  {
    update: '19.6.0',
    icon: '🔑',
    title: 'Change your password',
    text: 'Open My profile and press 🔑 Change password. Type your current password, then the new one twice.',
  },
  {
    update: '19.6.0',
    icon: '🍄',
    title: 'Every island is strange now',
    text: 'Every island on The Island has its own quirk, shown when you land and on the map: low gravity, slippery ice, deep mud, great winds, healing springs, gold rush (50% more coins), hunting grounds, an endless storm with lightning, slow time, giant or tiny monsters, eternal night, hot ground, buried treasure to dig up once a day, geysers, floating rocks to climb, giant mushrooms and speedways. Four new islands are strange all over: Giant’s Garden, Glacia, Clockwork Isle and Candy Cove, each with its own keeper.',
    href: '/world',
  },
  {
    update: '19.6.0',
    icon: '💬',
    title: 'Islanders do different things',
    text: 'Every kind of islander does you a different favour once a day: go fishing, help with the harvest, get a song about your deeds, learn the guard’s stance, trade coins for a crystal, copy an explorer’s map, take a lesson, eat the chef’s special, play tag, get a blessing, dig for ore, plant a healing flower, learn the tides, sit for a portrait, track a monster you’ve never beaten, meditate, hear about a far island, try a gadget or dance. You can also ask them about themselves, their island, rumours, jokes and what they love most.',
    href: '/world',
  },
  {
    update: '19.6.0',
    icon: '🔒',
    title: 'Safer passwords',
    text: 'Passwords are stored more strongly, and 5 wrong tries lock that nickname for 15 minutes. New passwords need 8 or more characters (spaces are fine) and show how strong they are. Tap the 👁 eye to see what you typed. Old passwords still work.',
  },
  {
    update: '19.6.0',
    icon: '⚔',
    title: 'Speciality and special weapon on from the start',
    text: 'Your hero’s speciality and special weapon are now on by default in every level. You can still turn either off in Settings.',
  },
  {
    update: '19.6.0',
    icon: '🔎',
    title: 'Every page has its own name',
    text: 'Browser tabs and search results now show the page you’re on, like “Players” or “The Politics Path”, not just “Time Crystal”. Player pages say “Initial ID” instead of #.',
  },
  {
    update: '19.5.1',
    icon: '👑',
    title: 'New game: Regnum',
    text: 'Regnum is Latin for “kingdom”: rule one, on a hand-drawn map, all on one page. Build houses, farms, lumber camps, quarries, mines, markets, a workshop, barracks, walls, a mage tower and a portal gate on your land, hire your people with Crowns 👑 (won in battles, mines and portals) and give them jobs. Your kingdom keeps working while you’re away. Craft over 40 kinds of things for your backpack, delve 10 levels into the mines, step through portals into four realms, beat bandit camps, hold off raiders, raid rivals, and found or join an alliance to fight a boss together every week.',
    href: '/regnum',
  },
  {
    update: '19.5.1',
    icon: '🏅',
    title: 'Regnum counts in the divisions',
    text: 'Every 25 Glory you win in Regnum this season is a division point (up to 40), alongside race tracks, Player Fights, the Rift and Crystal Stack.',
    href: '/league',
  },
  {
    update: '19.5.1',
    icon: '🧱',
    title: 'Public levels up front',
    text: 'Basic levels, Public levels and the Island now have the big buttons on the home page. Try the public levels: they’re made by players, with new ones every day.',
    href: '/levels',
  },
  {
    update: '19.5.1',
    icon: '🌀',
    title: 'Rift runs keep your progress',
    text: 'Leaving a Rift Run in the middle of a floor no longer ends it. Your run is saved after the last floor you cleared: press Continue and that floor starts again.',
    href: '/rift',
  },
  {
    update: '19.5.1',
    icon: '🥇',
    title: 'Ranks can’t drop any more',
    text: 'A bug could wipe out rank quests you had already finished when two quest checks happened at the same moment, so some players dropped a rank. Quests are now only ever added, and everyone’s finished quests have been given back. Your rank is also checked as soon as you come back, not only on the Quests page.',
    href: '/quests',
  },
  {
    update: '19.5.1',
    icon: '🗺',
    title: 'East Yore',
    text: 'In Nations, East Yre is now called East Yore, and its capital Port Yore.',
    href: '/nations',
  },
  {
    update: '19.5.1',
    icon: '🗺',
    title: 'New game: Nations',
    text: 'One shared map for everyone, live. Join Konavolo, Nakinea, Halvah, Yore or East Yore and do your deeds each day: build cities, trade with neighbours, defend, explore and throw festivals. In Konavolo, trading from Okofaar in the south and defending Rahafaar in the north count double. Everyone’s exploring adds up and uncovers the map, and at 300 the storms round the island of Shravea clear. A live feed shows what everyone is doing, and you get a notification when your city grows.',
    href: '/nations',
  },
  {
    update: '19.5.1',
    icon: '🏆',
    title: 'Teams Battle, and an invite-only Island',
    text: 'The Island is now invite-only: admins can let players in, and you get a notification when they do. The Island’s first event is Teams Battle: next time you come in, pick Crimson Phoenix, Azure Tide, Emerald Grove or Golden Sun. Beating monsters, raid bosses, other teams, jobs, relics and secrets all score for your team, and everyone’s name tag shows their team’s colour.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🏙',
    title: 'Towns that fit their islands, and stranger islands',
    text: 'Towns are built in their island’s style: adobe in the desert, log cabins in the snow, stilt huts in the jungle, pagodas among the blossoms, round huts on the savanna, beach bungalows on the reefs. Cities have apartment blocks, ring roads, clock towers and billboards, and towns windmills or water towers. Townspeople are real people with names from their island’s culture. Visit Aetheria, floating in the sky; Abyssia, a city in a dome under the sea; and Bouncia, with low gravity, bounce pads and speed tiles. Find portals, secret places, and guestbook signs that show who was there, and press 🏠 to go home.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🗣',
    title: 'Islanders with things to do',
    text: 'Talking to an islander now gives you choices: take their daily job, buy food that heals or boosts you, ask for secrets or directions, have a bard play you a song, or pay a guard to find you a fighter to duel. Out in the wild, thieves, pirates, mercenaries, rogue knights and cultists live in camps, each with their own name.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🐉',
    title: 'Every raid boss fights its own way, and fixes',
    text: 'The Magma Colossus leaves lava pools and calls meteors, the Frost Wyrm breathes ice that slows you, the Sand Pharaoh teleports behind you and pulls you into sandstorms, the Jungle Titan sends shockwaves you must jump and vines that root you, and the Storm Roc calls lightning and blows you away. Fixed: flying no longer drops you suddenly (you glide down gently when you run out, and can climb again sooner), other players move smoothly, and bosses no longer misbehave after you leave. Things shatter into spinning, bouncing shards, and the chat scrolls back through older messages.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🐉',
    title: 'Boss raids',
    text: 'Five giant raid bosses live on the big islands: the Magma Colossus, Frost Wyrm, Sand Pharaoh, Jungle Titan and Storm Roc. Everyone fights the same boss with one shared health bar, so team up. They slam, fire rings of shots and call for help, and get angrier when they are hurt. Everyone who helps shares coins, crystals, XP, proficiency and 2 stat points. They come back 20 minutes later.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🏙',
    title: 'Cities, ports and 200 islanders',
    text: 'Towns are now cities, towns or villages, each with its own ground (sandstone, marble, boardwalk, blossom tiles…). Cities have fountains, markets, walls and lamps; villages have hay and fences. Towns by the sea have piers with boats, and seaside cities a lighthouse. 200 islanders live in the world, each with their own name, look, job and things to say, and every landmark has a master to meet for a reward, like the Lighthouse Master.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🪽',
    title: 'Flying you can see, and a Flight skill',
    text: 'Every hero shows their own gear while flying: Gamer’s jetpack with flames, Nimbus’s cloud, Techawave’s hoverboard, Parkster’s glider, Avcooon’s spinning space fold, wings and more. Flying is a skill now: it grows as you fly, a Sky Trainer in every town can train it, and each level adds stamina, speed and climb. Press X (or ✈) to take off from anywhere.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '📈',
    title: 'Stat points and proficiency from fighting',
    text: 'Every 15 monsters you beat gives you a stat point, on top of the points from levels. Beating monsters also gives much more proficiency than before. And Crystal Stack no longer turns down fast tapping.',
  },
  {
    update: '19.5.1',
    icon: '🌀',
    title: 'Active items, and warping (with a Warp Crystal)',
    text: 'Five new item cards that do something when you use them. 🌀 Warp Crystal: the only way to warp, straight to any town you’ve found or your house. ✴️ Blink Stone: blink 18 m forward. ⚡ Storm Totem: plants a totem that zaps the nearest enemy. 🌿 Healing Totem: heals you while you stand near it. 🎎 Decoy Doll: monsters chase it instead of you. Your hotbar now holds 5 cards (keys 1 to 5).',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🪽',
    title: 'Every hero flies their own way',
    text: 'Flight now depends on your hero. Rarer heroes fly faster and longer, quick heroes are speedy but tire sooner, and sturdy ones fly for ages. Some have their own style: Avcooon’s Space Fold is the fastest of all, Parkster’s Parkour Glide is really quick, Nimbus rides a cloud with huge stamina, and Gamer has a jetpack. Going up or flying straight uses stamina at the same rate, and dropping (Shift, or ⤓ on a phone) fills it back up.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🎛',
    title: 'An ability bar',
    text: 'Five moves, each on its own key, each with its own cooldown shown on the bar: F attack, R special, G Dash Strike (charge through enemies), V Shockwave (a blast that throws them back) and C Ultimate (your special at full power, unlocked at Adept proficiency). On a phone or iPad, just tap them.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '💥',
    title: 'Attacks you can really see',
    text: 'Every attack in the island world is now solid and glowing, so it shows up against the sky: bullets with a white-hot core and a trail, thick beams, sweeping sword slashes, domes with glowing edges, meteors with fiery tails. Hits burst into sparks where they land, specials shake the screen, and you flash red when something hits you. Shots really fly: they only hurt what they reach.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '✦',
    title: 'Hero proficiency',
    text: 'Every hero now has its own proficiency, from Untrained up to Legend, earned by beating things with that hero: monsters (tougher ones give more), new kinds for your monster book, the Warden, bounties, relics, the Secret Isle and hits in PvP. Each rank makes that hero hit 4% harder and pays 💠 Mastery Crystals.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🔍',
    title: 'Zoom the map, and chat that works',
    text: 'Zoom the world map with the mouse wheel, a pinch or the ＋/－ buttons, and drag to look around. Close up, it redraws sharp and shows landmarks, houses and even the townspeople. Island chat now works for everyone straight away, and it shares the chat with players on the rest of the site.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🌊',
    title: '51 islands, far apart, and no warping',
    text: 'The island world now has 51 islands with long stretches of sea between them. There’s no warping: swim, fly (jump, then jump again in the air; hold to climb, let go to glide) or buy a Navigator’s boat. The boat costs an absurd 🪙50,000 and lasts one voyage. You carry on where you left off, and a hidden 52nd island waits in the mist for anyone who finds its three relics.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🧗',
    title: 'Jump-climbing really works',
    text: 'Houses and landmarks are solid now, and you can climb them by jumping from step to step: the pyramid, the temple, the giant baobab and sakura, and the lighthouse have stepping stones up to the top. Quick taps on the jump button always count, and a jump pressed just before landing still happens.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '⚔',
    title: 'Attacks like the real game, on every device',
    text: 'The attack, special and jump buttons now work on phones, iPads and computers. Every hero attacks like their weapon in the normal game: Gamer’s spray of wide bullets, Genesis’s domain, beams, novas, meteors and more. Mastery with a hero earns 💠 Mastery Crystals, which unlock new attack styles (twin casts, wider attacks, overdrive, afterimages, an ultimate) and pay for changing your island hero (💠3).',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🧵',
    title: 'Avatar creator, chat and smoother players',
    text: 'Make your own avatar with hairstyles, shirts, hats and hundreds of colours for hair, skin and clothes. Chat with everyone on the islands, with speech bubbles over your heads. Other players now move smoothly between updates instead of jumping about.',
    href: '/world',
  },
  {
    update: '19.5.1',
    icon: '🏘',
    title: 'Townspeople, habitats, stats and moving items',
    text: 'Every town has a Shopkeeper, Navigator, Healer, Tailor, Blacksmith, Bounty Master, Guide and Card Keeper. 45 monsters now live in habitats (burrows, nests, webs, lava vents and more). Each level gives you stat points to spend. Items lie on the ground looking like the real thing and move about. Each card has a few uses, then goes back out into the world, and finding one you already have just sends it somewhere else.',
    href: '/world',
  },
  {
    icon: '🏝',
    title: 'The Island is now a whole world',
    text: 'Nineteen islands in one shared world: Bacika, deserts, savanna, snow, jungle, swamp, a cherry grove and two volcanoes. See other players with their names and health bars, pick an island to start on, explore with fullscreen, and watch the map fill in as you go. Some islands are big, some tiny, some have landmarks and towns.',
    href: '/world',
  },
  {
    icon: '📖',
    title: 'Monsters, item cards, houses and PvP',
    text: '22 monsters with a monster book that fills in as you defeat them. Item cards with real powers (speed, shields, PvP boosts and more) that you find in chests, each with a limit on how many players can own it. Move into a house in a town, and turn PvP on to fight other players outside towns. The easy joystick is back.',
    href: '/world',
  },
  {
    icon: '🎬',
    title: 'Real cinematics for seven characters',
    text: 'Avcooon, Debug, Parkster, Nimbus, Gamer, Unknown and Techawave now each play a 3D cinematic for their special attack, like Dimension. The attack’s name slams onto the screen, and the enemies take the damage during the animation and vanish. Avcooon’s own scene is improved too.',
  },
  {
    icon: '💎',
    title: 'Crystal Stack has a world rank',
    text: 'Your Crystal Stack score now goes on a world rank. The server replays your taps, so scores can’t be faked. Your best tower each season also scores division points.',
    href: '/stack',
  },
  {
    icon: '🏅',
    title: 'Skill points in divisions',
    text: 'Divisions now score four ways: race tracks, Player Fights, the Rift and Crystal Stack, a pure skill game. Everyone has been told which division they’re in.',
    href: '/league',
  },
  {
    icon: '🏝',
    title: 'The Island: a 3D world to fight in',
    text: 'Explore a 3D island with a safe village, a beach, a forest and a mountain. Fight crabs, slimes, wolves and golems for XP and level up. Every hero plays, and graphic heroes bring giant effects. This is just the first island.',
    href: '/world',
  },
  {
    icon: '💎',
    title: 'New game: Crystal Stack',
    text: 'Drop slabs to build the tallest crystal tower. What hangs over is cut off, a perfect drop keeps it wide, and every tenth slab is a crystal. Beat your best.',
    href: '/stack',
  },
  {
    icon: '✨',
    title: 'Big graphics for seven characters',
    text: 'Avcooon, Debug, Parkster, Nimbus, Gamer, Unknown and Techawave now have giant, themed attack effects that grow with the number of enemies around them. Anything they defeat breaks apart and vanishes in their style.',
  },
  {
    icon: '🧬',
    title: 'Seven new characters, and the Arcane family’s story',
    text: 'One new character in every tier except Super Secret: Pennywhistle, Lanternjack, Magpie, Ironbloom, Starforger, Cipher and, at Almost OP, Unknown, the missing father of the Arcane family. Mage, Glitch, Debug, Error, Hacker, Gameover and Unknown now all tell the same story from their own side.',
    href: '/gacha',
  },
  {
    icon: '🏅',
    title: 'Divisions: everyone is in one',
    text: 'Everyone is now in a division automatically, new accounts start in the lowest, and existing accounts were placed by how well they have played. Points are counted a new way: race tracks, Player Fights and the Rift all score together. The season starts and ends by itself.',
    href: '/league',
  },
  {
    icon: '📜',
    title: 'Rank quests are skill challenges now',
    text: 'No more riddles. Each rank has two hard, clearly written challenges: fast times, deep Rift runs with a Common hero, Player Fight wins, World’s Bests and more. Complete them in the game, then claim them on the Rank Quests page.',
    href: '/quests',
  },
  {
    icon: '🎭',
    title: 'Level makers choose the characters',
    text: 'When you build a public level, you can now allow only the characters you choose.',
    href: '/levels/new',
  },
  {
    icon: '🌀',
    title: 'Rift Run fixed past floor 73',
    text: 'Runs got stuck on floor 73 because there was nothing left to choose. Three boons can now be taken for ever, and runs stuck there can carry on.',
    href: '/rift',
  },
  {
    icon: '🕹️',
    title: 'Joysticks stay put',
    text: 'The mobile joystick now stays in one fixed place, away from the corner, in levels and in Player Fights.',
  },
  {
    icon: '🦝',
    title: 'Avcooon’s Dimension is the best attack',
    text: 'Dimension now does 70 damage with unlimited range, and it’s the quickest attack too. In levels it reaches every enemy on the map. In Player Fights it hits your opponent anywhere in the arena, almost at once, every 3 seconds. Its video plays the first time in each level or fight.',
  },
  {
    icon: '💣',
    title: 'Parkster’s Chain Barrage',
    text: 'Rockslide Call is gone. Parkster now flings bombs in 16 directions at once. In levels, every enemy a blast catches explodes too, setting off the ones near it. In Player Fights, each bomb sets off a chain of three blasts, and up to three can hit.',
  },
  {
    icon: '📜',
    title: 'Player ranks and riddle quests',
    text: 'Every player now has a rank, from New, Beginner and Amateur through Elite, Pro and Legend to the Gods, and at the very top, Universive God. To climb, solve the quests. They’re riddles: nobody tells you what they want. Work it out, do it, and claim it on the Rank Quests page. Each rank has two, and they get very hard.',
    href: '/quests',
  },
  {
    icon: '🌀',
    title: 'New mode: Rift Run',
    text: 'Endless floors with a new layout every time, and enemies that get tougher and faster. After each floor, pick 1 of 3 boons that stack for the rest of the run. One knockout ends it. Boss floors every 5th, Emerald Shards for each floor (with a daily limit), and a world leaderboard for the deepest run.',
    href: '/rift',
  },
  {
    icon: '🏅',
    title: 'Leagues with promotion and relegation',
    text: 'A new ladder for everyone, with up to 20 players in each league and more leagues as people join. Race leagues have two legs on two tracks; PvP leagues have two legs against each player. Every 14 days, League 1’s bottom three go down and its top four play a finals tournament, while up to three come up from the league below.',
    href: '/league',
  },
  {
    icon: '🔴',
    title: 'Live tournaments',
    text: 'Tournaments can now be a league, a knockout, or groups then a knockout, with or without computer teams. In a live one, matchups are drawn the moment it starts and each round follows the last. Press Join within 3 to 5 minutes (set by the organiser) or you lose automatically. A pop-up tells you when your match is on.',
    href: '/kdv?tab=tournaments',
  },
  {
    icon: '🦝',
    title: 'New hero: Avcooon (Almost OP)',
    text: 'A Nature raccoon who can see the fourth direction, and now the strongest hero of all. His attack, Dimension, plays a 3D cutscene as space folds in and crushes everything around him. Bought with a lot of Maromono earned in the Cup of Unity, or given by the Godly Admin.',
    href: '/kdv',
  },
  {
    icon: '🌊',
    title: 'New hero: Techawave (Super Secret)',
    text: 'A Tech hero who counts the year in Cyber Mondays. His Cyberwave sweeps three tiles wide, knocking enemies back and freezing them while they buffer. He has his own story too. Bought with Maromono earned in the Cup of Unity, or given by the Godly Admin.',
    href: '/kdv',
  },
  {
    icon: '⚖️',
    title: 'Balance changes',
    text: 'To make room at the top, Secret heroes are a little weaker, and Parkster and Debug have less health, speed and protection. Parkster also hits a bit softer in Player Fights and with Rockslide.',
  },
  {
    icon: '💱',
    title: 'Currency exchange',
    text: 'Swap between Maromono, Emerald Shards and Aizodon. Swapping there and back always costs a little, and you can get up to 500 Maromono a day this way. Heroes can only be bought with Maromono you earned in the Cup.',
    href: '/exchange',
  },
  {
    icon: '📨',
    title: 'Feedback to the admins',
    text: 'Send the admins an idea, a bug or a report, and see their reply in your notifications.',
    href: '/feedback',
  },
  {
    icon: '🗳️',
    title: 'Heroes are ranked by your votes only',
    text: 'The automatic hero power ranking is gone. The Top 3 vote now shows the full standings, updating as people vote.',
    href: '/heroes',
  },
  {
    icon: '🎲',
    title: 'Cup of Unity redraws cost more',
    text: 'Redrawing player choices now costs more Emerald Shards or Aizodon, and rises faster each time.',
    href: '/kdv',
  },
  {
    icon: '📺',
    title: 'Watch the Cup of Unity',
    text: 'Matches now play out on the pitch: watch every strike, dodge, heal and knockout, with a scoreboard and the list of who scored. Pause, speed up or skip, and watch the AI teams’ matches too. Every player now has a pixel-art character, the clubs have names in the Time Crystal language, and there’s a Rules page. Your squad and progress stay as they were.',
    href: '/kdv',
  },
  {
    icon: 'Ⓜ️',
    title: 'Maromono: evolutions, boosts and club merch',
    text: 'The Cup of Unity has its own money, Maromono, earned only by playing. Use it to buy the exact player card you want, upgrade cards, evolve them through Rising, Elite and Unity Legend, buy one-match boosts, and dress your club with crests, banners, card frames and manager titles.',
    href: '/kdv',
  },
  {
    icon: '🏆',
    title: 'Kerbe Der Vija Copa: the Cup of Unity',
    text: 'A new team battle card game. Draw 7 starters and 3 subs from 133 new player cards (overall 60 to 140), picking from 5 choices for each spot. Redraws cost Emerald Shards or Aizodon, and more each time. Shout orders, unleash your stars and make substitutions. Play a 20-team league against AI whenever you like, or join tournaments against real players.',
    href: '/kdv',
  },
  {
    icon: '⬡',
    title: 'Free Aizodon from admins',
    text: 'Admins can now give players Aizodon for free.',
  },
  {
    icon: '🗳️',
    title: 'Vote for the Top 3 heroes',
    text: 'Pick your top 3 best heroes and see which three the players rate highest. Your 1st pick scores 3 points, 2nd 2 and 3rd 1. One vote each, and you can change it whenever you like. World Tour country heroes aren’t part of the vote or the power ranking.',
    href: '/heroes',
  },
  {
    icon: '🏃',
    title: 'Parkster’s new attack: Parkour Blitz',
    text: 'Instead of a kick in place, Parkster now vaults from enemy to enemy, hitting up to 4 in one go. In Player Fights, aim near your opponent and he leaps straight at them, even up onto towers, and lands the kick.',
    href: '/pvp',
  },
  {
    icon: '🌧️',
    title: 'Nimbus is weaker',
    text: 'Nimbus now moves and attacks more slowly, takes less to knock out, has one perk instead of three, and her rain cloud is smaller and weaker.',
  },
  {
    icon: '🏃',
    title: 'Parkster: parkour, not bullets',
    text: 'Parkster has put the gun down. His normal attack is now a Vault Kick that clears an arc and knocks enemies back. In Player Fights he can double-jump, run up walls, dash with Free Run (Q), and call a giant boulder that rolls up ramps and flattens whoever is in the way.',
    href: '/pvp',
  },
  {
    icon: '🌍',
    title: 'World Tour: a 15-day card event',
    text: '17 countries, 17 new levels and 17 new heroes, from Mei-Lin in Taiwan to Amira in Egypt. Clear a country’s level to earn one of its hero’s cards (up to 2 a day for each country). Collect 5 cards to keep the hero. The event runs until 13 December. Each level has its own World Record.',
    href: '/world-tour',
  },
  {
    icon: '👨‍👩‍👧‍👦',
    title: 'Error, Hacker and Gameover join the family',
    text: 'Three new Secret heroes, all children of the Mage and siblings of Glitch and Debug. Error bursts a freezing red warning around him (0.4% to drop from a cleared level), Hacker fires three beams of code (0.3%), and Gameover swings a great scythe all around her (0.15%). Each has their own story.',
    href: '/heroes',
  },
  {
    icon: '🏰',
    title: 'Crystal Plaza: a much bigger Player Fight',
    text: 'The arena is now huge, with towers, ramps, bridges and crates you can climb and jump onto, and snipe from the high ground. Every shot fires three bullets with much longer range, and shots near your opponent snap onto them to make aiming easier. You can play in 3D or in a new top-down 2D view. Look around from the towers: you can see a Zoo, a Casino, a Castle, a Windmill Farm, a Beach Harbor, a Rocket Pad and a Graveyard.',
    href: '/pvp',
  },
  {
    icon: '💪',
    title: 'Parkster is Secret, Gamer is upgraded, and a Hero Power Ranking',
    text: 'Parkster is now a Secret hero (0.2% to drop) and the strongest hero in the game, with twice the health, faster everything and a much stronger Rockslide. Gamer is upgraded to Mythic with better stats, five bouncing shots and a third perk. The new Hero Power Ranking scores every hero: Parkster is #1, Debug #2 and Gamer #3. Players who already own Parkster keep him.',
    href: '/heroes',
  },
  {
    icon: '🧩',
    title: 'Two new heroes: Debug and Gambler',
    text: 'Debug is Glitch’s brother, and the two are the Mage’s children. He is the strongest Secret hero (0.5% to drop from a cleared level): tough, fast and quick to shoot, with a hard-hitting Hotfix ring that freezes enemies. Gambler is Gamer’s oldest friend, a Rare hero in the gacha whose Loaded Dice bounce and burst. Both have their own story.',
    href: '/gacha',
  },
  {
    icon: '⬆️',
    title: 'Max level 30 and Total OVRL',
    text: 'Heroes can now reach level 30, with new upgrades at every level from 21 to 30. On profiles, OVRL is now your Total OVRL: every hero’s power added together, not just your best hero’s.',
    href: '/level-up',
  },
  {
    icon: '📊',
    title: 'Average World Rank',
    text: 'A new rank for everyone: on every level you have played, take your place on that level’s World Record list, then average those places to 3 decimal places. The lowest average ranks first.',
    href: '/rank',
  },
  {
    icon: '✦',
    title: 'Hero abilities in Player Fights',
    text: 'Every hero now brings their own ability into a Player Fight: their signature weapon becomes a volley, a strike, a beam, a shockwave or a timed blast. Press E or right click (✦ on a phone) and wait out the cooldown.',
    href: '/pvp',
  },
  {
    icon: '🆕',
    title: 'Unplayed sign on public levels',
    text: 'Public levels you have not cleared yet now show an Unplayed sign, so you can find the ones you have not tried.',
    href: '/levels',
  },
  {
    icon: '🕹️',
    title: 'Bigger jump button',
    text: 'On phones the jump button is now as big as the attack button and sits right above it.',
  },
  {
    icon: '🎁',
    title: 'New Secret hero chances',
    text: 'Each level you clear now gives Bunny a 0.3% chance, Glitch 0.7% and Nimbus 0.1%.',
    href: '/events',
  },
  {
    icon: '🛡',
    title: 'Admin tiers',
    text: 'Admins now have tiers: Admin, Super Admin, Ultra Admin, Co-Godly Admin and the Godly Admin, with 11 spots in all. Higher tiers can do more, and each tier can only promote to the tier directly below it. Only the Godly Admin can promote higher.',
  },
  {
    icon: '🗺️',
    title: 'Six paths, six stories',
    text: 'Pick a path: the Normal Path (the original), the Nature Path, the Shadow Path, the Sea Path, the Politics Path or the Fire Path. Each has 11 crystal levels with its own look, its own kind of map, a story card before every level and a boss at the end. Every level on every path has its own World Record.',
    href: '/paths',
  },
  {
    icon: '⚔️',
    title: 'Player Fight is now 3D',
    text: 'PvP is now a 3D fight: pick your hero, aim with the crosshair and fire. Every hero fights differently, and your health comes back a few seconds after the last hit. Challenge someone and they see it on any page, even the home page, for 10 minutes. Close the window while you wait: when they accept, you are taken straight into hero select.',
    href: '/pvp',
  },
  {
    icon: '🚨',
    title: 'A much quieter cheat catcher',
    text: 'Only clear-cut cases are flagged now, a couple per day at most. Standing on a wall tile no longer counts against anyone.',
  },
  {
    icon: '📌',
    title: 'Pin your heroes',
    text: 'Tap 📍 Pin on any hero in the hero list to keep them at the top. Tap 📌 Pinned to unpin. Your pins are remembered on this device.',
  },
  {
    icon: '⚔️',
    title: 'PvP Arena and challenges',
    text: 'Fight another player live in the Arena: dodge, fire, and land 5 hits before they do. You can also challenge a friend by username or #ID to a live race or an arena fight. They get a notification and 5 minutes to accept. Arena wins count on the PvP rank and earn Emerald Shards too.',
    href: '/pvp',
  },
  {
    icon: '🏁',
    title: 'New: PvP Race',
    text: 'Race another player on the same level and the faster finish wins. Play a live race against someone who’s online, or race the recorded run of any player as a ghost. Win to climb the PvP rank (everyone starts at 1000) and earn Emerald Shards. Help abilities are off in races.',
    href: '/pvp',
  },
  {
    icon: '👑',
    title: 'Super admin',
    text: 'Only the super admin can give heroes or tryouts, and take heroes away from players. Other admins can still fix records, send warnings and use the Admin chat.',
  },
  {
    icon: '👾',
    title: 'New mode: Multienemy Craze',
    text: 'Pick 1, 2, 3 or 5 minutes and beat as many enemies as you can. Every enemy you beat is replaced by a new one, and they get tougher as you go. Each round length has its own world rank.',
    href: '/craze',
  },
  {
    icon: '🃏',
    title: 'Card gacha',
    text: 'Draws now give hero cards, and every hero has the same chance. Collect enough cards to unlock a hero: Rare 2, Epic 3, Legendary 5, Mythic 8. One card costs 7 Emerald Shards, ten cost 60. A card for a hero you own gives 1 shard back. Cards you’ve collected are saved.',
    href: '/gacha',
  },
  {
    icon: '🕹️',
    title: 'Easier phone controls',
    text: 'The joystick reacts sooner, doesn’t flicker between directions near a diagonal, gives a tiny buzz when you turn, and has more room. Holding the fire zone now keeps attacking, and auto-fire shoots basic bullets only.',
  },
  {
    icon: '🎡',
    title: 'Daily wheel and quests',
    text: 'Spin the wheel once a day for Emerald Shards, Aizodon or a hero card, and finish three daily quests for more rewards.',
    href: '/daily',
  },
  {
    icon: '🤝',
    title: 'Trading',
    text: 'Offer Emerald Shards and hero cards to other players for theirs. They accept or decline, and the swap happens all at once.',
    href: '/trade',
  },
  {
    icon: '👥',
    title: 'Players list and email',
    text: 'The Players page shows everyone straight away, most recently online first. You can link an email to your account from your profile if you want to (it stays private).',
    href: '/profiles',
  },
  {
    icon: '🚨',
    title: 'Cheat catcher',
    text: 'The game now records a short replay of every run. Runs that look impossible are held back, and the admins watch the replay and choose Cheat or No cheat before anything is said to the player.',
  },
  {
    icon: '🪨',
    title: 'Parkster’s Rockslide Call, reworked',
    text: 'One boulder that rolls fast the way he faces, crushing every enemy in its path and scooping up shards. Aim it, and it’s ready again in under a second.',
  },
  {
    icon: '⚖️',
    title: 'Fairer special weapons',
    text: 'Weapons that beat the final boss in a few seconds at level 1 (such as Starfall, Carrot Barrage, Aurora Prism, Dragon Breath, Gatling Arm and Venom Fangs) now hit for normal damage, and get stronger as you level up.',
  },
  {
    icon: '💬',
    title: 'World chat and admins',
    text: 'Talk to everyone in the World chat. Admins have their own chat and an Admin panel for fixing records, giving heroes or tryouts, and making other players admins.',
    href: '/chat',
  },
  {
    icon: '🛡',
    title: 'Run checking and warnings',
    text: 'Every run on a World’s Best list is now checked: it must really have taken as long as it says, and be possible at the fastest speed any hero can reach. Made-up times are refused, and the player gets a warning.',
  },
];

function OvenheadPortrait() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const hero = CHARACTERS.find((c) => c.id === 'ovenhead');
    const ctx = ref.current?.getContext('2d');
    if (!hero || !ctx) return;
    const look = getCharacterLook(hero, 'human');
    const sprite = getSpriteCanvas('update10:ovenhead', look.sprite, look.palette, 5);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 80, 80);
    ctx.drawImage(sprite, 0, 0, 80, 80);
  }, []);
  return <canvas ref={ref} width={80} height={80} className="update-portrait" aria-label="Ovenhead" />;
}

export default function UpdateLog() {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false); // the pop-up shows this update; the full log on request

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SEEN_KEY) !== CURRENT_UPDATE) setOpen(true);
    } catch {
      /* no storage: don't nag every page load */
    }
    const show = () => {
      setFull(false);
      setOpen(true);
    };
    window.addEventListener(SHOW_UPDATES_EVENT, show);
    return () => window.removeEventListener(SHOW_UPDATES_EVENT, show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function close() {
    setOpen(false);
    try {
      window.localStorage.setItem(SEEN_KEY, CURRENT_UPDATE);
    } catch {
      /* ignore */
    }
  }

  if (!open) return null;
  return (
    <div className="update-backdrop" onClick={close}>
      <div className="update-log" role="dialog" aria-modal="true" aria-labelledby="update-title" onClick={(e) => e.stopPropagation()}>
        <button className="update-close" onClick={close} aria-label="Close">
          ✕
        </button>
        <div className="update-head">
          <OvenheadPortrait />
          <div>
            <span className="update-version">{full ? 'Every update' : `Update ${CURRENT_UPDATE}`}</span>
            <h2 id="update-title">{full ? 'The full update log' : 'What’s new in Time Crystal'}</h2>
          </div>
        </div>
        <div className="update-tabs">
          <button className={`ability-btn${full ? ' story-skip' : ''}`} onClick={() => setFull(false)}>
            ✨ This update
          </button>
          <button className={`ability-btn${full ? '' : ' story-skip'}`} onClick={() => setFull(true)}>
            📜 Full update log
          </button>
        </div>
        <ul className="update-notes">
          {(full ? NOTES : NOTES.filter((n) => n.update === CURRENT_UPDATE).length ? NOTES.filter((n) => n.update === CURRENT_UPDATE) : NOTES.slice(0, 3)).map((n, i, list) => (
            <li key={n.title}>
              {full && n.update && n.update !== list[i - 1]?.update && <div className="update-group">Update {n.update}</div>}
              <span className="update-icon" aria-hidden="true">
                {n.icon}
              </span>
              <div>
                <strong>{n.title}</strong>
                <p>{n.text}</p>
                {n.href && (
                  <Link href={n.href} onClick={close}>
                    Take a look ▸
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
        <button className="update-ok" onClick={close}>
          Let’s go!
        </button>
      </div>
    </div>
  );
}

export function WhatsNewButton() {
  return (
    <button className="whats-new" onClick={() => window.dispatchEvent(new Event(SHOW_UPDATES_EVENT))}>
      ✨ What’s new in Update {CURRENT_UPDATE}
    </button>
  );
}
