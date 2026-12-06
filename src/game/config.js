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

  /** 0 -> 1 over this many seconds. Drives traffic density. */
  difficultyRampSeconds: 150,

  player: {
    width: 1.3,
    length: 2.4,
    laneSpring: 19, // higher = snappier lane change (critically damped spring)
    rollPerSpeed: 0.013, // body roll per m/s of sideways speed
    maxRoll: 0.22, // radians (~12 degrees)
    yawPerSpeed: 0.012,
    maxYaw: 0.22,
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
    van: { width: 1.95, length: 5.2, height: 2.15 },
  },

  traffic: {
    speed: 5, // same-direction traffic; all cars share it so rows never overlap
    spawnZ: -135,
    despawnZ: 14,
    rowGapStart: 34, // metres between rows of traffic at difficulty 0
    rowGapEnd: 20, // ... and at difficulty 1
    twoCarChanceStart: 0.12, // chance a row blocks 2 lanes (never 3)
    twoCarChanceEnd: 0.55,
    vanChance: 0.25,
    prewarm: 18,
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
  },

  score: { coinValue: 10 }, // score = metres + coins x 10

  audio: {
    engine: 0.22, // engine loop volume at full speed (master volume is 0.6, in core/audio.js)
  },

  /** Swap a primitive for a real model by pointing at a file in /public/models. */
  models: {
    tuktuk: null, // e.g. 'models/tuktuk.glb'
  },
};

export const laneX = (lane) => (lane - (CONFIG.lanes.count - 1) / 2) * CONFIG.lanes.width;
