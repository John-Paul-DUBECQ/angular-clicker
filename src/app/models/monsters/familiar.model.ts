import { MONSTER_BIOMES, MonsterBiomeId } from './monster-biome.model';
import { FamiliarPassive } from './monster.model';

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
}

export interface FamiliarView {
  monsterId: string;
  name: string;
  imageUrl?: string;
  biome?: MonsterBiomeId;
  level: number;
  damagePerSecond: number;
  passiveLabel: string | null;
  canSpawn: boolean;
  canChooseSpawn: boolean;
  canCallMerchant: boolean;
  canChooseMerchant: boolean;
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
  spawnChoices: { id: string; name: string }[];
  merchantChoices: { id: string; name: string }[];
}

export function passiveLabel(
  passive: FamiliarPassive | undefined,
  level: number,
  total: number,
  choiceLevel = 5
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
  if (passive.kind === 'spawn-monster') {
    return level >= choiceLevel
      ? 'Peut invoquer un monstre choisi de la zone.'
      : `Invoque un monstre de la zone. Choix au niveau ${choiceLevel}.`;
  }
  if (passive.kind === 'call-merchant') {
    return level >= choiceLevel
      ? 'Peut appeler un marchand choisi.'
      : `Appelle un marchand itinérant. Choix au niveau ${choiceLevel}.`;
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
