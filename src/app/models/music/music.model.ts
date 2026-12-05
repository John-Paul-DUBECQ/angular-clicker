import { UnlockMethod } from '../unlocks/unlock-method';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';

/** Magicien, index 5 de `workersAvailable`. */
export const MUSIC_WORKER_INDEX = 5;
export const MUSIC_LEVEL_REQUIRED = 15;

export const MUSIC_UNLOCK = UnlockMethod.custom(
  (context) => (context.getWorkerLevel(MUSIC_WORKER_INDEX) ?? 0) >= MUSIC_LEVEL_REQUIRED,
  'Magicien niveau 15',
  [{ workerIndex: MUSIC_WORKER_INDEX, level: MUSIC_LEVEL_REQUIRED }]
);

/** Effet actif seulement pendant le combo. Le boost de dégâts est un UnlockUpgrade `while-combo`. */
export interface MusicSongDefinition {
  id: string;
  name: string;
  description: string;
  /** Durée de lecture, en minutes. */
  durationMinutes: number;
  /** Cycles Strudel par minute (`setcpm`). */
  cpm: number;
  /** Nombre de temps affichés. Le combo commence sur le premier. */
  beats: number;
  cooldownSeconds: number;
  /** Bonus publiés tant que le combo tient. */
  unlockUpgrades: UnlockUpgrade[];
  code: string;
}

export const MUSIC_SONGS: MusicSongDefinition[] = [
  {
    id: 'cristal',
    name: 'Cristal lointain',
    description: 'Piano, cloches et basse. Tant que le combo tient, chaque coup est critique.',
    durationMinutes: 3,
    cpm: 88 / 4,
    beats: 4,
    cooldownSeconds: 90,
    unlockUpgrades: [
      UnlockUpgrade.whileCombo('music', 'damage', 1.25),
      UnlockUpgrade.whileCombo('music', 'critical-damage', 1.5),
      UnlockUpgrade.whileCombo('music', 'force-critical', 1),
    ],
    code: `setcpm(88/4)

// Mélodie
$melody: note("<  [69 72 76 79 76 72 74 72]  [67 71 74 79 74 71 72 74]  [65 69 72 77 76 72 69 67]  [64 67 71 76 71 67 69 71]  [69 72 76 81 79 76 72 74]  [67 71 74 79 77 74 71 72]  [65 69 72 76 74 72 69 65]  [64 67 71 76 74 71 67 64] >")
  .sound("piano")
  .gain(0.55)
  .room(0.9)

// Notes cristallines
$bells: note("<  81 ~ 84 83 81 ~ 79 ~  79 ~ 83 81 79 ~ 76 ~  77 ~ 81 79 77 ~ 76 ~  76 ~ 79 77 76 ~ 74 ~  >")
  .sound("triangle")
  .gain(0.13)
  .room(1)

// Basse alternée
$bass: note("<  45 ~ 52 ~ 48 ~ 52 ~  43 ~ 50 ~ 47 ~ 50 ~ 41 ~ 48 ~ 45 ~ 48 ~  40 ~ 47 ~ 43 ~ 47 ~ >")
  .sound("sine")
  .gain(0.25)
`,
  },
  {
    id: 'pulsation',
    name: 'Pulsation',
    description: 'Une basse en quatre temps. Tant que le combo tient, les monstres arrivent sans attendre.',
    durationMinutes: 2,
    cpm: 96 / 4,
    beats: 4,
    cooldownSeconds: 60,
    unlockUpgrades: [
      UnlockUpgrade.whileCombo('music', 'damage', 1.15),
      UnlockUpgrade.whileCombo('music', 'critical-damage', 1.25),
      UnlockUpgrade.whileCombo('music', 'constant-monsters', 1),
    ],
    code: `setcpm(96/4)
note("<c2 eb2 g2 bb2>*4").sound("sine").gain(0.28).room(0.4)
`,
  },
];

export interface MusicBeatView {
  index: number;
  current: boolean;
  hit: boolean;
  color: string;
}

export interface MusicSongView {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  cooldownSeconds: number;
  remainingSeconds: number;
  damageMultiplier: number;
  criticalDamageMultiplier: number;
  secondaryLabel: string;
  canPlay: boolean;
  playing: boolean;
  combo: number;
  passiveActive: boolean;
  beats: MusicBeatView[];
}

export interface MusicView {
  unlocked: boolean;
  unlockLabel: string;
  songs: MusicSongView[];
  /** Morceau en cours : les carrés et le combo vivent sur l'écran de jeu. */
  playing: boolean;
  combo: number;
  beats: MusicBeatView[];
  damageMultiplier: number;
  criticalDamageMultiplier: number;
  passiveActive: boolean;
  audioError: string | null;
}

export interface MusicModifiers {
  damageMultiplier: number;
  criticalDamageMultiplier: number;
  forceCritical: boolean;
  constantMonsters: boolean;
}

export interface MusicSaveData {
  cooldownEndsAt?: Record<string, number>;
}

const BEAT_COLORS = ['#6d5efc', '#3d7eff', '#2ec4d6', '#ff8066', '#c084fc', '#47e88f'];

export function musicUpgradeValue(upgrades: readonly UnlockUpgrade[], type: string, fallback = 0): number {
  return upgrades.find((upgrade) => upgrade.unlockId === 'music' && upgrade.type === type)?.value ?? fallback;
}

export function musicSecondaryLabel(upgrades: readonly UnlockUpgrade[]): string {
  if (musicUpgradeValue(upgrades, 'force-critical') > 0) return 'Combo : tous les coups sont critiques';
  if (musicUpgradeValue(upgrades, 'constant-monsters') > 0) return 'Combo : les monstres apparaissent en continu';
  return '';
}

export function musicBeatColor(beatNumber: number, index: number, current: boolean): string {
  if (!current) return '#2c2c34';
  return BEAT_COLORS[(beatNumber + index) % BEAT_COLORS.length];
}

export const EMPTY_MUSIC_MODIFIERS: MusicModifiers = {
  damageMultiplier: 1,
  criticalDamageMultiplier: 1,
  forceCritical: false,
  constantMonsters: false,
};
