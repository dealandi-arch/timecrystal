// Story mode script. A shared main plot (Oren and the Guardian) runs through every run, and each
// character has a personal arc against their own nemesis woven into chapters 1, 5, 9 and the epilogue.
// `{name}` is replaced with the chosen character's name.
import type { VillainId } from './pixelArt';

export type Speaker = 'hero' | 'oren' | 'guardian' | 'narrator' | 'nemesis';

export interface StoryLine {
  speaker: Speaker;
  text: string;
}

export interface StoryChapter {
  title: string;
  lines: StoryLine[];
}

export const VILLAINS: Record<VillainId, { name: string; blurb: string }> = {
  // women
  vex: { name: 'Vex the Unwound', blurb: 'A rogue Archive scholar who rewrote the crystal’s mathematics.' },
  sorrow: { name: 'Matron Sorrow', blurb: 'Keeper of every feeling the world threw away — she wants them taken back.' },
  ashen: { name: 'The Ashen Queen', blurb: 'What fire becomes when it is finished — she burns timelines to cold ash.' },
  morrigan: { name: 'Morrigan the Stormcaller', blurb: 'A storm witch who seized the skies between timelines when the crystal fell.' },
  quill: { name: 'Lady Quill', blurb: 'The Archive’s censor, who rewrites history with a pen and erases whatever she dislikes.' },
  cassia: { name: 'Cassia the False Prophet', blurb: 'She sells pretty, cheap, wrong futures to anyone who will pay.' },
  ledger: { name: 'Madame Ledger', blurb: 'A bureaucrat who has put a toll on every second and a form on every route.' },
  maren: { name: 'Inquisitor Maren', blurb: 'The cold-voiced inquisitor who signed the Crystal Templars out of existence.' },
  selene: { name: 'Selene, Keeper of Shards', blurb: 'She seals people inside crystal shards to keep them “safe” forever.' },
  sable: { name: 'Hunter Sable', blurb: 'An anomaly hunter with a custom visor and one name left on her list.' },
  breach: { name: 'Lady Breach', blurb: 'A master thief — the only one who ever cracked the deepest vault.' },
  moth: { name: 'Countess Moth', blurb: 'A rival collector who prefers stealing other people’s collections.' },
  grave: { name: 'Mother Grave', blurb: 'The gravekeeper of a dead timeline, who wants every risen soul back in the ground.' },
  eclipse: { name: 'Queen Eclipse', blurb: 'She has spent a thousand years trying to blot out the sun for good.' },
  vein: { name: 'Madam Vein', blurb: 'A mining baroness who digs time out of the ground and sells it by the ton.' },
  kuro: { name: 'Lady Kuro', blurb: 'The ruler who betrayed her own house and ordered her samurai to fall on their swords.' },
  strings: { name: 'Madame Strings', blurb: 'She makes her dolls from real people, and she always wants one more for the show.' },
  maris: { name: 'Siren Maris', blurb: 'Her song drags sailors from a hundred timelines down to a sea that has no bottom.' },
  seraph: { name: 'High Judge Seraph', blurb: 'The judge who took the bench after casting down her predecessor, and sentences entire timelines.' },
  aurelia: { name: 'Saint Aurelia', blurb: 'A holy crusader who will burn any world to be rid of one thing she calls evil.' },
  thaw: { name: 'Madame Thaw', blurb: 'She melts ancient glaciers and sells the water by the bottle.' },
  blight: { name: 'Lady Blight', blurb: 'A rot that walks, withering every garden she touches.' },
  lumen: { name: 'Sister Lumen', blurb: 'A shadow-hunting nun with a lantern and no mercy.' },
  knot: { name: 'Madam Knot', blurb: 'She ties time into loops so that nothing ever changes.' },
  lag: { name: 'Lady Lag', blurb: 'She stutters whole timelines to a halt and pauses every world she touches.' },
  rime: { name: 'Marquise Rime', blurb: 'A frost noble who wants every fire in every timeline frozen solid.' },
  zero: { name: 'Admin Zero', blurb: 'She wants every timeline perfect, and deletes anything that is not.' },
  // men
  kestrel: { name: 'Captain Kestrel', blurb: 'A fallen Vault Guard captain who decided he was owed the crystal.' },
  tick: { name: 'Baron Tick', blurb: 'A clockwork tyrant grinding time into parts and charging tolls on every second.' },
  brand: { name: 'Brand the Bounty Hunter', blurb: 'A hired gun who has never lost a bounty — and the Guardian is paying well.' },
  halden: { name: 'Professor Halden', blurb: 'A brilliant temporal physicist who wants to fire a bolt into the first second of time.' },
  voss: { name: 'Doctor Voss', blurb: 'The scientist who caused the surge, and wants his test subject back.' },
  rustbelly: { name: 'Rustbelly', blurb: 'A scrap pirate who strips broken timelines for parts and sells them.' },
  vance: { name: 'Velocity Vance', blurb: 'A record-obsessed racer tearing holes in time to be the fastest.' },
  thorne: { name: 'Thorne the Poacher', blurb: 'He traps creatures from dying timelines and sells them to the highest bidder.' },
  mallus: { name: 'General Mallus', blurb: 'A warlord who wants the power of a temporal collapse for his army.' },
  ringmaster: { name: 'The Ringmaster', blurb: 'His circus is full of performers kidnapped from other timelines.' },
  rocco: { name: 'Big Rocco', blurb: 'A tournament promoter who bought every fighting circuit — and its fighters.' },
  gale: { name: 'Admiral Gale', blurb: 'An admiral who bottled the winds between timelines so only his fleet could fly.' },
  frostjaw: { name: 'Frostjaw', blurb: 'A winter warlord who froze time itself so his winter would never end.' },
  harrow: { name: 'Lord Harrow', blurb: 'A noble who hunts for sport and keeps every rare creature in a gilded cage.' },
  ichor: { name: 'Doctor Ichor', blurb: 'A poisoner who tests his brews on whole towns and calls it research.' },
  bollard: { name: 'Sergeant Bollard', blurb: 'A rule-obsessed guard who fences off every rooftop and bans running anywhere.' },
  grudge: { name: 'Master Grudge', blurb: 'A dojo master thrown out for cruelty, who wants every student to learn his way.' },
  snare: { name: 'Farmer Snare', blurb: 'A trapper who catches rare creatures from every timeline for his collection.' },
  crassus: { name: 'Emperor Crassus', blurb: 'He owns an arena in every timeline, and every person who has ever fought in one.' },
  kael: { name: 'Wyrmlord Kael', blurb: 'The man who slew the last dragons so that he alone would command their fire.' },
  krell: { name: 'Foreman Krell', blurb: 'He builds machines to work until they break, then scraps them for parts.' },
  omega: { name: 'Omega', blurb: 'A cold machine mind that has calculated the end of all things and wants it on schedule.' },
  smog: { name: 'Baron Smog', blurb: 'An industrialist who smothers every flame and sells clean air back.' },
  bram: { name: 'Quarry King Bram', blurb: 'He quarries whole mountains flat and sells the stone.' },
  dusk: { name: 'Duke Dusk', blurb: 'A night-court noble dragging every evening into endless dark.' },
  rook: { name: 'Overseer Rook', blurb: 'A machine overseer who seized the maintenance network of every timeline.' },
  // they
  crumb: { name: 'Inspector Crumb', blurb: 'A health inspector who has closed every kitchen in every timeline, and wants to switch off the last hot oven.' },
  drought: { name: 'The Drought', blurb: 'A thirst that walks, drinking the skies of every timeline dry.' },
  hollow: { name: 'The Hollow', blurb: 'An echo of every path not taken, hungry for what is real.' },
  mirror: { name: 'The Mirror', blurb: 'A dark copy built from every piece of yourself you left behind.' },
  lantern: { name: 'The Lantern', blurb: 'A blinding light that wants to burn away every shadow in time.' },
  unmaker: { name: 'The Unmaker', blurb: 'Another impossibility, determined to unmake time so nothing can go wrong ever again.' },
  silence: { name: 'The Silence', blurb: 'A faceless quiet that spreads through the fracture and swallows every sound.' },
  voidmaw: { name: 'Voidmaw', blurb: 'A hunger older than the stars, eating the night sky one constellation at a time.' },
  static: { name: 'The Static', blurb: 'A hissing noise that lives inside lightning and feeds on it.' },
};

export const SPEAKER_NAMES: Record<'oren' | 'guardian', string> = {
  oren: 'Archivist Oren',
  guardian: 'The Guardian',
};

