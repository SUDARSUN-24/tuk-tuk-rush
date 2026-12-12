/**
 * Every tuning number for Tuk-Tuk Rush lives here.
 * Making the game "feel better" should mostly mean editing this file, not hunting through logic.
 * Units: metres, seconds, metres/second. Forward is -z; the tuk-tuk sits at z = 0.
 */
export const CONFIG = {
  lanes: { count: 3, width: 2.6 },

  road: {
    segmentLength: 20,
    segmentCount: 9, // 9 x 20 m = 180 m of road, recycled forever
    sidewalkWidth: 2.4,
    recycleZ: 24, // a segment whose near edge passes this z (behind the camera) jumps to the front
    crossingChance: 0.18, // share of segments with a zebra crossing
    lodZ: -80, // segments further than this use the low-detail buildings (details are a few pixels there)
  },

  world: {
    skyColor: '#a6dcf5', // only the page background before the first frame; the sky is in dayCycle
    fogNear: 60,
    fogFar: 150,
    groundColor: '#d8c49a',
  },

  /**
   * A run drives from late afternoon through sunset into night.
   * t = 0 afternoon, 0.35 golden hour, 0.55 sunset, 0.75 blue hour, 1 night.
   */
  dayCycle: {
    attract: 0.42, // the start screen sits in golden hour
    start: 0.2, // where each run begins...
    seconds: 110, // ...and how long until full night
  },

  speed: {
    attract: 7, // start-screen cruising speed
    start: 15, // ~54 km/h
    max: 34, // ~122 km/h
    rampPerSecond: 0.16, // reaches max after ~2 minutes
  },

  /**
   * Districts are the levels. Drive `length` metres to clear one: +time, +coins and the
   * next district, with busier traffic. Inside a district the traffic numbers slide toward
   * the next district's, so the step up is smooth. The last district never ends.
   *   gap: metres between rows of traffic       two: chance a row blocks 2 lanes (never 3)
   *   change: chance a car plans a lane change  moto: chance of a weaving motorbike taxi
   *   bus: chance of a long city bus            van: chance of a van or songthaew
   *   ramp: chance of a car-carrier ramp truck  police: chance of a police car (honk = chase!)
   * `thai` is the district name in Thai script, shown small under the English name.
   */
  districts: [
    {
      name: 'Khao San Road', thai: 'ถนนข้าวสาร', length: 650,
      fact: 'Backpacker street: banana pancakes, neon and music until late.',
      gap: 30, two: 0.18, change: 0, moto: 0, bus: 0, van: 0.2, ramp: 0.03, police: 0, zones: ['market'], zoneRows: 3,
    },
    {
      name: 'Yaowarat', thai: 'เยาวราช', length: 850,
      fact: "Bangkok's Chinatown: gold shops by day, famous street food by night.",
      gap: 26, two: 0.32, change: 0.18, moto: 0.15, bus: 0, van: 0.25, ramp: 0.04, police: 0.03, zones: ['market', 'monsoon', 'songkran'], zoneRows: 4,
    },
    {
      name: 'Sukhumvit', thai: 'สุขุมวิท', length: 1050,
      fact: 'Thanon Sukhumvit runs from Bangkok all the way to the Cambodian border.',
      gap: 23, two: 0.42, change: 0.28, moto: 0.22, bus: 0.08, van: 0.25, ramp: 0.05, police: 0.04, zones: ['roadworks', 'monsoon', 'songkran', 'elephant'], zoneRows: 4,
    },
    {
      name: 'Silom', thai: 'สีลม', length: 1250,
      fact: 'Office towers by day, night markets and rooftop bars by night.',
      gap: 21, two: 0.52, change: 0.36, moto: 0.28, bus: 0.12, van: 0.25, ramp: 0.05, police: 0.05, zones: ['roadworks', 'market', 'songkran', 'elephant'], zoneRows: 5,
    },
    {
      name: 'Ratchada Rush Hour', thai: 'รัชดา', length: Infinity,
      fact: 'Rot tit! ("traffic jam!") Survive Bangkok rush hour as long as you can.',
      gap: 19, two: 0.62, change: 0.45, moto: 0.32, bus: 0.15, van: 0.25, ramp: 0.06, police: 0.06, zones: ['roadworks', 'market', 'monsoon', 'elephant'], zoneRows: 6,
    },
  ],

  districtBonus: { time: 8, coins: 10 }, // for clearing a district

  /**
   * Obstacle zones: every so often traffic thins out and a stretch of street obstacles
   * follows. Obstacles stand still on the road while traffic drives forward, so a zone
   * waits for a gap behind the last car first (an obstacle must never pass "through" a car).
   *   hard obstacles = crash: roadworks, a food cart parked in the lane
   *   soft obstacles = a penalty: a flood puddle slows you, a sleeping soi dog costs time
   *   (honk and every dog nearby wakes up and trots off the road)
   */
  obstacles: {
    firstZoneAt: 300, // metres into a run
    every: [380, 540], // metres between zones (random in this range)
    rowSpacing: 26, // metres between obstacle rows (more at high speed: at least 0.9 s apart)
    twoChance: 0.45, // chance a row has obstacles in 2 lanes (never 3)
    puddle: { time: 2, slow: 0.35 }, // seconds lost, share of speed lost (recovers over ~1.5 s)
    dog: { time: 3, hornCoins: 2, reach: 75 },
  },

  /** What each zone contains (weights). Districts list which zones they use. */
  zones: {
    market: { title: 'Street market spills onto the road!', mix: { cart: 0.6, dog: 0.4 } },
    roadworks: { title: 'Roadworks ahead!', mix: { roadworks: 0.6, puddle: 0.2, ramp: 0.2 } },
    monsoon: { title: 'Monsoon flooding ahead!', mix: { puddle: 0.6, dog: 0.2, roadworks: 0.2 } },
    // Festival: no hard obstacles, drive through water arches while the crowd soaks you.
    songkran: { title: 'Songkran! Happy Thai New Year: water fight!', mix: { arch: 1 }, rows: 7 },
    // One elephant walks slowly across the road. Horns don't impress it.
    elephant: { title: 'Elephant crossing! (horns won\'t help)', mix: { elephant: 1 }, rows: 1 },
  },

  /** Special events. */
  events: {
    songkran: { archCoins: 3, splashChance: 0.6 },
    elephant: { speed: 1.4 }, // metres per second, walking across the road
    loyKrathong: { atNight: 0.85, seconds: 40, lanternEvery: [55, 85], lanternTime: 1, lanternCoins: 2 },
    storm: { after: [450, 1300], seconds: 42, fade: 4, steering: 0.65, lightningEvery: [4, 9] },
  },

  /**
   * Missions: 3 are active at a time; finishing one pays coins at once and the next one
   * from this list takes its place after the run. When the list runs out it starts again
   * from `repeatFrom` with bigger targets and rewards.
   * stat: distance | deliveries | bestCombo | closeCalls | coins | district | honks | dogs | obstacles
   *       | twoWheels | jumps | spins | smashes | escapes | photos | merits
   * run: true = in one run; false = adds up over all runs (not for distance, combo, coins,
   *      district or obstacles, which only make sense in one run).
   * {n} in the text is replaced with the target.
   */
  missions: {
    repeatFrom: 9,
    list: [
      { text: 'Drive {n} m in one run', stat: 'distance', target: 500, run: true, reward: 20 },
      { text: 'Make {n} deliveries in one run', stat: 'deliveries', target: 2, run: true, reward: 25 },
      { text: 'Honk {n} vehicles out of your way', stat: 'honks', target: 3, run: false, reward: 25 },
      { text: 'Pop onto two wheels {n} times', stat: 'twoWheels', target: 3, run: false, reward: 30 },
      { text: 'Get a x{n} close-call combo', stat: 'bestCombo', target: 3, run: true, reward: 30 },
      { text: 'Reach Yaowarat', stat: 'district', target: 1, run: true, reward: 30 },
      { text: 'Smash {n} cars on Krating Daeng', stat: 'smashes', target: 3, run: false, reward: 35 },
      { text: 'Take {n} tourist photos', stat: 'photos', target: 3, run: false, reward: 35 },
      { text: 'Wake {n} sleeping dogs with your horn', stat: 'dogs', target: 3, run: false, reward: 30 },
      { text: 'Pass {n} street obstacles in one run', stat: 'obstacles', target: 10, run: true, reward: 35 },
      { text: 'Make {n} close calls in one run', stat: 'closeCalls', target: 10, run: true, reward: 40 },
      { text: 'Land {n} air spins', stat: 'spins', target: 3, run: false, reward: 40 },
      { text: 'Give monks {n} quiet ride(s) (no horn)', stat: 'merits', target: 1, run: false, reward: 40 },
      { text: 'Deliver {n} passengers', stat: 'deliveries', target: 10, run: false, reward: 50 },
      { text: 'Reach Sukhumvit', stat: 'district', target: 2, run: true, reward: 50 },
      { text: 'Collect {n} coins in one run', stat: 'coins', target: 60, run: true, reward: 50 },
      { text: 'Escape the police {n}x', stat: 'escapes', target: 1, run: false, reward: 60 },
      { text: 'Jump {n} times in one run', stat: 'jumps', target: 3, run: true, reward: 50 },
      { text: 'Drive through {n} Songkran water arches', stat: 'arches', target: 5, run: false, reward: 50 },
      { text: 'Catch {n} Loy Krathong lanterns', stat: 'lanterns', target: 3, run: false, reward: 60 },
      { text: 'Drive {n} m in one run', stat: 'distance', target: 2000, run: true, reward: 60 },
      { text: 'Get a x{n} close-call combo', stat: 'bestCombo', target: 5, run: true, reward: 70 },
      { text: 'Make {n} deliveries in one run', stat: 'deliveries', target: 5, run: true, reward: 70 },
      { text: 'Reach Silom', stat: 'district', target: 3, run: true, reward: 80 },
      { text: 'Honk {n} vehicles out of your way', stat: 'honks', target: 25, run: false, reward: 80 },
      { text: 'Pass {n} street obstacles in one run', stat: 'obstacles', target: 30, run: true, reward: 100 },
      { text: 'Reach Ratchada Rush Hour', stat: 'district', target: 4, run: true, reward: 120 },
      { text: 'Drive {n} m in one run', stat: 'distance', target: 5000, run: true, reward: 150 },
    ],
  },

  player: {
    width: 1.3,
    length: 2.4,
    laneSpring: 19, // higher = snappier lane change (critically damped spring)
    rollPerSpeed: 0.013, // body roll per m/s of sideways speed
    maxRoll: 0.22, // radians (~12 degrees)
    yawPerSpeed: 0.012,
    maxYaw: 0.22,
    twoWheelAngle: 0.42, // radians of tilt up on two wheels
  },

  /**
   * Stunts.
   * Two wheels: two swerves within `window` seconds pop the tuk-tuk onto two wheels.
   *   Swerve the OTHER way to land (bonus); the SAME way again tips it over (crash).
   *   Coins tick up while up; it lands by itself after `maxSeconds`.
   * Jumps: off a ramp truck or a roadworks ramp. Swipe up / W / Up in the air to spin.
   *   Landing on a vehicle is a crash.
   */
  stunts: {
    twoWheel: { window: 0.45, maxSeconds: 3, coinEvery: 0.4, landBonus: 5, minBeforeLand: 0.35, width: 0.85 },
    jump: { speed: 10.7, gravity: 18, spinSeconds: 0.45, spinCoins: 5 }, // ~1.2 s in the air, 3.2 m high
  },

  /** Police: honk at a police car and a chase car follows you. */
  police: {
    seconds: 20, // survive this long to escape
    catchSeconds: 1.5, // lined up right behind you for this long = busted
    escapeCoins: 25,
    bustedTime: 10, // seconds lost
    bustedCoins: 0.25, // share of this run's coins lost
  },

  /** Hitboxes shrink a bit: a crash that "looked like a miss" feels unfair. */
  hitboxScale: 0.86,

  camera: {
    fov: 58,
    portraitFovBoost: 14, // extra vertical FOV on very tall screens
    portraitHeightBoost: 0.5, // raise the camera on tall screens: less sky, more road ahead
    height: 4.2,
    distance: 7.4,
    lookAhead: 12,
    follow: 0.45, // how much the camera follows the tuk-tuk sideways (landscape)
    followPortrait: 0.12, // less in portrait so the outer lanes stay on screen
    sideMargin: 0.7, // metres of road edge kept visible beyond the outer lanes
    maxPullback: 2.4,
    speedFovBoost: 7, // FOV widens with speed: cheap "going fast" feeling
    shakeMax: 0.32,
    shakeDecay: 2.4, // trauma lost per second
  },

  vehicles: {
    car: { width: 1.8, length: 3.9, height: 1.45 },
    van: { width: 1.95, length: 5.2, height: 2.15 }, // also the songthaew (pickup-truck bus)
    bus: { width: 2.3, length: 9.0, height: 3.0 }, // red-and-cream Bangkok city bus
    moto: { width: 0.8, length: 2.0, height: 1.7 }, // motorbike taxi, rider in an orange vest
    ramp: { width: 2.3, length: 7.5, height: 1.9 }, // car-carrier truck with its ramp down: a jump
    police: { width: 1.8, length: 3.9, height: 1.6 },
  },

  traffic: {
    speed: 5, // same-direction traffic; all cars share it so rows never overlap
    spawnZ: -135,
    despawnZ: 14,
    prewarm: 18,
  },

  /**
   * Traffic AI. Each vehicle runs a tiny state machine: cruise -> signal -> shift -> cruise.
   * Fairness rules (traffic.js): the blinker always flashes first, a vehicle only changes lane
   * when it is far enough ahead that you can react, and only when it is alone in its row,
   * so all 3 lanes are never blocked at once.
   */
  laneChange: {
    signal: 0.9, // seconds of blinking before a car moves
    shift: 0.8, // seconds to cross into the next lane
    motoSignal: 0.6,
    motoShift: 0.5,
    busShift: 1.2,
    reaction: 1.0, // extra seconds the player always gets after the move ends
    clearance: 7, // metres of free space needed around the target spot
  },

  /** Coin trails and power-ups floating above the lanes (they move with traffic). */
  pickups: {
    firstTrailAt: 120, // metres into a run
    trailEvery: [110, 190], // metres between coin trails
    trailCoins: [5, 8],
    coinSpacing: 3,
    powerEvery: [320, 480], // metres between power-ups
    powerMix: { boost: 0.3, shield: 0.25, magnet: 0.25, double: 0.2 },
    magnetReach: 30, // metres ahead the magnet pulls coins from
  },

  /** What the power-ups do. Garage upgrades add to the durations. */
  powers: {
    boost: { seconds: 4, speed: 1.5, smashCoins: 3, grace: 1.0 }, // Krating Daeng nitro
    shield: { grace: 1.5 }, // amulet: invulnerable for this long after it saves you
    magnet: { seconds: 8 },
    double: { seconds: 10 },
  },

  /** Brake: swipe down / S / Down arrow. A short slowdown, then back to speed. */
  brake: { seconds: 0.9, strength: 0.4, cooldown: 0.3 },

  horn: {
    cooldown: 1.2, // seconds
    reach: 70, // metres: cars further ahead don't hear it
    signal: 0.15, // a honked car flashes only briefly before pulling over
    shift: 0.45, // ...and then moves over quickly
    minGap: 3, // metres between your nose and its tail when it starts to move
  },

  nearMiss: {
    window: 0.45, // dodge counts if the car would have hit you within this many seconds
    coins: 1,
    shake: 0.35,
    comboWindow: 3.5, // another close call within this many seconds raises the combo
    maxCombo: 5, // coins per close call = coins x combo, up to this
    slowScale: 0.35, // brief slow motion on a close call: time runs at this speed...
    slowSeconds: 0.22, // ...for this many real seconds, then eases back
    fovKick: 6, // degrees of extra field of view, decaying
  },

  effects: {
    speedLinesFrom: 0.35, // speed factor (0 = start speed, 1 = max) where speed lines appear
    exhaustPerSecond: 9,
    maxParticles: 160,
  },

  run: {
    startTime: 40,
    lowTime: 8, // timer turns red below this
  },

  delivery: {
    firstDelay: 2.5, // seconds after start before the first pickup appears
    nextDelay: 3.5, // pause between orders
    dropoffDelay: 1.6, // after pickup, before the first dropoff marker
    retryDelay: 1.2, // missed a dropoff marker: next one appears after this
    orderTime: 16, // countdown to deliver (long enough for a second try after a miss)
    coins: 5,
    coinsPerSecondLeft: 0.5, // faster delivery = more coins
    timeBonus: 8, // seconds added to the run timer
    markerZ: -80, // ~5 s away at start speed; beams ignore fog so they're seen from here
    safety: 0.7, // seconds: no car may reach the player within this of a marker in the same lane
    // Where passengers ask to go: Bangkok landmarks.
    destinations: [
      'Wat Arun', 'Wat Pho', 'the Grand Palace', 'Chatuchak Market', 'Lumpini Park',
      'MBK Center', 'Yaowarat Road', 'Asiatique', 'Siam Square', 'Victory Monument',
      'Khlong Toei Market', 'the Chao Phraya pier', 'Jodd Fairs', 'Pak Khlong Talat',
    ],
  },

  /**
   * Passengers. Each type has a rule for its ride and a fare multiplier (pay).
   *   limit: [min, max] of the hidden haggling limit (0..1 on the price needle)
   *   rule: photo (brake at photo stops) | noHorn (monk) | gentle (no quick double
   *         swerves) | fast (office: x3 only if quick) | wobble (party: the view sways)
   */
  passengers: {
    types: [
      { id: 'local', name: 'Local', weight: 3, pay: 1, limit: [0.5, 0.75], rule: null,
        intro: 'Sawasdee krap! Just get me there.' },
      { id: 'tourist', name: 'Tourist', weight: 2, pay: 2, limit: [0.75, 0.95], rule: 'photo',
        intro: 'Photo stops please! Brake at the camera signs. (x2 fare)' },
      { id: 'monk', name: 'Monk', weight: 1.2, pay: 1, limit: [0.3, 0.5], rule: 'noHorn',
        intro: 'A monk boards: please, no honking. Calm ride = merit.' },
      { id: 'grandma', name: 'Grandma (Yai)', weight: 1.5, pay: 1.5, limit: [0.45, 0.7], rule: 'gentle',
        intro: 'Yai says: drive gently! No quick double swerves.' },
      { id: 'office', name: 'Office worker', weight: 1.5, pay: 3, limit: [0.65, 0.9], rule: 'fast', orderTime: 11,
        intro: "Late for a meeting! Triple fare if you're quick." },
      { id: 'party', name: 'Party backpacker', weight: 1.2, pay: 1.5, limit: [0.55, 0.9], rule: 'wobble',
        intro: 'Party time! Everything is a bit... wobbly. (x1.5 fare)' },
    ],
    photo: { firstAfter: [1.5, 3], every: [3.5, 5.5], window: 1.8, coins: 3 },
    merit: { coins: 8, time: 5 }, // monk ride with no honking
    gentle: { window: 0.6, penalty: 0.25 }, // two swerves closer than this = a scold, -25% fare
    fastShare: 0.4, // office: x3 only with at least this share of the order time left
    landmarks: ['Wat Arun', 'Wat Pho', 'the Grand Palace', 'the Giant Swing', 'Democracy Monument', 'a golden chedi', 'a spirit house', 'the Golden Mount'],
  },

  /**
   * Haggling: when a passenger boards, time slows right down and a needle sweeps across
   * the price bar. Tap to lock it: fare x(min..max) along the bar. Past the passenger's
   * hidden limit they walk away. No tap in time = the normal meter price.
   */
  haggle: { slowScale: 0.12, seconds: 3.2, sweepSeconds: 1.3, min: 0.6, max: 2.2, baht: [60, 320] },

  score: { coinValue: 10 }, // score = metres + coins x 10

  audio: {
    horn: 0.1, // held-horn loop volume
    engine: 0.22, // engine loop volume at full speed (master volume is 0.6, in core/audio.js)
  },

  /**
   * Garage: tuk-tuks bought with coins. A typical run earns ~40-100 coins, so the first
   * unlock comes after a few runs and the last one is a long-term goal.
   * Perks are small on purpose: a new tuk-tuk should feel nicer, not make the game easy.
   *   startTime: extra seconds on the clock    laneSpring: steering snappiness (default 19)
   *   comboWindow: extra seconds to chain      deliveryCoins: extra coins per delivery
   *   coinBonus: share of extra coins on everything (0.2 = +20 %)
   * paint: body, canopy (roof top), trim (side rails + valance), seat, stripes (valance
   *   pair), sign (roof sign), trimGlow (> 0 = neon trim), extras (decorations in player.js)
   */
  tuktuks: [
    {
      id: 'classic', name: 'Bangkok Blue', price: 0, perkText: 'The classic. No perk, all style.', perk: {},
      paint: { body: '#1f6fd1', canopy: '#185cb0', trim: '#ffcf2e', seat: '#9b1d32', stripes: ['#ffcf2e', '#2bb673'], sign: '#ff3d7f' },
    },
    {
      id: 'mango', name: 'Mango Taxi', price: 150, perkText: '+4 s on the clock', perk: { startTime: 4 },
      paint: { body: '#ffc21a', canopy: '#1e9b55', trim: '#1e9b55', seat: '#2a2d33', stripes: ['#1e9b55', '#ffc21a'], sign: '#2bdc6b', extras: ['checker'] },
    },
    {
      id: 'chili', name: 'Chili Racer', price: 350, perkText: 'Snappier steering', perk: { laneSpring: 24 },
      paint: { body: '#d8232a', canopy: '#1d1d22', trim: '#f2f2f2', seat: '#1d1d22', stripes: ['#f2f2f2', '#1d1d22'], sign: '#ff9a1f', extras: ['racing'] },
    },
    {
      id: 'jasmine', name: 'Jasmine', price: 700, perkText: 'Combos last 1 s longer', perk: { comboWindow: 1 },
      paint: { body: '#f6efe4', canopy: '#ff8fb8', trim: '#e0b13a', seat: '#c2185b', stripes: ['#ff8fb8', '#fff6fa'], sign: '#ff4fa3', extras: ['garland'] },
    },
    {
      id: 'neon', name: 'Night Neon', price: 1200, perkText: '+3 coins per delivery', perk: { deliveryCoins: 3 },
      paint: { body: '#2a2a3a', canopy: '#17171f', trim: '#36f1ff', trimGlow: 1.3, seat: '#5b2a86', stripes: ['#ff3df0', '#36f1ff'], sign: '#ff3df0', extras: ['underglow'] },
    },
    {
      id: 'garuda', name: 'Golden Garuda', price: 2000, perkText: '+20% coins from everything', perk: { coinBonus: 0.2 },
      paint: { body: '#e3b23c', canopy: '#b3122e', trim: '#fff0b0', seat: '#b3122e', stripes: ['#b3122e', '#e3b23c'], sign: '#ffd75e', extras: ['garuda'] },
    },
  ],

  /** Garage: Horns tab. Each horn is a held sound in sounds.js (horn-<id>). */
  horns: [
    { id: 'classic', name: 'Two-tone meep', price: 0, text: 'The classic tuk-tuk horn.' },
    { id: 'bell', name: 'Bicycle bell', price: 120, text: 'Ring ring! Very polite.' },
    { id: 'elephant', name: 'Elephant trumpet', price: 300, text: 'A brassy jungle bellow.' },
    { id: 'boat', name: 'River-boat horn', price: 450, text: 'A deep Chao Phraya ferry blast.' },
    { id: 'cucaracha', name: 'La Cucaracha', price: 600, text: 'The famous musical horn (old folk tune).' },
  ],

  /**
   * Garage: Style tab. Works on any tuk-tuk. One underglow and one roof sticker at a time.
   * Lucky 9: nine (kao) sounds like the Thai word for "step forward", so 9 is lucky.
   */
  styles: [
    { id: 'glow-none', group: 'glow', name: 'No underglow', price: 0, text: 'Plain and simple.' },
    { id: 'glow-pink', group: 'glow', name: 'Pink underglow', price: 150, color: '#ff3df0', text: 'Neon strips under the floor.' },
    { id: 'glow-cyan', group: 'glow', name: 'Cyan underglow', price: 150, color: '#36f1ff', text: 'Neon strips under the floor.' },
    { id: 'glow-lime', group: 'glow', name: 'Lime underglow', price: 150, color: '#7dff4a', text: 'Neon strips under the floor.' },
    { id: 'glow-gold', group: 'glow', name: 'Gold underglow', price: 250, color: '#ffd23f', text: 'For true tuk-tuk royalty.' },
    { id: 'sticker-none', group: 'sticker', name: 'No roof sticker', price: 0, text: 'Clean roof.' },
    { id: 'sticker-elephant', group: 'sticker', name: 'Elephant sticker', price: 100, text: 'Thailand\'s national animal on your roof.' },
    { id: 'sticker-lucky9', group: 'sticker', name: 'Lucky 9', price: 100, text: 'Nine (kao) sounds like "step forward".' },
    { id: 'sticker-flowers', group: 'sticker', name: 'Flower power', price: 120, text: 'Frangipani and orchids.' },
    { id: 'sticker-flag', group: 'sticker', name: 'Thai flag stripes', price: 150, text: 'Red, white and blue.' },
  ],

  /** Garage: Upgrades tab. Three levels each; `per` is added per level. */
  upgrades: [
    { id: 'boost', name: 'Longer nitro', text: '+1 s of Krating Daeng per level', prices: [150, 300, 600], per: 1 },
    { id: 'magnet', name: 'Stronger magnet', text: '+2 s of coin magnet per level', prices: [120, 250, 500], per: 2 },
    { id: 'horn', name: 'Louder horn', text: '+15 m horn reach per level', prices: [100, 220, 450], per: 15 },
    { id: 'brakes', name: 'Better brakes', text: '+10% brake power per level', prices: [100, 200, 400], per: 0.1 },
  ],

  /** In-tuk-tuk radio: generated music, no files. */
  radio: {
    stations: [
      { id: 'off', name: 'Radio off' },
      { id: 'lukthung', name: 'Luk Thung FM', tempo: 104 },
      { id: 'tpop', name: 'T-Pop 99', tempo: 120 },
    ],
    volume: 0.55, // relative to sound effects
  },

  /** Coach tips (tutorial): each shows once, the first time it matters. */
  tips: { seconds: 4, slowSeconds: 0, slowScale: 1, gap: 3 }, // no slow-down: tips never interrupt play

  /** Crash cam: slow motion from a low side angle, then the results. */
  crashCam: { slowScale: 0.25, slowSeconds: 1.0, side: 4.4, height: 1.7, back: 2.4, blend: 5 },

  garage: {
    orbitSpeed: 0.35, // radians per second around the tuk-tuk
    orbitHeight: 2.6,
    orbitRadius: 7.4, // grows on narrow screens so the whole tuk-tuk fits
    maxSide: 5.4, // metres sideways at most: the sidewalk ends at ~6.3, then buildings
    lookY: -0.7, // aim below the tuk-tuk so it sits in the top half, above the garage panel
    dayTime: 0.66, // the garage sits at dusk so neon trim and lights glow (see dayCycle)
    blend: 4, // how fast the camera moves between the chase view and the garage view
  },

  /** Swap a primitive for a real model by pointing at a file in /public/models. */
  models: {
    tuktuk: null, // e.g. 'models/tuktuk.glb'
  },
};

export const tuktukById = (id) => CONFIG.tuktuks.find((t) => t.id === id) || CONFIG.tuktuks[0];

export const laneX =(lane) => (lane - (CONFIG.lanes.count - 1) / 2) * CONFIG.lanes.width;
