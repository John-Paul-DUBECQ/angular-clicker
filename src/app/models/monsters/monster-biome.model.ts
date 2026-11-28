export type MonsterBiomeId = 'forest' | 'beach' | 'mine';

export type MonsterZoneId = 'forest' | 'beach' | 'mine' | 'forest-2';

export interface MonsterBiome {
  id: MonsterBiomeId;
  name: string;
  description: string;
  levelCount?: number;
  unlockAfterCombatId?: string;
}

export interface MonsterZone {
  id: MonsterZoneId;
  name: string;
  description: string;
  biome: MonsterBiomeId;
  levelCount?: number;
  unlockAfterCombatId?: string;
  /** Les aventures préparées n'existent que pour les zones qui en ont. */
  hasPlannedCombats: boolean;
}

export const MONSTER_BIOMES: MonsterBiome[] = [
  { id: 'forest', name: 'Forêt', description: 'Les créatures de la forêt.', levelCount: 10 },
  {
    id: 'beach',
    name: 'Plage',
    description: 'Les monstres aquatiques.',
    levelCount: 10,
    unlockAfterCombatId: 'planned-forest-10',
  },
  {
    id: 'mine',
    name: 'Mine',
    description: 'Cette zone est encore en préparation.',
    unlockAfterCombatId: 'planned-beach-10',
  },
];

export const MONSTER_ZONES: MonsterZone[] = [
  {
    id: 'forest',
    name: 'Forêt',
    description: 'Les créatures de la forêt.',
    biome: 'forest',
    levelCount: 10,
    hasPlannedCombats: true,
  },
  {
    id: 'beach',
    name: 'Plage',
    description: 'Les monstres aquatiques.',
    biome: 'beach',
    levelCount: 10,
    unlockAfterCombatId: 'planned-forest-10',
    hasPlannedCombats: true,
  },
  {
    id: 'forest-2',
    name: 'Forêt II',
    description: 'Rencontres seulement. Les familiers de la forêt frappent ici, mais les créatures sont plus coriaces.',
    biome: 'forest',
    unlockAfterCombatId: 'planned-beach-10',
    hasPlannedCombats: false,
  },
  {
    id: 'mine',
    name: 'Mine',
    description: 'Cette zone est encore en préparation.',
    biome: 'mine',
    unlockAfterCombatId: 'planned-beach-10',
    hasPlannedCombats: false,
  },
];

export function isMonsterBiomeId(value: unknown): value is MonsterBiomeId {
  return value === 'forest' || value === 'beach' || value === 'mine';
}

export function isMonsterZoneId(value: unknown): value is MonsterZoneId {
  return value === 'forest' || value === 'beach' || value === 'mine' || value === 'forest-2';
}

export function biomeOfZone(zoneId: MonsterZoneId): MonsterBiomeId {
  return MONSTER_ZONES.find((zone) => zone.id === zoneId)?.biome ?? 'forest';
}