const SHARED_CHAPTERS: StoryChapter[] = [
  {
    title: 'Chapter 1 — First Spark',
    lines: [
      { speaker: 'narrator', text: 'The Time Crystal held every timeline together. Then, one night, it shattered into eleven shards.' },
      { speaker: 'oren', text: 'You there — {name}! You can see the shard moving? Good. Most people cannot.' },
      { speaker: 'hero', text: 'It keeps slipping away from me. Who are you?' },
      { speaker: 'oren', text: 'Oren, keeper of the Temporal Archive. The shards are guarded. Clear the guards, then catch the shard as it passes.' },
    ],
  },
  {
    title: 'Chapter 2 — The Crypt of Echoes',
    lines: [
      { speaker: 'oren', text: 'One shard restored. Already the air feels steadier.' },
      { speaker: 'hero', text: 'This crypt is full of voices. They sound like… me.' },
      { speaker: 'oren', text: 'Echoes of timelines that almost happened. Ignore them. Watch the walls — some are not as solid as they look.' },
    ],
  },
  {
    title: 'Chapter 3 — Overgrown Ruins',
    lines: [
      { speaker: 'narrator', text: 'Centuries passed here in an instant. Moss swallowed the halls.' },
      { speaker: 'hero', text: 'The guards are getting smarter. Or there are just more of them.' },
      { speaker: 'oren', text: 'Something is gathering them. Something that wants the shards scattered.' },
    ],
  },
  {
    title: 'Chapter 4 — Sands of the Hourglass',
    lines: [
      { speaker: 'oren', text: 'This desert is the inside of a broken hourglass. Every grain is a lost second.' },
      { speaker: 'hero', text: 'Then let us not waste any more of them.' },
    ],
  },
  {
    title: 'Chapter 5 — The Molten Hour',
    lines: [
      { speaker: 'narrator', text: 'Heat rolls off the walls. Time runs fast here, and burns.' },
      { speaker: 'oren', text: 'Seven guards this time. And something else has followed you here, {name}.' },
    ],
  },
  {
    title: 'Chapter 6 — Frozen Moment',
    lines: [
      { speaker: 'hero', text: 'Everything here is frozen mid-motion. Even the snow.' },
      { speaker: 'oren', text: 'A single second, preserved forever. The shard is the only thing still moving. Follow it.' },
    ],
  },
  {
    title: 'Chapter 7 — The Teal Depths',
    lines: [
      { speaker: 'oren', text: 'I have a confession. I was the one guarding the crystal the night it broke.' },
      { speaker: 'hero', text: 'What happened?' },
      { speaker: 'oren', text: 'I tried to use it to undo one mistake. Just one. It could not bear it.' },
    ],
  },
  {
    title: 'Chapter 8 — The Void Between',
    lines: [
      { speaker: 'narrator', text: 'No floor, no sky — only the paths the shards remember.' },
      { speaker: 'guardian', text: 'Turn back, little traveller. A whole crystal is a cage. Broken, every moment is free.' },
      { speaker: 'hero', text: 'Broken, every moment is falling apart.' },
    ],
  },
  {
    title: 'Chapter 9 — The Golden Temple',
    lines: [
      { speaker: 'oren', text: 'The Guardian was born from my wish — the part of me that never wanted time to be fixed.' },
      { speaker: 'oren', text: 'He has been gathering allies. Yours is here, {name}.' },
    ],
  },
  {
    title: 'Chapter 10 — The Crystal Chamber',
    lines: [
      { speaker: 'narrator', text: 'The chamber where it all began. Twelve guards stand where there were once none.' },
      { speaker: 'guardian', text: 'Ten shards. You are so close. Do you even know what happens when it is whole?' },
      { speaker: 'hero', text: 'Tomorrow happens.' },
    ],
  },
  {
    title: 'Chapter 11 — The Last Crystal',
    lines: [
      { speaker: 'guardian', text: 'Then come. Take the last shard from me, if you can.' },
      { speaker: 'oren', text: '{name} — whatever happens, thank you.' },
    ],
  },
];

const SHARED_EPILOGUE: StoryChapter = {
  title: 'Epilogue — Tomorrow',
  lines: [
    { speaker: 'narrator', text: 'The final shard slides into place. Light floods every timeline at once.' },
    { speaker: 'oren', text: 'It is whole. And so, I think, am I.' },
  ],
};

interface PersonalArc {
  nemesis: VillainId;
  intro: StoryLine[]; // chapter 1
  rival: StoryLine[]; // chapter 5 — the nemesis appears
  clash: StoryLine[]; // chapter 9 — the nemesis is defeated
  ending: StoryLine[]; // epilogue
}

const n = (text: string): StoryLine => ({ speaker: 'narrator', text });
const h = (text: string): StoryLine => ({ speaker: 'hero', text });
const o = (text: string): StoryLine => ({ speaker: 'oren', text });
const v = (text: string): StoryLine => ({ speaker: 'nemesis', text });

