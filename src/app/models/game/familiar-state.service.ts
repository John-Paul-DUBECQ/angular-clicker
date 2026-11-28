import { Injectable, Optional } from '@angular/core';
import { UnlockContext } from '../unlocks/unlock-method';
import { ResourcesService } from './resources.service';
import { areEggsUnlocked, EGG_RESOURCES, EGG_SLOTS, eggResourceId } from '../monsters/egg.model';
import { listMonster } from '../monsters/list-monster';
import { FamiliarPassive, FamiliarPassiveKind, FamiliarPassiveUpgradeType, Monster } from '../monsters/monster.model';
import { MonsterBiomeId } from '../monsters/monster-biome.model';
import {
  BreedingView,
  EggIncubationView,
  EggSlotOfferView,
  EggStockView,
  FamiliarSaveData,
  FamiliarView,
  IncubationSave,
  passiveLabel,
} from '../monsters/familiar.model';
import { UnlockUpgradeService } from './unlock-upgrade.service';
import { EssenceShopStateService } from './essence-shop-state.service';
import { KitchenStateService } from '../kitchen/kitchen-state.service';
import { HouseStateService } from './house-state.service';

@Injectable({ providedIn: 'root' })
export class FamiliarStateService {
  private levels: Record<string, number> = {};
  private incubations: IncubationSave[] = [];
  private unlockedSlots = 0;

  constructor(
    private resources: ResourcesService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService,
    @Optional() private essenceShop?: EssenceShopStateService,
    @Optional() private kitchen?: KitchenStateService,
    @Optional() private houses?: HouseStateService
  ) {}

  getLevel(monsterId: string): number {
    return this.levels[monsterId] ?? 0;
  }

  getPlayerDamageMultiplier(biome: MonsterBiomeId): number {
    return 1 + this.passiveTotal('player-damage', biome);
  }

  getPetDamagePerSecond(biome: MonsterBiomeId): number {
    let total = 0;
    listMonster.forEach((monster) => {
      if ((monster.biome ?? 'forest') !== biome) return;
      const level = this.getLevel(monster.id);
      if (level <= 0) return;
      total += level * Math.max(0, monster.familiarDamage ?? 0);
    });
    if (total <= 0) return 0;
    return total * (1 + this.passiveTotal('familiar-damage', biome));
  }

  /** Chance ajoutée par les familiers, avant le point de base de la loterie. */
  getLuck(): number {
    return this.passiveTotal('luck');
  }

  getView(
    biome: MonsterBiomeId,
    context: UnlockContext,
    spawnChoices: { id: string; name: string }[],
    merchantChoices: { id: string; name: string }[]
  ): BreedingView {
    const unlocked = areEggsUnlocked(context.getWorkerLevel);
    this.ensureBaseSlot(unlocked);
    const familiarDamageMultiplier = 1 + this.passiveTotal('familiar-damage', biome);
    const familiars: FamiliarView[] = listMonster.map((monster) => {
      const level = this.getLevel(monster.id);
      const sameBiome = (monster.biome ?? 'forest') === biome;
      const passive = monster.familiarPassive;
      const choiceLevel = this.choiceLevel(passive);
      const damage = sameBiome && level > 0
        ? level * Math.max(0, monster.familiarDamage ?? 0) * familiarDamageMultiplier
        : 0;
      return {
        monsterId: monster.id,
        name: monster.name,
        imageUrl: monster.imageUrl,
        biome: monster.biome,
        level,
        damagePerSecond: damage,
        passiveLabel: passiveLabel(passive, level, passive ? this.passiveAmount(passive, level) : 0, choiceLevel),
        canSpawn: level > 0 && passive?.kind === 'spawn-monster',
        canChooseSpawn: level >= choiceLevel && passive?.kind === 'spawn-monster',
        canCallMerchant: level > 0 && passive?.kind === 'call-merchant',
        canChooseMerchant: level >= choiceLevel && passive?.kind === 'call-merchant',
      };
    });
    const eggs: EggStockView[] = EGG_RESOURCES
      .map((egg) => ({
        monsterId: egg.monsterId,
        resourceId: egg.id,
        name: egg.name,
        imageUrl: egg.imageUrl,
        amount: this.resources.getResourceAmount(egg.id),
      }))
      .filter((egg) => egg.amount > 0);
    return {
      unlocked,
      familiars,
      eggs,
      slots: this.slotViews(),
      nextSlot: this.nextSlotOffer(context),
      spawnChoices,
      merchantChoices,
    };
  }

