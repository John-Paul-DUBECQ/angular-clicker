import { UnlockMethod } from '../unlocks/unlock-method';
import { MONSTER_WORKER_INDEX } from '../unlocks/monster-unlock';
import {
  PlannedCombat,
  PlannedCombatTrapEncounter,
  PlannedCombatDamageMode,
  PlannedCombatEnemy,
  PlannedCombatReward,
} from './planned-combat.model';
import { MonsterBiomeId } from './monster-biome.model';

const HEALTH_BAR_IDS = ['click', 'afk', 'pet'] as const;

function enemy(
  id: string,
  name: string,
  healthBars: Partial<PlannedCombatEnemy['healthBars']>,
  imageUrl: string
): PlannedCombatEnemy {
  const bars = {
    click: healthBars.click ?? 0,
    afk: healthBars.afk ?? 0,
    pet: healthBars.pet ?? 0,
  };
  const maxHp = bars.click + bars.afk + bars.pet;
  if (
    !HEALTH_BAR_IDS.every((key) => Number.isFinite(bars[key]) && bars[key] >= 0)
    || maxHp <= 0
  ) {
    throw new Error(`Barres de vie invalides pour l'ennemi ${id}.`);
  }
  return {
    id,
    name,
    imageUrl,
    maxHp,
    healthBars: bars,
  };
}

function inferDamageMode(enemies: PlannedCombatEnemy[]): PlannedCombatDamageMode {
  const modes = enemies.map((entry) => {
    const positive = HEALTH_BAR_IDS.filter((key) => entry.healthBars[key] > 0);
    return positive.length === 1 ? positive[0] : 'any';
  });
  const first = modes[0] ?? 'any';
  return modes.every((mode) => mode === first) ? first : 'any';
}

function createCombat(
  id: string,
  biome: MonsterBiomeId,
  level: number,
  name: string,
  description: string,
  enemies: PlannedCombatEnemy[],
  timeLimitSeconds: number,
  cooldownSeconds: number,
  firstReward: PlannedCombatReward,
  repeatReward: PlannedCombatReward,
  options: {
    previousCombatId?: string;
    damageMode?: PlannedCombatDamageMode;
    trapEncounter?: PlannedCombatTrapEncounter;
  } = {}
): PlannedCombat {
  const damageMode = options.damageMode ?? inferDamageMode(enemies);
  if (
    damageMode !== 'any'
    && enemies.some((entry) => entry.healthBars[damageMode] <= 0)
  ) {
    throw new Error(`L'aventure ${id} doit avoir des PV ${damageMode} pour ses ennemis.`);
  }
  return {
    id,
    biome,
    level,
    name,
    description,
    enemies,
    timeLimitSeconds,
    cooldownSeconds,
    unlockMethod: options.previousCombatId
      ? UnlockMethod.plannedCombatCompleted(options.previousCombatId)
      : UnlockMethod.workerLevel(MONSTER_WORKER_INDEX, 1),
    damageMode,
    firstReward,
    repeatReward,
    trapEncounter: options.trapEncounter,
  };
}