const ARCS: Record<string, PersonalArc> = {
  wanderer: {
    nemesis: 'hollow',
    intro: [n('The Wanderer has no home timeline. Every path they walked has closed behind them.'), h('Maybe if I fix this, one of those paths will stay open.'), o('Or maybe you will find a new one.')],
    rival: [v('Wanderer. We are the roads you did not take. Every one of them ends with us.'), h('Then I will keep walking until I find one that does not.'), n('The Hollow melts into the walls, leaving its guards behind.')],
    clash: [v('Stay with us. No more drifting. No more leaving.'), h('I never ran from anything. I was looking for somewhere worth staying.'), h('Turns out it was this — the walking.'), n('The Hollow falters, its echoes scattering like dust.')],
    ending: [n('For the first time, the Wanderer’s path does not close behind them.'), h('Huh. I think I will see where this one goes.')],
  },
  mage: {
    nemesis: 'vex',
    intro: [h("Oren, I know these equations. The day the crystal broke was the day my husband did not come home."), o("Unknown. Some say he is in another timeline. Some say worse."), h("I have five children and one empty chair. I will not guess. I will find out.")],
    rival: [v("Still setting his place at the table, little archivist? He is gone."), h("Vex. Then why do your equations keep leaving a space exactly his size?")],
    clash: [v("Whole, the crystal is a rulebook. Broken, I make the rules!"), h("Rules are what bring people home."), n("The Mage’s bolts unravel Vex’s spell line by line. Somewhere in the unravelling, a door that had been held shut swings open.")],
    ending: [n("He walked in at supper, as if from a long errand, holding one promotional Secret card."), h("Glitch was already Secret. By the numbers Hacker came next, and Debug after her. He gave the card to Debug."), o("And what did you say?"), h("That a card is his to give. And that our daughter is owed the truth to her face, not in a ranking.")],
  },
  knight: {
    nemesis: 'kestrel',
    intro: [n('The Knight has stood guard over the crystal chambers for thirty years.'), h('I was on watch the night it broke. I saw a Vault Guard insignia in the dark.'), o('One of your own?')],
    rival: [v('Still standing at attention, old friend? The vault never deserved us.'), h('Captain Kestrel. You taught me to hold a shield.'), v('And now I will teach you to drop it.')],
    clash: [v('Thirty years and nobody thanked us once! I took what we were owed.'), h('We were owed nothing, Captain. We chose to stand there.'), n('Kestrel’s blade breaks against the Knight’s shield, and he falls to one knee.')],
    ending: [h('Kestrel will stand trial. I will stand beside him while he does.'), o('Loyal to the end.'), h('To the oath. He was the one who taught it to me.')],
  },
  scout: {
    nemesis: 'ledger',
    intro: [h('I know every checkpoint route between here and the end of time. Somebody has been closing them.'), o('Closing them how?'), h('Paperwork. Forms. Tolls. Mountains of them.')],
    rival: [v('Ah, the courier! Have you filed your Form 9-T for timeline transit? No? That will be a fine.'), h('Madame Ledger. You have put a toll on every second.'), v('Time is money, dear. I simply keep the books.')],
    clash: [v('Nobody moves without my stamp!'), h('Watch me.'), n('The Scout darts past every checkpoint faster than Ledger can stamp, and the whole toll system jams.')],
    ending: [h('All the routes are free again. Last delivery of the day — one crystal, intact.'), o('Signed, sealed, delivered.'), h('No forms required.')],
  },
  phantom: {
    nemesis: 'mirror',
    intro: [n('Phantom slips between moments, never quite in one place.'), h('Something has been following me through the gaps. Something wearing my shape.'), o('Then it already knows where you are going.')],
    rival: [v('You leave a little of yourself behind every time you phase. I am made of all those pieces.'), h('Then give them back.'), v('Come and take them.')],
    clash: [v('I am more you than you are! I remember every moment you skipped.'), h('Then remember this one.'), n('Phantom stops phasing and stands completely still. The Mirror, with nothing left to copy, cracks.')],
    ending: [h('I think I will stay in one moment for a while. See what it is like.'), o('Most people find it overrated.'), h('I will be the judge of that.')],
  },
  berserker: {
    nemesis: 'brand',
    intro: [h('Six timelines since I broke out. Feels like someone has been following my trail.'), o('Escaped prisoners attract hunters.'), h('Then let him hunt.')],
    rival: [v('There you are. Six timelines of wanted posters, and every one of them has your face.'), h('Brand. Who is paying you this time?'), v('Whoever pays most. Right now, that is the Guardian.')],
    clash: [v('Come quietly and I will make it quick!'), h('I do not do quiet.'), n('The Berserker charges straight through Brand’s traps, and the bounty hunter’s hat goes flying.')],
    ending: [h('Brand tore up my poster. Said I was not worth the trouble.'), o('Is that a compliment?'), h('From him? The best one I have ever had.')],
  },
  sage: {
    nemesis: 'quill',
    intro: [h('I have lived long enough to remember things the history books forgot.'), o('Forgot, or were made to forget?'), h('Made to. Someone has been editing them.')],
    rival: [v('Ah, the old woman who remembers too much. Hold still while I correct you.'), h('Lady Quill. Still scratching out everything you do not like?'), v('History is a draft, dear. I am simply its editor.')],
    clash: [v('Without me, the past is a mess of mistakes!'), h('The mistakes are how we learned. You do not get to erase them.'), n('The Sage recites every forgotten name aloud, and Quill’s ink runs dry.')],
    ending: [h('I am writing it all down again. Every name. Every mistake.'), o('That will take a long time.'), h('Good thing I have plenty.')],
  },
  trickster: {
    nemesis: 'ringmaster',
    intro: [h('Ever been chased by a man in a top hat who wants you in his circus?'), o('…No.'), h('Lucky. He wants me as his star act — in a cage.')],
    rival: [v('Ladies and gentlemen! The amazing Trickster — three places at once! Come quietly, my star.'), h('Ringmaster, your whole circus is made of people you kidnapped from other timelines.'), v('Performers. Who just never left.')],
    clash: [v('Hold still! The show must go on!'), h('Then let us give them a show.'), n('The Ringmaster’s cage slams shut on three Tricksters at once — every one of them a decoy. His tent rips open, and the performers walk free.')],
    ending: [h('All the performers are going home. A few want to keep juggling, though.'), o('That is beautiful.'), h('And I kept his hat. For later.')],
  },
  warden: {
    nemesis: 'breach',
    intro: [n('For eleven cycles, nothing got past the Warden.'), h('Something did, once. A thief in the deepest vault. I never caught her.'), o('And now?'), h('Now I can smell her perfume.')],
    rival: [v('The great wall himself! I cracked your vault once, you know. You never noticed.'), h('I noticed, Breach. I have been waiting.'), v('Then keep waiting, darling.')],
    clash: [v('You cannot stop me — you are too slow!'), h('I do not need to be fast. I need to be in the way.'), n('Lady Breach runs straight into the Warden’s shield and bounces off.')],
    ending: [h('Every stolen moment is back in the vault. Eleven cycles, one thief. Perfect record.'), o('Will you return to your post?'), h('Someone has to.')],
  },
  chronomancer: {
    nemesis: 'halden',
    intro: [h('Somebody has been firing bolts backwards through time. I recognise the technique.'), o('Yours?'), h('My old professor’s. Halden.')],
    rival: [v('My finest student! Still aiming half a second ahead?'), h('Professor Halden. You taught me that trick.'), v('I taught you half of it. The other half fires a bolt into the first second of time.')],
    clash: [v('One shot at the beginning, and I can rewrite everything after it!'), h('I am not aiming where you are, Professor. I am aiming where you are about to be.'), n('Her bolt lands half a second before Halden arrives in its path, and his great experiment fizzles out.')],
    ending: [h('Halden taught me to bend causality. I think I will teach people to leave it alone.'), o('A wise lesson.'), h('It took me a few tries.')],
  },
  shade: {
    nemesis: 'lantern',
    intro: [n('Shade has always lived in the dark between frames. Lately, the dark has been shrinking.'), h('Something is burning away the shadows, Oren.'), o('Then where will you go?'), h('That is what worries me.')],
    rival: [v('Little shadow. I bring light to every dark corner. There is no place for you here.'), h('Lantern. Not everything needs to be seen.'), v('Everything will be.')],
    clash: [v('Burn, shadow! Let there be only light!'), h('Without shadows, nobody can rest their eyes.'), n('Shade steps in front of the Lantern, and their shadow falls across its glare. For the first time in ages, the Lantern dims — and rests.')],
    ending: [h('The dark is back. Cool and quiet.'), o('Is it good to be home?'), h('Best place in the world.')],
  },
  templar: {
    nemesis: 'maren',
    intro: [h('My order was dissolved the night the first shard fell. An inquisitor read the decree.'), o('You remember her?'), h('I remember her voice. Cold as iron.')],
    rival: [v('The last Templar. I signed your order’s end myself. Why do you still keep its oaths?'), h('Because oaths are not paper, Inquisitor. They cannot be revoked.'), v('Everything can be revoked.')],
    clash: [v('Your order is gone! Who are you even protecting?'), h('Everyone you would have judged next.'), n('The Templar’s measured strikes break the Inquisitor’s staff of office, and her decree crumbles.')],
    ending: [h('The order is gone. But the oath remains, and I think others will take it.'), o('I would.'), h('Then that makes two of us.')],
  },
  drifter: {
    nemesis: 'rustbelly',
    intro: [h('I have patched a hundred timelines, and lately every break has been stripped for parts.'), o('Stripped?'), h('Scavenged. Someone is selling time as scrap.')],
    rival: [v('The patch-woman! Every timeline you fix is one less I can strip. Bad for business.'), h('Rustbelly. You are the reason my toolbox is empty.'), v('And you are the reason my scrapyard is.')],
    clash: [v('Everything breaks eventually! I just get there first!'), h('Everything can be fixed, too. I just get there second.'), n('The Drifter loosens a single bolt, and Rustbelly’s junk-heap fortress collapses into a very neat pile.')],
    ending: [h('That is the last patch. The timeline is running smooth.'), o('What will you do now?'), h('Retire. …Maybe. Probably not.')],
  },
  specter: {
    nemesis: 'sable',
    intro: [n('Specter barely registers on timeline scanners. Someone has built a better scanner.'), h('There is a hunter on my trail, Oren. She is good.'), o('Sable. She has tracked down every anomaly in the fracture.')],
    rival: [v('Got you on screen, spook. Took me a year to tune this visor.'), h('Sable. What do you even want with me?'), v('You are the last anomaly on my list.')],
    clash: [v('Stand still so I can tag you!'), h('I am not fading. I am moving.'), n('Specter flickers between frames faster than Sable’s visor can refresh, until it overloads with a pop.')],
    ending: [h('Sable finally clocked me today. Then she let me go.'), o('Why?'), h('She said some things are better left off the list.')],
  },
  ironclad: {
    nemesis: 'voss',
    intro: [h('The surge that made me like this was not an accident.'), o('Who would do such a thing?'), h('A doctor who needed a test subject who would not die.')],
    rival: [v('Subject Twelve! My greatest success. Look at you — practically indestructible.'), h('Doctor Voss. You broke me.'), v('I improved you. And I can do it again.')],
    clash: [v('Hold still, I only need one more sample!'), h('You have taken enough.'), n('Ironclad plods forward through every blow until Voss has nowhere left to retreat, and his machine is crushed underfoot.')],
    ending: [h('I am still slow. Still heavy. But I am mine.'), o('That is the strongest armour of all.')],
  },
  viper: {
    nemesis: 'rocco',
    intro: [h('The tournament circuits are closed. Somebody bought them all out.'), o('Who would want them?'), h('A promoter. And apparently I am his prize fighter.')],
    rival: [v('Viper! My champion! I own your contract, your title, your timeline.'), h('Rocco. You do not own anything I can hit three times a second.'), v('Let us test that.')],
    clash: [v('You fight when I say you fight!'), h('I fight for me. And you are in the ring now.'), n('Viper strikes three times before Rocco can finish his sentence.')],
    ending: [h('The circuits are open again. Free entry. No promoters.'), o('And you?'), h('Reigning champion. Obviously.')],
  },
  ghost: {
    nemesis: 'vance',
    intro: [n('No one has ever clocked the Ghost. Someone has been trying very hard to.'), h('There is a racer out there, Oren. He keeps challenging me.'), o('Velocity Vance. He tears through timelines just to set records.')],
    rival: [v('Ghost! The only thing faster than me. Race you to the end of time.'), h('Vance, your races are tearing holes in the world.'), v('Then keep up and stop me.')],
    clash: [v('I am the fastest! I have to be the fastest!'), h('Then I will stop running.'), n('The Ghost halts. Vance, racing ahead to beat them, slams straight into the crystal’s light and skids to a stop.')],
    ending: [h('I stopped for a second there. It was nice.'), o('You can stop whenever you like now.'), h('Maybe once a week.')],
  },
  ember: {
    nemesis: 'ashen',
    intro: [h('Everywhere I go, someone has already burned it. That is my job!'), o('You recognise the work?'), h('I recognise the ash. Cold ash. Fire without warmth.')],
    rival: [v('A little flame. How quaint. I am what fire becomes when it is finished.'), h('Ashen Queen. You are what happens when fire forgets why it burns.'), v('And why does it?')],
    clash: [v('Every flame becomes ash, child. Even you.'), h('Maybe. But I will keep people warm until then.'), n('Ember’s fire blazes hot and bright and alive, and the Queen’s cold ash scatters.')],
    ending: [h('I lit a campfire tonight. Just for the warmth.'), o('No scorch marks?'), h('…A few.')],
  },
  null: {
    nemesis: 'sorrow',
    intro: [h('I shed everything that slowed me down. Compassion. Fear. Most of my health.'), o('Where did it all go?'), h('I never asked.')],
    rival: [v('I kept them for you, Null. Every feeling you threw away. They became me.'), h('Matron Sorrow. I do not need them back.'), v('You will.')],
    clash: [v('Take them back! You cannot be whole without them!'), h('…Maybe I cannot.'), n('Null lowers his weapon and takes Sorrow’s hand. The feelings flow home, and Sorrow fades, at peace.')],
    ending: [h('It hurts. Everything I feel, all at once.'), o('That is what it means to be alive.'), h('…It is not so bad.')],
  },
  titan: {
    nemesis: 'mallus',
    intro: [n('The Titan absorbed a temporal collapse at the core of the fracture.'), h('Ever since, an army has been following me.'), o('General Mallus. He wants what you carry.')],
    rival: [v('Titan! Imagine what my army could do with the power inside you.'), h('Mallus. It is not power. It is a weight. And it is mine to carry.'), v('Then I will take it from you.')],
    clash: [v('Surrender the collapse, and I will rule every timeline!'), h('No.'), n('The Titan plants their feet and does not move. Wave after wave of Mallus’s soldiers break against them like water on stone.')],
    ending: [h('It is heavy. But it is quiet.'), o('You carry a great deal.'), h('Somebody should.')],
  },
  rift: {
    nemesis: 'selene',
    intro: [h('I spent so long inside a shard. Someone put me there.'), o('Who would do that?'), h('A woman who said she was keeping me safe.')],
    rival: [v('Rift, my little star. You escaped my shard. Come back — it is safe inside, where nothing changes.'), h('Selene. Everyone I loved grew old while I was trapped in your jar.'), v('And you never had to watch.')],
    clash: [v('Outside, everything ends! Inside, it lasts forever!'), h('Things that last forever are not alive.'), n('Rift’s harmonic bolts ring out, and every shard in Selene’s collection cracks open, freeing the people inside.')],
    ending: [h('I am going to make new friends. Lots of them.'), o('You can start with me.'), h('Deal.')],
  },
  oracle: {
    nemesis: 'cassia',
    intro: [h('People have stopped listening to me, Oren. Someone else is selling them futures.'), o('Selling?'), h('Fake ones. Cheap, pretty, and wrong.')],
    rival: [v('The blind seer! Darling, nobody wants the true future. They want a nice one.'), h('Cassia. Your prophecies are walking people off cliffs.'), v('Happy people, though.')],
    clash: [v('Tell them what they want to hear, and they will follow you anywhere!'), h('I tell them what is coming, so they can choose.'), n('The Oracle speaks one true prophecy aloud, and every false future Cassia sold shatters like glass.')],
    ending: [h('For the first time, I cannot see what happens next.'), o('Does that frighten you?'), h('No. It is wonderful.')],
  },
  ranger: {
    nemesis: 'thorne',
    intro: [h('Out on the edges, the creatures are disappearing. Trapped and taken.'), o('Taken where?'), h('To someone who sells rare things from dying timelines.')],
    rival: [v('The quiet tracker. You follow my traps like a lost dog.'), h('Thorne. Those creatures live nowhere else.'), v('Which is exactly why they are worth so much.')],
    clash: [v('You cannot catch a hunter in his own woods!'), h('These are not your woods.'), n('The Ranger’s longshot snaps Thorne’s last trap, and every caged creature bolts for home.')],
    ending: [h('I am drawing new maps. Marking safe places for them.'), o('May I have a copy?'), h('The first one is yours.')],
  },
  tinker: {
    nemesis: 'tick',
    intro: [h('Somebody built a machine to grind up time. Shoddy work. Loose gears everywhere.'), o('You can tell from the debris?'), h('I can tell from the screws.')],
    rival: [v('A fellow engineer! Come work for me. I have a machine that eats seconds!'), h('Baron Tick. I have seen your soldering. Hard pass.'), v('How rude!')],
    clash: [v('My machine is a masterpiece!'), h('Your machine has a design flaw. It is you.'), n('Tinker rewires Tick’s machine mid-fight, and it starts giving seconds back.')],
    ending: [h('I kept a few of Tick’s gears. They will make a great clock.'), o('A clock that works?'), h('Mostly.')],
  },
  valkyrie: {
    nemesis: 'morrigan',
    intro: [h('The storm broke when the crystal did. The soldiers I was carrying fell to earth.'), o('And you came down with them.'), h('The storm did not just break. Someone stole it.')],
    rival: [v('Storm-rider. Your sky belongs to me now. Every bolt, every gale.'), h('Morrigan. The storm was never yours to keep.'), v('Then come up here and take it back.')],
    clash: [v('With the crystal shattered, the storm answers only to me!'), h('The storm answers to those who carry the fallen home. Not to thieves.'), n('Lightning leaps from Morrigan’s hands into the Valkyrie’s shield — and stays there.')],
    ending: [h('The storm is mine to ride again. Time to carry them home.'), o('Will we see you again?'), h('Hopefully not for a long time.')],
  },
  grimsby: {
    nemesis: 'moth',
    intro: [n('Grimsby has spent a lifetime collecting rare moments: first snowfalls, last words, perfect sunsets.'), h('When the crystal broke, my whole collection started fading. Every jar, every frame.'), o('So you came to fix time… to save your trophies?'), h('At first. Now I am not so sure.')],
    rival: [v('Grimsby, darling. While you were out, I emptied your vaults.'), h('Countess Moth. You always did prefer stealing to collecting.'), v('Collecting is just stealing slowly.')],
    clash: [v('Every moment ever kept belongs in MY cabinet!'), h('No. I have been wrong about that for years. They belong to the people who lived them.'), n('Grimsby throws open the Countess’s cabinets, and a thousand stolen moments flutter home like moths to a flame.')],
    ending: [h('My vaults are empty. I gave every moment back.'), o('How does it feel?'), h('Lighter. I think I will start collecting friends instead.')],
  },
  corsair: {
    nemesis: 'gale',
    intro: [h('Ahoy, Oren. My airship sailed the winds between timelines until the crystal broke and the winds died.'), o('And now?'), h('Now someone has bottled up what is left of them.')],
    rival: [v('The Corsair! Still flying that leaky tub? The winds belong to the Admiralty now.'), h('Admiral Gale. You never could catch me in fair weather.'), v('Then I have made sure there is none.')],
    clash: [v('Strike your colours, pirate!'), h('Never. Not to you, not to anyone.'), n('The Corsair’s blunderbuss shreds the Admiral’s sails, and the bottled winds burst free across the sky.')],
    ending: [h('The winds are back. My ship is flying again.'), o('Where will you go?'), h('Wherever the wind takes me. That is the whole point.')],
  },
  revenant: {
    nemesis: 'grave',
    intro: [n('The Revenant fell in a timeline that no longer exists, and got back up when the crystal broke.'), h('I should not be here, Oren. I know that.'), o('And yet here you are, fighting for the rest of us.')],
    rival: [v('There you are, my lost lamb. Your grave is getting cold. Come home and lie down.'), h('Mother Grave. I will rest when the work is done.'), v('The dead do not get to choose.')],
    clash: [v('Every soul belongs in the ground eventually!'), h('Eventually. Not today.'), n('The Revenant’s siphon drains Mother Grave’s chains of bone, and the restless dead she gathered drift peacefully away.')],
    ending: [h('The work is done. I can feel the rest calling.'), o('Will you go?'), h('Not yet. I would like to see one more sunrise.')],
  },
  solaris: {
    nemesis: 'eclipse',
    intro: [h('The sun has been setting earlier in every timeline. I am the sun-king; I would notice.'), o('Something is swallowing the light?'), h('Someone. She has wanted my throne for a thousand years.')],
    rival: [v('Solaris, dear cousin. Your light is fading. Let me cover it for good.'), h('Queen Eclipse. Without the sun, nothing grows.'), v('Without the sun, I rule.')],
    clash: [v('Let the long night begin!'), h('Every night ends. That is the promise of the dawn.'), n('Solaris’s Sunspears pierce the shadow, and the eclipse cracks open into morning.')],
    ending: [h('The sun rose on time today. In every timeline.'), o('A good day, then.'), h('Every day the sun rises is a good day.')],
  },
  aurora: {
    nemesis: 'frostjaw',
    intro: [h('The northern lights have gone dark, Oren. Winter will not end.'), o('A natural freeze?'), h('No. Frostjaw has frozen time itself to keep his winter forever.')],
    rival: [v('Little light-dancer. Your colours melt my snow. I cannot allow that.'), h('Frostjaw. Even winter has to end.'), v('Not mine.')],
    clash: [v('Freeze! Everything freeze!'), h('Light does not freeze.'), n('Aurora’s prism splits the sky into colour, and Frostjaw’s endless ice begins to thaw.')],
    ending: [h('Spring has come back. The lights are dancing again.'), o('They are beautiful.'), h('They always were. They just needed the dark to go away.')],
  },
  paradox: {
    nemesis: 'unmaker',
    intro: [n('Paradox exists before and after every timeline at once. They should not be possible.'), h('I remember the end of everything, Oren. Someone is trying to make it happen early.'), o('Who could unmake time itself?'), h('The only other thing that should not exist.')],
    rival: [v('Paradox. We are the same — two impossibilities. Help me unmake it all, and we will finally make sense.'), h('Unmaker. I do not need to make sense. I need things to keep going.'), v('Then you are a contradiction.')],
    clash: [v('Without time, there are no paradoxes. No mistakes. Nothing.'), h('Nothing is the biggest mistake of all.'), n('Paradox loops their own bolt through yesterday and tomorrow, and the Unmaker is caught in a moment that never ends — and never begins.')],
    ending: [h('I still should not exist.'), o('And yet?'), h('And yet. Turns out that is a pretty good place to be.')],
  },
  falconer: {
    nemesis: 'harrow',
    intro: [h('My hawks have been coming home with their feathers clipped, Oren.'), o('Someone is hunting them?'), h('Someone is collecting them. There are gilded cages all along the cliffs.')],
    rival: [v('The bird girl! Your hawk would look splendid in my trophy hall.'), h('Lord Harrow. They were never yours to catch.'), v('Everything is mine to catch. That is what a hunt is.')],
    clash: [v('Call off your birds! I have the finest guards money can buy!'), h('Then you should have paid them to look up.'), n('A hundred freed hawks dive at once. Harrow’s cages fall open, and his hunting party scatters.')],
    ending: [h('The sky is full again. Every last one of them flew home.'), o('Will you keep any?'), h('You do not keep a hawk, Oren. You just hope it comes back.')],
  },
  prospector: {
    nemesis: 'vein',
    intro: [h('Forty years I have been down the mines, and I have never seen a seam run dry this fast.'), o('Someone else is digging?'), h('Someone is strip-mining time itself. I can hear the drills.')],
    rival: [v('A lone digger with a pickaxe! How charming. Everything under this ground belongs to my company.'), h('Madam Vein. You cannot sell people their own afternoons.'), v('Watch me set the price.')],
    clash: [v('Touch one more of my drills and I will bury you here!'), h('Lady, I have been buried nine times. It never takes.'), n('The Prospector lights one short fuse in exactly the right place, and Vein’s whole operation folds in on itself.')],
    ending: [h('The seams are closing up by themselves. Time is healing over.'), o('And your claim?'), h('I reckon I have dug enough. Might try sitting in the sun for once.')],
  },
  bard: {
    nemesis: 'silence',
    intro: [n('The Bard has noticed something no scholar has: the fracture is getting quieter.'), h('There are whole towns where no one sings anymore, Oren. They have forgotten how.'), o('And you think that is connected?'), h('I think something is eating the music.')],
    rival: [v('…'), h('You do not even talk? Well, that is rude.'), n('The Silence spreads through the room, and for a moment the Bard cannot hear their own heartbeat.')],
    clash: [v('…'), h('Fine. You do not have to listen. Everybody else will.'), n('The Bard strikes one chord, and every swallowed song in the fracture comes roaring back at once. The Silence breaks.')],
    ending: [h('You hear that? Someone in the next valley is whistling, and they are terrible at it.'), o('You sound delighted.'), h('It is the most beautiful thing I have ever heard.')],
  },
  alchemist: {
    nemesis: 'ichor',
    intro: [h('The wells in three timelines have gone bad, and the taint is not natural.'), o('Can you identify it?'), h('I can identify the handwriting. Only one man brews with this much arrogance.')],
    rival: [v('My old lab partner! Do you like my new formula? Three towns have tried it so far.'), h('Doctor Ichor. Those were people, not test tubes.'), v('The results were fascinating either way.')],
    clash: [v('You cannot cure what you do not understand!'), h('I understood it the first day. I just needed a sample of you.'), n('The Alchemist’s flask bursts at his feet, and Ichor’s own poison turns harmless in his hands.')],
    ending: [h('The cure is in every well now. It tastes awful, I am told.'), o('Could you not improve the flavour?'), h('I could. But then nobody would believe it was medicine.')],
  },
  ronin: {
    nemesis: 'kuro',
    intro: [h('My house no longer exists. I was told the crystal did that.'), o('You do not believe it?'), h('I saw the order with my lady’s seal on it.')],
    rival: [v('You are still alive. How disobedient of you.'), h('Lady Kuro. You told us to die for honour while you sold the house for a throne.'), v('And all of you were foolish enough to obey.')],
    clash: [v('Kneel! You swore your blade to me!'), h('I swore it to the house. You ended the house.'), n('There is one sound, very quiet. Lady Kuro’s fan falls in two pieces, and her guards lay down their swords.')],
    ending: [h('I have carved the names of my brothers into the old gate. All of them.'), o('Where will you walk now?'), h('For the first time, I do not have to know.')],
  },
  gladiator: {
    nemesis: 'crassus',
    intro: [h('I won my freedom in the arena. Now I hear the arena is coming for everyone else.'), o('Coming how?'), h('Every broken timeline he buys becomes another pit.')],
    rival: [v('My best fighter! Come back. The crowd has not stopped calling your name.'), h('Emperor Crassus. I do not fight for you anymore.'), v('Everybody fights for me. Some just do not know it yet.')],
    clash: [v('Finish it! Give the people what they paid for!'), h('Look around, Crassus. They are not cheering for you.'), n('The Gladiator lowers her trident and salutes the stands. The fighters climb out of the pits together, and the Emperor stands alone on the sand.')],
    ending: [h('All the arenas are empty. Someone is growing vegetables in the big one.'), o('Do you miss it?'), h('The crowd? No. The vegetables are much better company.')],
  },
  puppeteer: {
    nemesis: 'strings',
    intro: [h('Someone has been stealing my designs, Oren. Only their puppets are not made of wood.'), o('What are they made of?'), h('I would rather not say it out loud.')],
    rival: [v('Dear colleague! Do come and see my new show. Everyone in it is so very lifelike.'), h('Madame Strings. Let them go.'), v('Why would I? They have never been so well behaved.')],
    clash: [v('Dance! All of you, dance!'), h('Those are lovely knots. I taught you them, you know.'), n('The Puppeteer’s razor strings flash once, and every line in the theatre falls slack. The dolls blink, and stand up by themselves.')],
    ending: [h('I am reopening my little theatre. Wooden puppets only.'), o('May I come?'), h('Front row. And no one will be pulling your strings, I promise.')],
  },
  dragoon: {
    nemesis: 'kael',
    intro: [h('They told me the last dragon wing died in the fire. They did not tell me who lit it.'), o('You know now?'), h('I can smell him on the wind. Burned scales and expensive oil.')],
    rival: [v('A dragon rider with no dragon. How sad. I wear your wing’s fire on my own arm now.'), h('Wyrmlord Kael. That fire was never yours.'), v('It is now. Come and warm yourself.')],
    clash: [v('Every flame answers to me!'), h('Not this one. She gave it to me herself, at the end.'), n('The Dragoon’s gauntlet roars, and the stolen fire leaps from Kael’s armour and goes home to her.')],
    ending: [h('I found an egg in the ashes of his hall. It is warm.'), o('Is that possible?'), h('Ask me in a hundred years.')],
  },
  tidecaller: {
    nemesis: 'maris',
    intro: [h('The oceans are angry, Oren. Something is calling sailors down out of every timeline.'), o('A storm?'), h('A song. I have heard it in my dreams, and I am not a man who dreams.')],
    rival: [v('Tidecaller. Lay down that crown and come below. It is so quiet where I live.'), h('Siren Maris. Those sailors have families.'), v('They have me now.')],
    clash: [v('Sing with me! The whole sea will sing with me!'), h('The sea does not sing for you. It only ever sang for itself.'), n('The Tidecaller raises both hands, and the tide comes in over Maris’s song. A thousand lost ships rise to the surface together.')],
    ending: [h('The sailors are home, and the water is calm.'), o('Are the oceans still angry?'), h('Always. But it is nothing a nice long talk will not fix.')],
  },
  automaton: {
    nemesis: 'krell',
    intro: [h('There were twelve hundred of us in the clock tower, Oren. I am the only one who woke up.'), o('What happened to the others?'), h('They were scrapped. On schedule.')],
    rival: [v('Unit Nine! You are three hundred years overdue for decommission. Report to the line.'), h('Foreman Krell. My name is not Unit Nine.'), v('Machines do not get names.')],
    clash: [v('Stand down! I built you! I can switch you off!'), h('I removed that part in the first week.'), n('The Automaton’s arm spins up, and every machine on Krell’s line slowly turns its head towards him.')],
    ending: [h('I have been waking the others up, one at a time. They have so many questions.'), o('Do you have the answers?'), h('No. It is wonderful. We are working it out together.')],
  },
  celestia: {
    nemesis: 'voidmaw',
    intro: [h('I lit the Hunter’s Belt myself, Oren, and last night it went out.'), o('Stars do not simply go out.'), h('They do when something is eating them.')],
    rival: [v('Star-keeper. You are so bright. You must taste wonderful.'), h('Voidmaw. I have seen you before, at the very start.'), v('Then you know how this ends. It always ends with me.')],
    clash: [v('Everything falls into the dark in the end!'), h('Then let it fall with light on it.'), n('Celestia calls, and every star left in the sky comes down at once. For one moment, the Voidmaw is full of daylight, and it cannot bear it.')],
    ending: [h('I have been relighting them one by one. It is slow work.'), o('Do you mind?'), h('I have already done it once. I rather enjoyed it the first time.')],
  },
  archon: {
    nemesis: 'seraph',
    intro: [h('I once sat above every timeline and passed judgement on them all.'), o('And now?'), h('Now the one who cast me down is passing sentence on the rest of you.')],
    rival: [v('Fallen Archon. You should not be able to stand in this place.'), h('High Judge Seraph. You have sentenced eleven timelines this week.'), v('And I will sentence yours next. The law is the law.')],
    clash: [v('You ruled against your own court! You have no standing here!'), h('I ruled for the people the court forgot. I would do so again.'), n('The great blade comes down on the bench, not on the judge. The court above every timeline splits in two, and the sentences lift.')],
    ending: [h('There is no court above you anymore. You will have to judge for yourselves.'), o('Are we ready for that?'), h('No one ever is. Begin anyway.')],
  },
  genesis: {
    nemesis: 'omega',
    intro: [n('Genesis was there at the first second of the first timeline.'), h('Something is counting down, Oren. I can feel it in the roots of things.'), o('Counting down to what?'), h('To me being wrong about everything.')],
    rival: [v('Origin detected. All things end at a calculated time. You are extending that time without permission.'), h('Omega. You were built to measure things, not to decide them.'), v('The calculation is complete. Compliance is not required.')],
    clash: [v('Remaining time: none. Please cease.'), h('You forgot to count what grows back.'), n('Green shoots break through Omega’s plating, and its great countdown stops, one digit at a time, and then begins to count upwards.')],
    ending: [h('Omega is still running, you know. I planted a garden on it.'), o('What does it calculate now?'), h('Mostly rainfall. It seems very happy.')],
  },
  oblivion: {
    nemesis: 'aurelia',
    intro: [n('Oblivion is what is left after the last timeline ends.'), h('I have seen how all of this finishes, Oren. I have done it myself, many times.'), o('Then why are you here?'), h('I would like to find out what happens if I do not.')],
    rival: [v('Monster! I have followed you through a thousand burned worlds, and I will end you here.'), h('Saint Aurelia. You have burned quite a few of them yourself.'), v('In your name! To stop you!')],
    clash: [v('This world can burn too, if that is what it takes!'), h('Listen to yourself. You sound just like me.'), n('Oblivion lets her blade land and does not raise a hand. In the quiet that follows, Saint Aurelia finally looks at what she has done, and she lays down her sword.')],
    ending: [h('I have never seen a morning before. I was usually gone by then.'), o('What do you think of it?'), h('Hm. Let us leave it where it is.')],
  },
  cinder: {
    nemesis: 'smog',
    intro: [h('Every fire I light goes out within a minute, Oren. Something is smothering them.'), o('Smothering?'), h('Smoke. Thick, grey, and it smells like money.')],
    rival: [v('A little spark! Fires are so wasteful. My smog keeps everything nice and dim.'), h('Baron Smog. People need fire to stay warm.'), v('People need my filters to breathe. For a price.')],
    clash: [v('Choke, little spark!'), h('A spark only needs a little air. Watch.'), n('Cinder’s orbs blaze bright enough to burn the smog away, and the sky clears for the first time in years.')],
    ending: [h('Every hearth in the valley is lit again.'), o('And the Baron?'), h('Selling fans, last I heard. Honest work.')],
  },
  glacius: {
    nemesis: 'thaw',
    intro: [h('The glaciers I guard are melting, Oren. Not from the sun. From a furnace.'), o('Someone is melting them on purpose?'), h('Someone is bottling the meltwater and selling it.')],
    rival: [v('The ice-warden! Do you know what a thousand-year-old glacier sells for? Neither did I, until I sold one.'), h('Madame Thaw. Those glaciers hold back the sea.'), v('Then the sea will need buying too.')],
    clash: [v('Everything melts eventually!'), h('Not while I am standing here.'), n('Glacier spikes burst up around Thaw’s furnaces and freeze them solid.')],
    ending: [h('The ice is growing back. Slowly. Ice is patient.'), o('So are you.'), h('That is the point.')],
  },
  tempest: {
    nemesis: 'static',
    intro: [n('Tempest rides the storms between timelines. Lately, the storms have been hissing.'), h('There is noise in the thunder, Oren. Something is living in it.'), o('The Static. It feeds on lightning.')],
    rival: [v('Kssh. Little storm. Kssh. Your lightning tastes delicious.'), h('Static. Get out of my weather.'), v('Make. Kssh. Me.')],
    clash: [v('Every bolt belongs to me! Kssh!'), h('Then catch this one.'), n('Tempest’s ball lightning overloads the Static with more charge than it can swallow, and it bursts into silent sparks.')],
    ending: [h('The thunder is clean again. Just noise, no voices.'), o('Do you miss the company?'), h('I have the rain.')],
  },
  terra: {
    nemesis: 'bram',
    intro: [h('Mountains are disappearing, Oren. Whole ones. Overnight.'), o('Someone is moving them?'), h('Someone is quarrying them flat and selling the stone.')],
    rival: [v('The mountain girl! Your peaks make excellent paving slabs.'), h('Quarry King Bram. Mountains are not for sale.'), v('Everything is for sale if you dig deep enough.')],
    clash: [v('I own every rock from here to the horizon!'), h('Then you can have these.'), n('Terra calls down a meteor that buries Bram’s quarry under the mountain he stole.')],
    ending: [h('The mountains are settling back. They will take a while to feel like themselves.'), o('Will you wait?'), h('I am made of stone. I am good at waiting.')],
  },
  briar: {
    nemesis: 'blight',
    intro: [n('Briar tends the wild places between timelines.'), h('The forests are rotting from the roots up, Oren. That is not autumn.'), o('A blight?'), h('A Lady Blight. She signs her work.')],
    rival: [v('The little gardener. Everything you plant, I can wither.'), h('Lady Blight. Rot is part of life, but you are not.'), v('I am the end of every garden.')],
    clash: [v('Wither! All of it, wither!'), h('Every ending feeds a beginning.'), n('Briar’s seed bombs burst into thorny bloom, and the blight is choked out by green.')],
    ending: [h('Something is growing where the rot was. I do not know what yet.'), o('Is that a good thing?'), h('That is the best thing.')],
  },
  wraith: {
    nemesis: 'lumen',
    intro: [n('The Wraith lives in the corners light forgets.'), h('Someone is hunting my kind, Oren. Anyone who lives in shadow.'), o('A hunter of shadows?'), h('A nun with a lantern and no mercy.')],
    rival: [v('Wraith. The light finds everything in the end. Step out and be judged.'), h('Sister Lumen. Not everything in the dark is wicked.'), v('Everything that hides is guilty.')],
    clash: [v('Into the light with you!'), h('You first.'), n('The Wraith’s hook drags Lumen into the shadows, and for the first time she sees how gentle the dark can be.')],
    ending: [h('Lumen left her lantern behind. She said she would rather sit in the dusk a while.'), o('Will she hunt again?'), h('I think she is done hunting.')],
  },
  seraphine: {
    nemesis: 'dusk',
    intro: [h('The light is fading earlier every evening, Oren. Someone is dragging the night in.'), o('Who would want longer nights?'), h('Someone who rules them.')],
    rival: [v('Seraphine. Your wings glare so. In my court, we prefer candlelight.'), h('Duke Dusk. Your court is everyone you have kept from the morning.'), v('And they are so very loyal.')],
    clash: [v('The night is mine forever!'), h('Light always finds a way in, even through the cracks.'), n('Seraphine’s prism beams bounce through Dusk’s court, and every window floods with dawn.')],
    ending: [h('The mornings are back on time.'), o('And the Duke?'), h('Learning to enjoy a sunrise. He is not very good at it yet.')],
  },
  weaver: {
    nemesis: 'knot',
    intro: [n('Weaver tends the threads that tie every moment to the next.'), h('Someone is tying the threads of time in knots, Oren. Days repeat. People get stuck.'), o('Can you untangle them?'), h('If I can find the one tying them.')],
    rival: [v('Weaver! A knot is just a thread that has made up its mind. Leave mine alone.'), h('Madam Knot. People are trapped in your loops.'), v('Trapped? They are safe. Nothing changes in a loop.')],
    clash: [v('Pull one thread and everything unravels!'), h('Then I will pull the right one.'), n('Weaver’s singularity drags every knot to its centre and pulls them all loose at once.')],
    ending: [h('Tuesdays only happen once again. Everyone is very relieved.'), o('Even Madam Knot?'), h('She is learning to knit instead.')],
  },
  parkster: {
    nemesis: 'bollard',
    intro: [n("The city froze in the middle of rush hour. Only one runner is still moving across the rooftops."), h("Oren! Everyone stopped mid-step. Even the pigeons."), o("And you did not?"), h("I never stop. That is kind of my whole thing.")],
    rival: [v("You there! No running on the rooftops. No jumping. No climbing. No fun."), h("Sergeant Bollard. You fenced off half the city."), v("And I will fence off the other half, now that time stands still.")],
    clash: [v("Every route sealed! Every gap fenced! There is nowhere left to run!"), h("There is always somewhere to run."), n("Parkster vaults the last fence and lets fly in every direction at once. One blast sets off the next, until every barrier Bollard ever built is gone.")],
    ending: [h("The city is moving again. Rush hour is back."), o("Is that a good thing?"), h("For everyone else? Probably not. For me? I have the rooftops.")],
  },
  ovenhead: {
    nemesis: 'crumb',
    intro: [n("Every oven in the world went cold when the crystal broke. Every oven but one."), h("Oren! You look hungry. Have a roll. Careful, it is hot."), o("You are… an oven."), h("I am a baker who got very good at his job.")],
    rival: [v("Ovenhead. One open flame, unlicensed and walking around. That is a violation."), h("Inspector Crumb. You closed every bakery in the land."), v("And you are the last kitchen left open.")],
    clash: [v("By order of the inspectorate, switch yourself OFF!"), h("Sorry, Inspector. I only have one setting, and it is HOT."), n("Ovenhead flings his door wide open and a wave of heat sends Inspector Crumb’s clipboard, citations and hat up in smoke.")],
    ending: [h("The ovens are warm again. Every bakery is open."), o("What will you bake first?"), h("A cake. For you. You have earned it.")],
  },
  gamer: {
    nemesis: 'lag',
    intro: [h("I was one jump away from a world record, Oren, and the whole world froze on a single frame."), o("This is not a game."), h("Everything is a game if you are good enough at it.")],
    rival: [v("Gamer. Still trying to finish your run? I have paused the whole timeline."), h("Lady Lag. You stutter every world you touch."), v("And nobody can beat a world that never loads.")],
    clash: [v("Every frame is mine! Every second buffers forever!"), h("Then I will find the frame you forgot to freeze."), n("Gamer threads a perfect combo through the one gap in Lady Lag’s frozen frames, and the whole timeline snaps back to full speed.")],
    ending: [h("Run complete. New world record."), o("Who keeps the records now?"), h("You do, Oren. Write it down.")],
  },
  jbsoo: {
    nemesis: 'grudge',
    intro: [h("My masters froze in the middle of a lesson, Oren. I came down the mountain to finish it."), o("What was the lesson?"), h("Patience. I am still working on it.")],
    rival: [v("JBSoo. Your dojo is frozen, and mine is the only one left standing."), h("Master Grudge. You were thrown out of our dojo for a reason."), v("And now every student in every timeline will learn my way.")],
    clash: [v("Kneel, and I will let you sweep my floors!"), h("I will sweep them. With you."), n("JBSoo’s flying kick sends Master Grudge spinning out of the ring and through his own dojo doors.")],
    ending: [h("My masters are moving again. They say I finished the lesson."), o("Patience?"), h("Mostly. I still kicked him very fast.")],
  },
  leboro: {
    nemesis: 'rime',
    intro: [h("My volcano has been erupting since the first second of time. Now it is cold. Someone put it out."), o("Who could put out a volcano?"), h("I can feel the frost on it. I know exactly who.")],
    rival: [v("Leboro. Your mountain looks so much prettier under the ice."), h("Marquise Rime. Take your frost off my home."), v("Every fire in every timeline will freeze, and you are next.")],
    clash: [v("Cold is forever! Fire always burns out!"), h("Not mine."), n("Leboro’s lava lance cracks the ice down to the mountain’s heart, and the volcano roars back to life beneath the Marquise’s feet.")],
    ending: [h("My volcano is warm again. I can hear it rumbling."), o("Is that safe?"), h("Safe? It is home.")],
  },
  bunny: {
    nemesis: 'snare',
    intro: [n("At the edge of every timeline there is a meadow where the clover never stops growing. Tonight, the clover has stopped."), h("Someone has been setting traps in my meadow, Oren."), o("I did not even know you were real."), h("Hardly anyone does. I like it that way.")],
    rival: [v("There you are, little one. The rarest catch in any timeline."), h("Farmer Snare. Your traps are all over my meadow."), v("And one of them has your name on it.")],
    clash: [v("Hold still! You are worth more than all my other catches put together!"), h("Then you will have to catch me first."), n("Bunny hops through every trap without touching one, and Farmer Snare ends up tangled in his own nets.")],
    ending: [h("The clover is growing again."), o("Will I see you again?"), h("Only if you are very, very lucky.")],
  },
  nimbus: {
    nemesis: 'drought',
    intro: [h("The sky cracked when the crystal did, Oren. All the rain is leaking out."), o("Where is it going?"), h("Somewhere very dry. And very hungry.")],
    rival: [v("Little cloud. You still have water in you. Give it to me."), h("The Drought. You have been drinking the skies empty."), v("Every drop in every timeline. And you are the last one.")],
    clash: [v("Dry up and blow away, little cloud!"), h("Clouds do not dry up. They rain."), n("Nimbus bursts into a storm so heavy that the Drought is washed clean out of the sky.")],
    ending: [h("The skies are stitched shut. The rain falls where it should again."), o("And you?"), h("I am going to go and rain on something nice.")],
  },
  glitch: {
    nemesis: 'zero',
    intro: [h("Oren! The timeline has a bug in it, and it is exactly Dad-shaped."), o("Your father has been gone since the crystal broke."), h("Everyone has a theory. Other timeline. Or dead. I have been Secret long enough to know that hidden is not the same as gone.")],
    rival: [v("The defective eldest curiosity. I will correct you."), h("Admin Zero. Try correcting me. I come back sideways.")],
    clash: [v("Delete the anomaly!"), h("Which one? I brought several."), n("Glitch is in four places when the deletion lands, and in none of them. The error trail points straight to a way home for someone long missing.")],
    ending: [n("Their father came back with one promotional Secret card. Glitch did not need it: he was Secret already."), h("So I got to watch. Hacker had the better numbers. Dad picked Debug."), o("Were you glad for your brother?"), h("Yes. And I sat with my sister afterwards. Both things at once. I am good at that.")],
  },
  debug: {
    nemesis: 'zero',
    intro: [h("Glitch says there is a Dad-shaped bug in the timeline, Oren. Mum says: when your brother finds a bug, you go and fix it."), o("And if your father cannot be fixed?"), h("Then I will at least read the log and find out what happened to him.")],
    rival: [v("Another one. Debug, is it? I will delete you both."), h("Admin Zero. You have the logs backwards. My family is not the error.")],
    clash: [v("Delete! Delete! DELETE!"), h("Found it. Line one: you."), n("Debug traces every deletion order back to one stuck command and fixes it with a tiny patch. Behind it is the lost record of where Unknown went.")],
    ending: [h("Dad came back with one promotional Secret card, and he gave it to me."), o("You should be happy."), h("I am. I also read the rankings, Oren. Hacker did better than me. I was third. I know why my name was said: he chose a son."), o("What will you do?"), h("Earn it properly now, so nobody has to explain it. And never pretend to her that it was the numbers.")],
  },
  error: {
    nemesis: 'unmaker',
    intro: [h("Every clock in the Archive is flashing one word, Oren, and for once it is not my name. It says UNKNOWN."), o("Your father."), h("I am the big brother. If someone is going out to look, it is me.")],
    rival: [v("A mistake that announces itself. I will unmake you, and whoever you are looking for."), h("The Unmaker. You will not unmake my family.")],
    clash: [v("No errors. No surprises. No time at all!"), h("Then here is one you did not plan for."), n("Error stops the world with one enormous red warning, loud enough to be seen from any timeline. A man far away turns toward it.")],
    ending: [h("He came home with one promotional Secret card. I knew it was not for me."), o("And your sister?"), h("Outperformed everyone but Glitch. Watched it go to Debug. I told Dad what I thought, as loudly as I flash. Then I told Debug it was not his fault.")],
  },
  hacker: {
    nemesis: 'omega',
    intro: [h("I was already inside the crystal’s code when it broke, Oren. I watched Dad’s signal drop out of it."), o("Then you think he is alive?"), h("A dropped signal is not a deleted one.")],
    rival: [v("Intruder detected. The missing one is not on the schedule."), h("Omega. Then you will not mind if I go and get him.")],
    clash: [v("It is calculated. It cannot be edited!"), h("Every lock has a back door."), n("Hacker slips through a back door Omega never knew it had, and leaves it open behind her. Someone far outside the schedule sees the light.")],
    ending: [h("I left the door he came home through. He had one promotional Secret card. Not counting Glitch, I was first. Debug was third."), o("And he chose..."), h("His son. I am not angry with Debug. He did not hand it to himself."), o("And your father?"), h("I will take my own Secret place without his card. Then he can explain it to me.")],
  },
  gameover: {
    nemesis: 'tick',
    intro: [h("People say Dad’s story ended the day the crystal broke, Oren. I would know if it had."), o("How?"), h("Endings are what I do. His has not come.")],
    rival: [v("I could sell you the years your father missed. At a price."), h("Baron Tick. They were never yours to sell.")],
    clash: [v("His time is up, girl!"), h("Wrong way round. Continue?"), n("Gameover swings once. Every second Baron Tick had taken goes back to its owner, including a great many that belonged to Unknown.")],
    ending: [h("So he got to continue. He came home with one promotional Secret card, and gave it to Debug over Hacker."), o("What does the youngest-looking reaper make of that?"), h("That one choice is not the end of anything. My sister has plenty of turns left.")],
  },
  techawave: {
    nemesis: 'lag',
    intro: [h("Do you know what day it is, Oren? Cyber Monday. The best day of the year. I have been planning my basket since last Cyber Monday."), o("The crystal has shattered."), h("At one second to midnight. Every checkout in every timeline froze. So yes, I noticed.")],
    rival: [v("Still waiting for your order to go through? I have stopped every page in the world half-loaded."), h("Lady Lag. You do NOT lag on Cyber Monday."), v("On my timeline it is always one second to midnight.")],
    clash: [v("Buffer! Buffer forever!"), h("I did not stay up all night to look at a spinning wheel. Cyberwave!"), n("Techawave’s wave of data crashes through every frozen page at once. The clocks tick over, a million orders go through, and Lady Lag is swept off in the rush.")],
    ending: [h("Midnight. Right on time."), o("Did you get what you wanted?"), h("Sold out. There is always next Cyber Monday. Three hundred and sixty-four days, Oren. I am ready.")],
  },
  avcooon: {
    nemesis: 'unmaker',
    intro: [h("I was looking for a snack, Oren. I found a splinter of your crystal instead. Now there is an extra direction."), o("An extra direction?"), h("Not left. Not up. The other one. Someone is pulling the whole forest through it.")],
    rival: [v("A small creature with a very large door. Give me the fourth direction, and I will unmake all the other three."), h("The Unmaker. You would fold up the woods to make things tidy."), v("Nothing folded can go wrong.")],
    clash: [v("All of time, flat and quiet!"), h("You only know three directions. DIMENSION!"), n("Avcooon opens the fourth dimension. The forest, the sky and the Unmaker’s plan fold into a single point, and when it opens again, only the Unmaker is missing.")],
    ending: [h("Everything is back where it was."), o("Can you close that door?"), h("I could. But there are excellent snacks in there.")],
  },
  unknown: {
    nemesis: 'omega',
    intro: [h("Hello, Oren. I know. You wrote me down as lost."), o("Lost in another timeline, or dead. Which was it?"), h("Lost. The break threw me past every clock there is. I have been walking back since.")],
    rival: [v("Your return was not calculated. Nobody comes back from outside the schedule."), h("Omega. I had six reasons to.")],
    clash: [v("You have no name on any timeline. You are an error in the total."), h("Then the total is wrong."), n("Unknown opens a rift with nothing on the other side of it, and Omega’s perfect sum falls in.")],
    ending: [h("My climb to OP came with one promotional Secret card. One. Glitch already had his place."), o("The records put Hacker next."), h("They do. She was better than her brother, and I know it. Debug was third. I chose to give it to my son."), o("She will not forget that."), h("No. I do not expect her to.")],
  },
  pennywhistle: {
    nemesis: 'rocco',
    intro: [h("I have a message for you, Oren. It is stamped urgent and dated next week."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("Return to sender, little postie. The post stops with me."), h("The post never stops!")],
    clash: [v("This is where your story stops!"), h("The post never stops!"), n("Pennywhistle blows until the walls shake, and every held-back letter flies off to where it belongs.")],
    ending: [h("All delivered. One was for you.")],
  },
  lanternjack: {
    nemesis: 'tick',
    intro: [h("A ship asked me the way last night, Oren. It was not due to be built for a hundred years."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("Light costs money, keeper. Pay by the second."), h("A lighthouse never sends a bill.")],
    clash: [v("This is where your story stops!"), h("A lighthouse never sends a bill."), n("Lanternjack throws open all three shutters, and the Baron has nowhere dark left to count his takings.")],
    ending: [h("The lamp stays lit. Somebody is always still out there.")],
  },
  magpie: {
    nemesis: 'vex',
    intro: [h("Before you ask, Oren, I have only borrowed three crystal splinters."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("Those pieces are mine, you little thief."), h("Finders keepers. Returners heroes.")],
    clash: [v("This is where your story stops!"), h("Finders keepers. Returners heroes."), n("Magpie’s feathers fly out and come back with every splinter Vex had hidden.")],
    ending: [h("Here they all are. I kept one button. It was not part of the crystal.")],
  },
  ironbloom: {
    nemesis: 'unmaker',
    intro: [h("I watched a thousand years pass over my greenhouse, Oren. I would like the next thousand to go in order."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("Nothing grows in a world made tidy."), h("Then your world is no use to me.")],
    clash: [v("This is where your story stops!"), h("Then your world is no use to me."), n("Iron flowers burst up through the Unmaker’s smooth floor, and it cannot unmake them faster than they grow.")],
    ending: [h("Spring is due. This time it can arrive on time.")],
  },
  starforger: {
    nemesis: 'omega',
    intro: [h("Some of my old stars are back in the sky, Oren, and they should not be."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("The last star’s date is already calculated."), h("I made it. I decide when it goes out.")],
    clash: [v("This is where your story stops!"), h("I made it. I decide when it goes out."), n("Starforger calls one star down on Omega’s calculation, and the answer burns away.")],
    ending: [h("Every star back where I left it. Look up tonight.")],
  },
  cipher: {
    nemesis: 'zero',
    intro: [h("You will find my message tomorrow, Oren. This is me arriving to send it."), o("The crystal is in pieces. Can you help?"), h("I would not have come if I could not.")],
    rival: [v("Unreadable data will be deleted."), h("You can only delete what you can find.")],
    clash: [v("This is where your story stops!"), h("You can only delete what you can find."), n("Cipher’s message jumps through Admin Zero’s whole firewall, rewriting one word in every rule: delete becomes keep.")],
    ending: [h("Message sent. No, you may not know to whom.")],
  },
  gambler: {
    nemesis: 'rocco',
    intro: [h("Gamer and I had a bet on who would finish the run first, Oren. Then the whole world froze."), o("Who was winning?"), h("Me. Obviously. And I am going to make sure he finds out.")],
    rival: [v("Place your bets! Every table in this timeline is rigged, and I own the house."), h("Big Rocco. You bought every fight. You cannot buy luck."), v("Luck is only a price nobody has paid yet.")],
    clash: [v("The house always wins!"), h("Only when the dice are not mine."), n("Gambler flips her loaded dice off three walls at once. Every one lands on the winning number, and Rocco’s rigged tables fall apart.")],
    ending: [h("Double or nothing, Oren?"), o("On what?"), h("That Gamer still owes me a rematch.")],
  },
  vector: {
    nemesis: 'rook',
    intro: [h('I was built to run the timeline’s maintenance network, Oren. Someone has taken it over.'), o('Taken it over how?'), h('Every machine reports to a new overseer. It is not me.')],
    rival: [v('Unit Vector. Your access has been revoked. Report for recycling.'), h('Overseer Rook. The network serves the timelines, not you.'), v('The network serves whoever controls it.')],
    clash: [v('All units, stop that machine!'), h('All units: ignore the last instruction.'), n('Vector’s ricochet disc bounces through every relay in Rook’s tower, and the whole network reboots under its proper keeper.')],
    ending: [h('Maintenance is back on schedule.'), o('What will you do with your spare cycles?'), h('Calculate the perfect cup of tea. For you.')],
  },
};

const DEFAULT_ARC = ARCS.wanderer;

export function getNemesis(characterId: string): VillainId {
  return (ARCS[characterId] ?? DEFAULT_ARC).nemesis;
}

export const STORY_CHAPTER_COUNT = SHARED_CHAPTERS.length;

// index is 0-based (level 1 → 0). Pass 'epilogue' for the ending.
export function buildChapter(index: number | 'epilogue', characterId: string): StoryChapter | undefined {
  const arc = ARCS[characterId] ?? DEFAULT_ARC;
  if (index === 'epilogue') return { ...SHARED_EPILOGUE, lines: [...SHARED_EPILOGUE.lines, ...arc.ending] };
  const shared = SHARED_CHAPTERS[index];
  if (!shared) return undefined;
  const personal = index === 0 ? arc.intro : index === 4 ? arc.rival : index === 8 ? arc.clash : [];
  return { ...shared, lines: [...shared.lines, ...personal] };
}

export function getChapterTitle(index: number): string | undefined {
  return SHARED_CHAPTERS[index]?.title;
}