  placeEgg(slotId: number, monsterId: string, context: UnlockContext): boolean {
    if (!areEggsUnlocked(context.getWorkerLevel)) return false;
    this.ensureBaseSlot(true);
    if (slotId < 0 || slotId >= this.unlockedSlots) return false;
    if (this.incubations.some((slot) => slot.slotId === slotId)) return false;
    const monster = listMonster.find((entry) => entry.id === monsterId);
    if (!monster || monster.hatchClicks <= 0) return false;
    if (!this.resources.spendResources([{ resourceId: eggResourceId(monsterId), amount: 1 }])) return false;
    this.incubations.push({ slotId, monsterId, clicks: 0 });
    return true;
  }

  /** Chaque clic au centre avance tous les œufs en incubation. */
  advanceIncubation(): boolean {
    const slotIds = this.incubations.map((slot) => slot.slotId);
    return slotIds.reduce((hatched, slotId) => this.clickEgg(slotId) || hatched, false);
  }

  /** Un clic d'incubation. Retourne true si l'œuf a éclos. */
  clickEgg(slotId: number): boolean {
    const slot = this.incubations.find((entry) => entry.slotId === slotId);
    const monster = slot ? listMonster.find((entry) => entry.id === slot.monsterId) : undefined;
    if (!slot || !monster) return false;
    slot.clicks += 1;
    if (slot.clicks < monster.hatchClicks) return false;
    this.levels[monster.id] = this.getLevel(monster.id) + 1;
    this.incubations = this.incubations.filter((entry) => entry.slotId !== slotId);
    return true;
  }

  unlockNextSlot(context: UnlockContext): boolean {
    if (!areEggsUnlocked(context.getWorkerLevel)) return false;
    this.ensureBaseSlot(true);
    const slot = EGG_SLOTS[this.unlockedSlots];
    if (!slot || (slot.unlockMethod && !slot.unlockMethod.isUnlocked(context))) return false;
    if (slot.price?.essence != null && !this.resources.spendMonsterEssence(slot.price.essence)) return false;
    if (slot.price?.tickets != null && !this.resources.spendResources([{ resourceId: 'ticket', amount: slot.price.tickets }])) {
      if (slot.price.essence != null) this.resources.addMonsterEssence(slot.price.essence);
      return false;
    }
    this.unlockedSlots += 1;
    return true;
  }

  ownsPassive(kind: FamiliarPassiveKind): Monster | undefined {
    return listMonster.find((monster) => monster.familiarPassive?.kind === kind && this.getLevel(monster.id) > 0);
  }

  canChoose(kind: FamiliarPassiveKind): boolean {
    const monster = this.ownsPassive(kind);
    return !!monster && this.getLevel(monster.id) >= this.choiceLevel(monster.familiarPassive);
  }

  getSaveData(): FamiliarSaveData {
    return {
      levels: { ...this.levels },
      incubations: this.incubations.map((slot) => ({ ...slot })),
      unlockedSlots: this.unlockedSlots,
    };
  }

