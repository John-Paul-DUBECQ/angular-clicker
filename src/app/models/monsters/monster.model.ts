/** Définition d'un type de monstre (liste + config de spawn). */
import { ResourceReward } from '../resource';
import { UnlockMethod } from '../unlocks/unlock-method';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';
import { MonsterBiomeId, MonsterZoneId } from './monster-biome.model';
import { PlannedCombatDamageMode } from './planned-combat.model';

export type FamiliarPassiveKind =
  | 'player-damage'
  | 'familiar-damage'
  | 'luck';

export type FamiliarActionChoice = 'monster' | 'merchant' | 'vessel';

/**
 * Bouton du familier. Chaque effet est un UnlockUpgrade.onClick :
 * `type` dit quoi faire, `seconds` est le cooldown de base.
 */
export interface FamiliarAction {
  id: string;
  label: string;
  effects: UnlockUpgrade[];
  choice?: FamiliarActionChoice;
  /** Niveau à partir duquel la cible se choisit. */
  choiceLevel?: number;
  /** `eggs` affiche le bouton sur la page des œufs et le répète. Défaut : la fiche du familier. */
  page?: 'familiar' | 'eggs';
}

/**
 * Bonus ajouté à un passif : shop, maison, cuisine et essences utilisent
 * `unlockId` = `upgradeId` et `type` = `per-level` | `multiplier` | `choice-level`.
 * L'effet produit par le familier lui-même est `effect`, permanent.
 */
export type FamiliarPassiveUpgradeType = 'per-level' | 'multiplier' | 'choice-level';

export interface FamiliarPassive {
  kind: FamiliarPassiveKind;
  /** Biome où le passif agit. Absent : le passif est global. */
  biome?: MonsterBiomeId;
  /** Valeur par niveau avant bonus. 0,03 = +3 %. 1 = +1 de chance. */
  perLevel: number;
  /** Niveau de familier à partir duquel on choisit la cible. */
  choiceLevel?: number;
  /** Identifiant lu par le shop, les maisons, la cuisine et le shop d'essences. */
  upgradeId: string;
  /**
   * Effet publié tant que le familier a un niveau.
   * `value` dans la définition est le montant par niveau, avant les autres bonus.
   */
  effect: UnlockUpgrade;
}

export interface MonsterDrop extends ResourceReward {
  amount: number;
}

export interface Monster {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  biome?: MonsterBiomeId;
  /** Zones de rencontre où ce monstre peut apparaître. Le biome reste celui des familiers. */
  spawnZones: MonsterZoneId[];
  /** Multiplicateur de PV des rencontres sauvages et des primes. */
  difficulty: number;
  /** Clics d'incubation pour faire éclore un œuf de ce monstre. */
  hatchClicks: number;
  /** Dégâts AFK du familier par niveau, dans son biome. Indépendant du DPS du joueur. */
  familiarDamage: number;
  familiarPassive?: FamiliarPassive;
  /** Boutons de ce familier. Un tableau vide ou absent : pas de bouton. */
  actions?: FamiliarAction[];
  doesAppearInGame: boolean;
  unlockMethod?: UnlockMethod;
  /** Restriction facultative, à configurer pour les familiers futurs. */
  damageMode?: PlannedCombatDamageMode;
  lootMultiplier?: number;

  probabilityToSpawn?: number;
  /**
   * Présence dans les primes du biome.
   * Absent ou true : le monstre peut être visé, même s'il n'est pas encore débloqué.
   */
  canAppearInPrime?: boolean;

  drops?: MonsterDrop[];
}
