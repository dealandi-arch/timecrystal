// How everything works, in a few steps each. Shown on /tutorials and linked from every group on the home page.

export interface Guide {
  id: string;
  icon: string;
  title: string;
  href: string;
  steps: string[];
}
export interface GuideGroup {
  id: string;
  icon: string;
  title: string;
  blurb: string;
  guides: Guide[];
}

export const GUIDE_GROUPS: GuideGroup[] = [
  {
    id: 'start',
    icon: '🚀',
    title: 'Getting started',
    blurb: 'New here? Start with these.',
    guides: [
      {
        id: 'account',
        icon: '👤',
        title: 'Your account',
        href: '/',
        steps: [
          'Press Sign up at the top of the home page. Pick a nickname and a password (8 or more characters). No email needed.',
          'You get a 7-digit Initial ID. There is no password recovery, so remember your password. Tap the 👁 eye to check what you typed.',
          'Signed in, your Emerald Shards, Aizodon, heroes and records are saved to your profile. Open My profile to see them.',
        ],
      },
      {
        id: 'basic',
        icon: '⚔️',
        title: 'Basic levels',
        href: '/play',
        steps: [
          'Pick a hero, then beat every enemy in the level to clear it.',
          'Move with the arrow keys or WASD (or the joystick on a phone). Attack with Space or J, switch weapon with Q, use your skill with E.',
          'Your hero’s speciality and special weapon are on from the start. You can turn them off in Settings.',
          'Find the hidden 💎 Emerald Shards in each level, and set fast times for the world records.',
        ],
      },
      {
        id: 'public',
        icon: '🧱',
        title: 'Public levels',
        href: '/levels',
        steps: [
          'Levels built by players. Pick any one and play it: clearing one pays Aizodon.',
          'Every public level has its own world records, and there is a Public Levels Rank.',
          'Press Make your own to open the Level Builder, then publish it for everyone to play.',
        ],
      },
    ],
  },
  {
    id: 'compete',
    icon: '🏅',
    title: 'Divisions & ranks',
    blurb: 'Climb your division every season, and your player rank for good.',
    guides: [
      {
        id: 'divisions',
        icon: '🏅',
        title: 'Divisions',
        href: '/league',
        steps: [
          'Everyone is in a division. New players start in the lowest one.',
          'Score points five ways: race tracks, Player Fights, the Rift, Crystal Stack and Regnum Glory.',
          'A season lasts 14 days. Finish near the top to go up a division, and stay out of the bottom to avoid the drop.',
          'You need points to go up. If someone in the top 3 has 0 points, the 1st place of the division below jumps up two divisions in their place.',
          'Open Divisions to see your table and how many points you have from each way.',
          'Division 1’s top 4 play the finals. A tie is won in many ways: 2 race legs, the deepest Rift run, the tallest Crystal Stack, the most Regnum Glory and Player Fights. Only what you play during the finals counts. You’re told when to play. Don’t press Skip: it puts you out.',
          'The Winners history on the Divisions page lists every season’s champion and runner-up.',
        ],
      },
      {
        id: 'quests',
        icon: '📜',
        title: 'Rank quests',
        href: '/quests',
        steps: [
          'Every player has a rank, from New up to Universive God.',
          'Each rank has two skill challenges, clearly written: fast times, deep Rift runs, Player Fight wins, World’s Bests and more.',
          'Do them in the game, then claim them on the Rank Quests page to go up a rank. Finished quests are never lost.',
        ],
      },
      {
        id: 'rift',
        icon: '🌀',
        title: 'Rift Run',
        href: '/rift',
        steps: [
          'Endless floors with a new layout every time. Enemies get tougher and faster as you go.',
          'After each floor, pick 1 of 3 boons. They stack for the rest of the run. Every 5th floor is a boss.',
          'One knockout ends the run. If you leave in the middle of a floor, your run is saved after the last floor you cleared: press Continue.',
        ],
      },
      {
        id: 'stack',
        icon: '💎',
        title: 'Crystal Stack',
        href: '/stack',
        steps: [
          'Drop slabs to build the tallest tower. Anything hanging over the edge is cut off.',
          'A perfect drop keeps the tower wide, and a few in a row make it grow back.',
          'Your best tower goes on a world rank and scores division points.',
        ],
      },
      {
        id: 'pvp',
        icon: '🏁',
        title: 'PvP: Fights & Races',
        href: '/pvp',
        steps: ['Race other players on the tracks, or fight them in the arena.', 'Wins count for your division and for some rank quests.'],
      },
      {
        id: 'ranks',
        icon: '📊',
        title: 'World ranks & votes',
        href: '/rank',
        steps: [
          'Average World Rank: your average place across all the levels you’ve played.',
          'There are also ranks for 3D worlds, events and public levels.',
          'Vote for your top 3 heroes: your 1st pick scores 3, your 2nd 2 and your 3rd 1.',
        ],
      },
    ],
  },
  {
    id: 'events',
    icon: '🎟️',
    title: 'Events',
    blurb: 'Limited-time things to do, and daily rewards.',
    guides: [
      {
        id: 'events',
        icon: '🎟️',
        title: 'Events',
        href: '/events',
        steps: ['Limited-time tryouts and special levels. Some unlock Secret heroes.', 'Your event results go on the Event Rank.'],
      },
      {
        id: 'tour',
        icon: '🌍',
        title: 'World Tour',
        href: '/world-tour',
        steps: ['A limited-time event. Pick a country and play its level to win a card.', 'Collect enough cards from a country to get its hero. Heroes you collect are yours to keep after the tour ends.'],
      },
      {
        id: 'kdv',
        icon: '🏆',
        title: 'Cup of Unity (KDV)',
        href: '/kdv',
        steps: [
          'A team battle card game: draw 7 starters and 3 subs, choosing from 5 player cards for each spot.',
          'Shout orders, use your stars and make substitutions as the match plays out.',
          'Earn Maromono by playing, and spend it on cards, upgrades, boosts and club gear. Tournaments run too.',
        ],
      },
      {
        id: 'daily',
        icon: '🎡',
        title: 'Daily wheel & quests',
        href: '/daily',
        steps: ['Spin the wheel once a day for a prize.', 'Finish the daily quests for extra rewards. They change every day.'],
      },
    ],
  },
  {
    id: 'worlds',
    icon: '🌐',
    title: 'Worlds & kingdoms',
    blurb: 'Big shared worlds that keep going while you’re away.',
    guides: [
      {
        id: 'island',
        icon: '🏝',
        title: 'The Island',
        href: '/world',
        steps: [
          'A 3D world of islands. Admins let players in. Explore, fight monsters, level up and fly.',
          'Every island has its own quirk: low gravity, ice, storms, giants, treasure and more. Look at the top of the screen when you land.',
          'Talk to islanders: each kind does you a different favour once a day. They also give jobs, sell food and know secrets.',
          'Team up against raid bosses, find relics to open the Secret Isle, and use the 🏠 button to go home.',
        ],
      },
      {
        id: 'regnum',
        icon: '👑',
        title: 'Regnum',
        href: '/regnum',
        steps: [
          'Rule a kingdom on a hand-drawn map, all on one page. Click a parcel of land to build on it.',
          'Hire people with Crowns 👑 and give them jobs. Farms feed them, houses give them room.',
          'Craft things for your pack, delve into the mines, go through portals, beat camps and join an alliance.',
          'Your kingdom keeps working while you’re away. Every Glory you earn this season is a division point.',
        ],
      },
      {
        id: 'nations',
        icon: '🗺',
        title: 'Nations',
        href: '/nations',
        steps: ['One live map for everyone. Join a nation.', 'Do your deeds each day: build cities, trade, defend, explore and hold festivals.', 'Zoom the map to see the land around you.'],
      },
    ],
  },
  {
    id: 'modes',
    icon: '🎮',
    title: 'More ways to play',
    blurb: 'Stories, paths and other modes.',
    guides: [
      {
        id: 'royale',
        icon: '🏟️',
        title: 'Crystal Royale',
        href: '/royale',
        steps: [
          'Make a room and give its 5-letter code to your friends, or type in a code to join theirs. Up to 12 players.',
          'Vote for one of six very wide stages (or let the host pick). A tie is settled at random.',
          'Pick a main weapon. Your hero is only for looks: everyone is equally strong.',
          'Everyone has 3 lives. Stay inside the red ring as it closes, and be the last one standing to win.',
          'On a computer: WASD, mouse, Space to jump and Shift to dash. On a phone: thumbs on the stick and the buttons.',
        ],
      },
      {
        id: 'academy',
        icon: '⛩',
        title: 'Daisanshinkan Academy',
        href: '/academy',
        steps: [
          'Enrol in one of three houses: 紅竜 Kōryū, 青嵐 Seiran or 白虎 Byakko. Your house is for life.',
          'Take today’s three classes (Reflexes, Memory, Aim, Timing or Lore). Each gives a grade from S to D, and your best grade today counts.',
          'Grades give credits (S is 5, D is 1), and every credit pays 2 Emerald Shards. Climb from 1st year to 3rd year, then graduate at 180 credits for a 300-shard gift.',
          'Your credits also count for your house in the weekly House Cup.',
        ],
      },
      { id: 'story', icon: '📖', title: 'Story mode', href: '/story', steps: ['Follow Archivist Oren through eleven chapters to rebuild the crystal.', 'Switch between the original and human look whenever you like.'] },
      { id: 'paths', icon: '🗺️', title: 'Paths', href: '/paths', steps: ['Six stories, each its own path: Normal, Nature, Shadow, Sea, Politics and Fire.', 'Pick one and play its levels in order.'] },
      { id: '3d', icon: '🧊', title: '3D maps', href: '/3d', steps: ['Play levels in 3D. They have their own rank.'] },
      { id: 'craze', icon: '👾', title: 'Multienemy Craze', href: '/craze', steps: ['Beat as many enemies as you can before the timer runs out.'] },
    ],
  },
  {
    id: 'heroes',
    icon: '🃏',
    title: 'Heroes & money',
    blurb: 'Get heroes, make them stronger, trade.',
    guides: [
      {
        id: 'money',
        icon: '💱',
        title: 'The money',
        href: '/exchange',
        steps: [
          '💎 Emerald Shards come from levels and the Rift. Spend them to summon heroes.',
          '⬡ Aizodon comes from levels when you’re signed in. Spend it to level up heroes.',
          'Maromono comes from the Cup of Unity. Swap between all three at the Currency Exchange (it costs a little each way).',
        ],
      },
      { id: 'gacha', icon: '🃏', title: 'Card gacha', href: '/gacha', steps: ['Spend Emerald Shards to summon new heroes, or buy the one you want in the shop.'] },
      { id: 'levelup', icon: '⬆️', title: 'Level up', href: '/level-up', steps: ['Spend Aizodon to make your heroes stronger. Each level costs more than the last.'] },
      { id: 'trade', icon: '🤝', title: 'Trading', href: '/trade', steps: ['Offer Emerald Shards and hero cards to another player.', 'They accept or decline, and you can cancel while it waits.'] },
    ],
  },
  {
    id: 'community',
    icon: '👥',
    title: 'Community',
    blurb: 'Other players, chat and the admins.',
    guides: [
      { id: 'players', icon: '👥', title: 'Players', href: '/profiles', steps: ['Browse everyone’s profiles: their heroes, records and rank.'] },
      { id: 'chat', icon: '💬', title: 'Chat', href: '/chat', steps: ['Talk with other players. Be kind: admins can delete messages.'] },
      { id: 'feedback', icon: '✉️', title: 'Feedback', href: '/feedback', steps: ['Found a bug or have an idea? Send it to the admins here.'] },
    ],
  },
];
export const GUIDE_BY_GROUP = new Map(GUIDE_GROUPS.map((g) => [g.id, g]));