export const listPlannedCombat: PlannedCombat[] = [
  createCombat(
    'planned-mosh-hunt', 'forest', 1, 'Chasse au Mosh',
    'Un affrontement préparé contre un Mosh particulièrement coriace.',
    [enemy('mosh', 'Mosh', { click: 6e14, afk: 6e14 }, 'assets/img/shadocks/mosh.png')],
    60, 60,
    { clicks: 500, essence: 5, resources: [{ resourceId: 'mosh-tooth', amount: 3 }] },
    { clicks: 150, essence: 1 }
  ),
  createCombat(
    'planned-super-mosh', 'forest', 2, 'Le retour du Super-Mosh',
    'Le combat suivant attend la victoire précédente.',
    [enemy('super-mosh', 'Super-Mosh', { click: 9e14, afk: 9e14 }, 'assets/img/shadocks/mosh.png')],
    90, 2 * 60,
    { clicks: 2500, essence: 20, resources: [{ resourceId: 'super-mosh-core', amount: 1 }] },
    { clicks: 700, essence: 4 },
    { previousCombatId: 'planned-mosh-hunt' }
  ),
  createCombat(
    'planned-forest-03', 'forest', 3, 'Le sac des clairières',
    'Sac Poubelle Sama bloque le sentier avec l’aide d’un Mosh.',
    [
      enemy('sac-poubelle-sama', 'Sac Poubelle Sama', { click: 1e15, afk: 1e15 }, 'assets/img/shadocks/sac-poubelle-sama.png'),
      enemy('mosh', 'Mosh', { click: 2e14, afk: 2e14 }, 'assets/img/shadocks/mosh.png'),
    ],
    90, 3 * 60,
    { clicks: 5000, essence: 35, resources: [{ resourceId: 'detritus', amount: 2 }] },
    { clicks: 1000, essence: 5 },
    { previousCombatId: 'planned-super-mosh' }
  ),
  createCombat(
    'planned-forest-04', 'forest', 4, 'Les mains de Gribouy',
    'Deux Gribouy défendent le passage au milieu des arbres.',
    [
      enemy('gribouy', 'Gribouy', { click: 4.25e14, afk: 4.25e14 }, 'assets/img/shadocks/gribouyi.png'),
      enemy('gribouy-scout', 'Éclaireur Gribouy', { click: 3.25e14, afk: 3.25e14 }, 'assets/img/shadocks/gribouyi.png'),
    ],
    90, 4 * 60,
    { clicks: 7500, essence: 45, resources: [{ resourceId: 'gribouy-ink', amount: 2 }] },
    { clicks: 1500, essence: 7 },
    { previousCombatId: 'planned-forest-03' }
  ),
  createCombat(
    'planned-forest-05', 'forest', 5, 'Le retour du Mosh',
    'Un Mosh et un Super-Mosh ont pris possession du vieux campement.',
    [
      enemy('mosh', 'Mosh', { click: 4.75e14, afk: 4.75e14 }, 'assets/img/shadocks/mosh.png'),
      enemy('super-mosh', 'Super-Mosh', { click: 3.75e14, afk: 3.75e14 }, 'assets/img/shadocks/mosh.png'),
    ],
    95, 5 * 60,
    { clicks: 10000, essence: 60, resources: [{ resourceId: 'mosh-tooth', amount: 5 }] },
    { clicks: 2000, essence: 10 },
    {
      previousCombatId: 'planned-forest-04',
      trapEncounter: {
        unlockWins: 10,
        trapCost: 1,
        rewards: [{ resourceId: 'mosh-paw', amount: 1 }],
      },
    }
  ),
  createCombat(
    'planned-forest-06', 'forest', 6, 'La décharge sauvage',
    'Sac Poubelle Sama s’est renforcé avec tout ce qu’il a trouvé.',
    [enemy('sac-poubelle-sama', 'Sac Poubelle Sama', { click: 1.2e15, afk: 1.2e15 }, 'assets/img/shadocks/sac-poubelle-sama.png')],
    100, 6 * 60,
    { clicks: 15000, essence: 80, resources: [{ resourceId: 'detritus', amount: 4 }] },
    { clicks: 3000, essence: 14 },
    { previousCombatId: 'planned-forest-05' }
  ),
  createCombat(
    'planned-forest-07', 'forest', 7, 'L’encre du sous-bois',
    'Gribouy et son complice sont de retour, plus robustes que jamais.',
    [
      enemy('gribouy', 'Gribouy', { click: 2.65e15, afk: 2.65e15 }, 'assets/img/shadocks/gribouyi.png'),
      enemy('gribouy-scout', 'Éclaireur Gribouy', { click: 3e14, afk: 3e14 }, 'assets/img/shadocks/gribouyi.png'),
    ],
    105, 7 * 60,
    { clicks: 20000, essence: 110, resources: [{ resourceId: 'gribouy-ink', amount: 4 }] },
    { clicks: 4000, essence: 18 },
    { previousCombatId: 'planned-forest-06' }
  ),
  createCombat(
    'planned-forest-08', 'forest', 8, 'Le Super-Mosh rôdeur',
    'Le Super-Mosh a quitté son territoire avec un garde du corps.',
    [
      enemy('super-mosh', 'Super-Mosh', { click: 4.5e15, afk: 4.5e15 }, 'assets/img/shadocks/mosh.png'),
      enemy('sac-poubelle-sama', 'Sac Poubelle Sama', { click: 4e14, afk: 4e14 }, 'assets/img/shadocks/sac-poubelle-sama.png'),
    ],
    110, 8 * 60,
    { clicks: 26000, essence: 145, resources: [{ resourceId: 'super-mosh-core', amount: 2 }] },
    { clicks: 5200, essence: 23 },
    { previousCombatId: 'planned-forest-07' }
  ),
  createCombat(
    'planned-forest-09', 'forest', 9, 'Le gardien des racines',
    'Trois créatures se dressent entre vous et le cœur de la forêt.',
    [
      enemy('mosh', 'Mosh', { click: 5e15, afk: 5e15 }, 'assets/img/shadocks/mosh.png'),
      enemy('gribouy', 'Gribouy', { click: 1.95e16, afk: 1.95e16 }, 'assets/img/shadocks/gribouyi.png'),
      enemy('sac-poubelle-sama', 'Sac Poubelle Sama', { click: 4e16, afk: 4e16 }, 'assets/img/shadocks/sac-poubelle-sama.png'),
    ],
    115, 9 * 60,
    { clicks: 34000, essence: 190, resources: [{ resourceId: 'detritus', amount: 6 }] },
    { clicks: 6800, essence: 30 },
    { previousCombatId: 'planned-forest-08' }
  ),
  createCombat(
    'planned-forest-10', 'forest', 10, 'Le cœur de la forêt',
    'Vainquez le dernier gardien pour ouvrir la route vers la plage.',
    [enemy('forest-guardian', 'Gardien de la forêt', { click: 8e16, afk: 8e16 }, 'assets/img/shadocks/gribouyi.png')],
    120, 10 * 60,
    { clicks: 45000, essence: 250, resources: [{ resourceId: 'gribouy-ink', amount: 6 }] },
    { clicks: 9000, essence: 40, resources: [{ resourceId: 'bait', amount: 2 }]  },
    {
      previousCombatId: 'planned-forest-09',
      trapEncounter: {
        unlockWins: 3,
        trapCost: 2,
        rewards: [{ resourceId: 'mosh-paw', amount: 1 }],
      },
    }
  ),
  createCombat(
    'planned-beach-01', 'beach', 1, 'Éclaboussure de Calque',
    'Un Calque rapide vous barre l’accès au rivage.',
    [enemy('calque', 'Calque', { click: 1.8e20, afk: 1.8e20 }, 'assets/img/shadocks/aquaticMobs/calque.png')],
    100, 1 * 60,
    { clicks: 60000, essence: 300, resources: [{ resourceId: 'sea-food', amount: 6 }] },
    { clicks: 12000, essence: 50 },
    { previousCombatId: 'planned-forest-10' }
  ),
  createCombat(
    'planned-beach-02', 'beach', 2, 'Le Molusk du récif',
    'Un Molusk et un Calque défendent les rochers de la côte.',
    [
      enemy('molusk', 'Molusk', { click: 2.6e20, afk: 2.6e20 }, 'assets/img/shadocks/aquaticMobs/molusk.png'),
      enemy('calque', 'Calque', { click: 4.35e20, afk: 4.35e20 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
    ],
    105, 2 * 60,
    { clicks: 75000, essence: 375, resources: [{ resourceId: 'shell', amount: 2 }] },
    { clicks: 15000, essence: 60 },
    { previousCombatId: 'planned-beach-01' }
  ),
  createCombat(
    'planned-beach-03', 'beach', 3, 'Le mystère de Peji',
    'Peji surgit des eaux et défend le passage vers les falaises.',
    [enemy('peji', 'Peji', { click: 4.16e21, afk: 4.16e21 }, 'assets/img/shadocks/aquaticMobs/peji.png')],
    110, 3 *60,
    { clicks: 90000, essence: 450, resources: [{ resourceId: 'mermaid-tail', amount: 1 }] },
    { clicks: 18000, essence: 72 },
    { previousCombatId: 'planned-beach-02' }
  ),
  createCombat(
    'planned-beach-04', 'beach', 4, 'Le chant du Pwaskay',
    'Un Pwaskay et un Calque vous attirent vers les eaux profondes.',
    [
      enemy('pwaskay', 'Pwaskay', { click: 1.25e22, afk: 1.25e22 }, 'assets/img/shadocks/aquaticMobs/pwaskay.png'),
      enemy('calque', 'Calque', { click: 9e21, afk: 9e21 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
      enemy('calque', 'Calque', { click: 9.5e21, afk: 9.5e21 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
      enemy('calque', 'Calque', { click: 1e23, afk: 1e23 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
    ],
    115, 4 * 60,
    { clicks: 110000, essence: 550, resources: [{ resourceId: 'bulb', amount: 1 }] },
    { clicks: 22000, essence: 88 },
    { previousCombatId: 'planned-beach-03' }
  ),
  createCombat(
    'planned-beach-05', 'beach', 5, 'La carapace fendue',
    'Un Molusk et un Peji particulièrement robustes gardent la plage.',
    [
      enemy('molusk', 'Molusk', { afk: 2.7e22 }, 'assets/img/shadocks/aquaticMobs/molusk.png'),
      enemy('peji', 'Peji', { afk: 2.34e23 }, 'assets/img/shadocks/aquaticMobs/peji.png'),
    ],
    120, 5 * 60,
    { clicks: 135000, essence: 675, resources: [{ resourceId: 'shell', amount: 3 }] },
    { clicks: 27000, essence: 108 },
    {
      previousCombatId: 'planned-beach-04',
      trapEncounter: {
        unlockWins: 10,
        trapCost: 3,
        rewards: [{ resourceId: 'peji-tongue', amount: 1 }],
      },
    }
  ),
  createCombat(
    'planned-beach-06', 'beach', 6, 'Le retour de Calque',
    'Un Calque renforcé revient accompagné d’un courant violent.',
    [
      enemy('calque', 'Calque', { click: 5.4e24, afk: 1.4e24 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
    ],
    125, 6 * 60,
    { clicks: 165000, essence: 825, resources: [{ resourceId: 'sea-food', amount: 10 }] },
    { clicks: 33000, essence: 132 },
    { previousCombatId: 'planned-beach-05' }
  ),
  createCombat(
    'planned-beach-07', 'beach', 7, 'La queue des profondeurs',
    'Peji et un Pwaskay se sont renforcés dans les profondeurs.',
    [
      enemy('peji', 'Peji', { click: 1.5e24, afk: 1.5e24 }, 'assets/img/shadocks/aquaticMobs/peji.png'),
      enemy('pwaskay', 'Pwaskay', { click: 1.38e25, afk: 1.38e25 }, 'assets/img/shadocks/aquaticMobs/pwaskay.png'),
    ],
    130, 7 * 60,
    { clicks: 200000, essence: 1000, resources: [{ resourceId: 'mermaid-tail', amount: 2 }] },
    { clicks: 40000, essence: 160 },
    { previousCombatId: 'planned-beach-06' }
  ),
  createCombat(
    'planned-beach-08', 'beach', 8, 'Lueur sous-marine',
    'Le Pwaskay protège une étrange lueur avec l’aide d’un Molusk.',
    [
      enemy('pwaskay', 'Pwaskay', { click: 1.6e25, afk: 1.6e25 }, 'assets/img/shadocks/aquaticMobs/pwaskay.png'),
      enemy('molusk', 'Molusk', { click: 9.6e25, afk: 9.6e25 }, 'assets/img/shadocks/aquaticMobs/molusk.png'),
    ],
    135, 8 * 60,
    { clicks: 240000, essence: 1200, resources: [{ resourceId: 'bulb', amount: 2 }] },
    { clicks: 48000, essence: 192 },
    { previousCombatId: 'planned-beach-07' }
  ),
  createCombat(
    'planned-beach-09', 'beach', 9, 'Le maître du récif',
    'Trois défenseurs gardent l’entrée de la haute mer.',
    [
      enemy('calque', 'Calque', { click: 1.15e26, afk: 1.15e26 }, 'assets/img/shadocks/aquaticMobs/calque.png'),
      enemy('molusk', 'Molusk', { click: 1.15e26, afk: 1.15e26 }, 'assets/img/shadocks/aquaticMobs/molusk.png'),
      enemy('peji', 'Peji', { click: 4.5e26, afk: 4.5e26 }, 'assets/img/shadocks/aquaticMobs/peji.png'),
    ],
    140, 9 * 60,
    { clicks: 290000, essence: 1450, resources: [{ resourceId: 'shell', amount: 5 }] },
    { clicks: 58000, essence: 232 },
    { previousCombatId: 'planned-beach-08' }
  ),
  createCombat(
    'planned-beach-10', 'beach', 10, 'Le gardien des marées',
    'Vainquez le gardien pour révéler la prochaine destination.',
    [enemy('peji', 'Gardien des marées', { click: 4.92e25, afk: 4.92e25 }, 'assets/img/shadocks/aquaticMobs/peji.png')],
    145, 10 * 60,
    { clicks: 350000, essence: 1750, resources: [{ resourceId: 'sea-food', amount: 15 }] },
    { clicks: 70000, essence: 280, resources: [{ resourceId: 'bait', amount: 2 }] },
    {
      previousCombatId: 'planned-beach-09',
      trapEncounter: {
        unlockWins: 10,
        trapCost: 4,
        rewards: [{ resourceId: 'peji-tongue', amount: 1 }],
      },
    }
  ),
  
  
  createCombat(
    'planned-mine-01', 'mine', 1, 'Le roi des mines',
    'Lorsque vous rentrez dans la mine, vous êtes accueillis par le roi des mines, Alberich. Il n\'a cependant aucune envie de vous laisser partir vivant.',
    [enemy('farlulin', 'Alberich', { click: 4.92e27, afk: 4.92e28 }, 'assets/img/shadocks/mines/gobelin.png')],
    145, 1 * 60,
    { clicks: 5e27, essence: 300, resources: [{ resourceId: 'oil', amount: 1 }] },
    { clicks: 5e26, essence: 50 },
    { previousCombatId: 'planned-beach-10' }
  ),createCombat(
    'planned-mine-02', 'mine', 2, 'Le gardien des marées',
    'Après s\'être enfuis, vous retrouvez Alberich en compagnie de son frère Mime. Mime est en train de forger une cape en métal. On ne sait pas encore ce que cette cape peut cacher comme secret',
    [enemy('farlulin', 'Alberich', { click: 4.92e29, afk: 4.92e30 }, 'assets/img/shadocks/mines/gobelin.png'),
    enemy('farlulin', 'Mime', { click: 4.92e29, afk: 4.92e30 }, 'assets/img/shadocks/mines/gobelin.png')],
    145, 1 * 60,
    { clicks: 5e30, essence: 300, resources: [{ resourceId: 'oil', amount: 1 }, { resourceId: 'eye', amount: 1 }] },
    { clicks: 5e29, essence: 50 },
    { previousCombatId: 'planned-mine-01' }
  ),
];

/** Nombre d'aventures de la zone. Ajouter un combat ici augmente le total affiché. */
export function plannedCombatCount(zoneId: string): number {
  return listPlannedCombat.filter((combat) => combat.biome === zoneId).length;
}
