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
    cpm: 135/4,
    beats: 4,
    cooldownSeconds: 90,
    unlockUpgrades: [
      UnlockUpgrade.whileCombo('music', 'damage', 1.25),
      UnlockUpgrade.whileCombo('music', 'critical-damage', 1.5),
      UnlockUpgrade.whileCombo('music', 'force-critical', 1),
    ],
    code: `// Tempo typique K-pop / UK Garage (135 BPM)
setcpm(135/4)

stack(
  // 1. Mélodie principale (synthé brillant)
  note("<[e5 d5 c5 b4] [a4 ~ c5 e5] [d5 c5 b4 a4] [g4 ~ b4 d5]>")
    .s("triangle")
    .lpf(2500)
    .room(0.4)
    .delay(0.25)
    .gain(0.7),

  // 2. Accords (progression pop nostalgique : Fmaj7 - Em7 - Dm7 - G7)
  note("<[f3,a3,c4,e4] [e3,g3,b3,d4] [d3,f3,a3,c4] [g3,b3,d4,f4]>")
    .s("sawtooth")
    .lpf(1200)
    .attack(0.05)
    .release(0.4)
    .gain(0.45),

  // 3. Ligne de basse groovy
  note("<f2 [f2 f3] e2 [e2 e3] d2 [d2 d3] g2 [g2 b2]>")
    .s("square")
    .lpf(600)
    .gain(0.8),

  // 4. Rythmique K-pop / Breakbeat léger
  s("bd*2 [~ cp] bd [cp ~], hh*8")
    .bank("RolandTR909")
    .gain(0.9)
)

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
