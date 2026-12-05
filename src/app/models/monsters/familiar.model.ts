import { MONSTER_BIOMES, MonsterBiomeId } from './monster-biome.model';
import { FamiliarActionChoice, FamiliarPassive } from './monster.model';

const PASSIVE_PLACE: Record<MonsterBiomeId, string> = {
  forest: 'dans la forêt',
  beach: 'sur la plage',
  mine: 'dans la mine',
};

export interface IncubationSave {
  slotId: number;
  monsterId: string;
  clicks: number;
}

export interface FamiliarSaveData {
  levels: Record<string, number>;
  incubations: IncubationSave[];
  unlockedSlots: number;
  actionReadyAt?: Record<string, number>;
  autoEggEnabled?: boolean;
  autoEggNextAt?: number;
}

export interface FamiliarView {
  monsterId: string;
  name: string;
  imageUrl?: string;
  biome?: MonsterBiomeId;
  level: number;
  damagePerSecond: number;
  passiveLabel: string | null;
  actions: FamiliarActionView[];
}

export interface FamiliarActionView {
  id: string;
  label: string;
  choice: FamiliarActionChoice | null;
  canChoose: boolean;
  choices: { id: string; name: string }[];
  cooldownSeconds: number;
  remainingSeconds: number;
}

export interface AutoEggView {
  intervalSeconds: number;
  enabled: boolean;
  remainingSeconds: number;
}

export interface EggStockView {
  monsterId: string;
  resourceId: string;
  name: string;
  imageUrl?: string;
  amount: number;
}

export interface EggIncubationView {
  id: number;
  monsterId: string | null;
  monsterName: string | null;
  imageUrl?: string;
  clicks: number;
  hatchClicks: number;
}

export interface EggSlotOfferView {
  essence?: number;
  tickets?: number;
  requirement?: string;
  canUnlock: boolean;
}

export interface BreedingView {
  unlocked: boolean;
  familiars: FamiliarView[];
  eggs: EggStockView[];
  slots: EggIncubationView[];
  nextSlot: EggSlotOfferView | null;
  luck: number;
  /** Chance de drop d'œuf par monstre, chance comprise. */
  eggDropChance: number;
  /** Chance ajoutée par un point de luck. */
  eggDropPerLuck: number;
  autoEgg: AutoEggView | null;
}

export function passiveLabel(
  passive: FamiliarPassive | undefined,
  level: number,
  total: number
): string | null {
  if (!passive) return null;
  const shownLevel = Math.max(level, 1);
  const shown = level > 0 ? total : passive.perLevel * shownLevel;
  if (passive.kind === 'player-damage') {
    return `Dégâts de clic et AFK +${formatPassivePercent(shown)} ${place(passive.biome)}.`;
  }
  if (passive.kind === 'familiar-damage') {
    return `Dégâts des familiers +${formatPassivePercent(shown)} ${place(passive.biome)}.`;
  }
  if (passive.kind === 'luck') {
    const luck = level > 0 ? total : passive.perLevel;
    return `Chance +${formatPassiveAmount(luck)}.`;
  }
  return null;
}

function place(biome?: MonsterBiomeId): string {
  if (!biome) return '';
  return PASSIVE_PLACE[biome] ?? MONSTER_BIOMES.find((entry) => entry.id === biome)?.name ?? biome;
}

function formatPassivePercent(value: number): string {
  return `${Math.round(value * 100)} %`;
}

function formatPassiveAmount(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(2);
}