  setSaveData(data?: FamiliarSaveData): void {
    this.levels = {};
    this.incubations = [];
    this.unlockedSlots = 0;
    if (!data) return;
    Object.entries(data.levels ?? {}).forEach(([monsterId, level]) => {
      if (!listMonster.some((monster) => monster.id === monsterId)) return;
      if (!Number.isFinite(level) || level <= 0) return;
      this.levels[monsterId] = Math.floor(level);
    });
    const seen = new Set<number>();
    (data.incubations ?? []).forEach((slot) => {
      if (!slot || !Number.isInteger(slot.slotId) || slot.slotId < 0 || seen.has(slot.slotId)) return;
      if (!listMonster.some((monster) => monster.id === slot.monsterId)) return;
      seen.add(slot.slotId);
      this.incubations.push({
        slotId: slot.slotId,
        monsterId: slot.monsterId,
        clicks: Math.max(0, Math.floor(slot.clicks || 0)),
      });
    });
    const maxSlots = EGG_SLOTS.length;
    this.unlockedSlots = Math.max(0, Math.min(maxSlots, Math.floor(data.unlockedSlots || 0)));
    this.incubations = this.incubations.filter((slot) => slot.slotId < this.unlockedSlots);
  }

  private passiveTotal(kind: FamiliarPassiveKind, biome?: MonsterBiomeId): number {
    return listMonster.reduce((total, monster) => {
      const passive = monster.familiarPassive;
      if (!passive || passive.kind !== kind) return total;
      if (biome != null && passive.biome != null && passive.biome !== biome) return total;
      return total + this.passiveAmount(passive, this.getLevel(monster.id));
    }, 0);
  }

  private passiveAmount(passive: FamiliarPassive, level: number): number {
    if (level <= 0) return 0;
    const perLevel = passive.perLevel + this.upgradeBonus(passive.upgradeId, 'per-level');
    const multiplier = 1 + this.upgradeBonus(passive.upgradeId, 'multiplier');
    return perLevel * level * multiplier;
  }

  private choiceLevel(passive: FamiliarPassive | undefined): number {
    const base = passive?.choiceLevel ?? 5;
    if (!passive) return base;
    return Math.max(1, base - Math.floor(this.upgradeBonus(passive.upgradeId, 'choice-level')));
  }

  private upgradeBonus(upgradeId: string, type: FamiliarPassiveUpgradeType): number {
    return (this.unlockUpgrades?.getBonus(upgradeId, type) ?? 0)
      + (this.essenceShop?.getPassiveUpgrade(upgradeId, type) ?? 0)
      + (this.houses?.getFamiliarUpgrade(upgradeId, type) ?? 0)
      + (this.kitchen?.getPassiveUpgrade(upgradeId, type) ?? 0);
  }

  private ensureBaseSlot(eggsUnlocked: boolean): void {
    if (eggsUnlocked && this.unlockedSlots < 1) this.unlockedSlots = 1;
  }

  private slotViews(): EggIncubationView[] {
    const views: EggIncubationView[] = [];
    for (let id = 0; id < this.unlockedSlots; id += 1) {
      const incubation = this.incubations.find((slot) => slot.slotId === id);
      const monster = incubation
        ? listMonster.find((entry) => entry.id === incubation.monsterId)
        : undefined;
      views.push({
        id,
        monsterId: incubation?.monsterId ?? null,
        monsterName: monster?.name ?? null,
        imageUrl: monster?.imageUrl,
        clicks: incubation?.clicks ?? 0,
        hatchClicks: monster?.hatchClicks ?? 0,
      });
    }
    return views;
  }

  private nextSlotOffer(context: UnlockContext): EggSlotOfferView | null {
    const slot = EGG_SLOTS[this.unlockedSlots];
    if (!slot || !areEggsUnlocked(context.getWorkerLevel)) return null;
    const requirementMet = slot.unlockMethod?.isUnlocked(context) ?? true;
    const essence = slot.price?.essence;
    const tickets = slot.price?.tickets;
    const canPay = (essence == null || this.resources.getMonsterEssence() >= essence)
      && (tickets == null || this.resources.getResourceAmount('ticket') >= tickets);
    return {
      essence,
      tickets,
      requirement: requirementMet ? undefined : slot.unlockMethod?.description,
      canUnlock: requirementMet && canPay,
    };
  }
}
