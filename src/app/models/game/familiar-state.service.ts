import { Injectable, Optional } from '@angular/core';
import { UnlockContext } from '../unlocks/unlock-method';
import { ResourcesService } from './resources.service';
import { areEggsUnlocked, EGG_DROP_CHANCE_PER_LUCK, EGG_RESOURCES, EGG_SLOTS, eggResourceId } from '../monsters/egg.model';
import { listMonster } from '../monsters/list-monster';
import { FamiliarAction, FamiliarPassive, FamiliarPassiveKind, Monster } from '../monsters/monster.model';
import { MonsterBiomeId } from '../monsters/monster-biome.model';
import {
  AutoEggView,
  BreedingView,
  EggIncubationView,
  EggSlotOfferView,
  EggStockView,
  FamiliarActionView,
  FamiliarSaveData,
  FamiliarView,
  IncubationSave,
  passiveLabel,
} from '../monsters/familiar.model';
import { UnlockUpgradeService } from './unlock-upgrade.service';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';

@Injectable({ providedIn: 'root' })
export class FamiliarStateService {
  private levels: Record<string, number> = {};
  private incubations: IncubationSave[] = [];
  private unlockedSlots = 0;
  private actionReadyAt: Record<string, number> = {};
  private autoEggEnabled = false;
  private autoEggNextAt = 0;

  constructor(
    private resources: ResourcesService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService
  ) {
    this.unlockUpgrades?.register({
      id: 'familiar',
      activeUpgrades: () => this.activeUpgrades(),
    });
  }

  getLevel(monsterId: string): number {
    return this.levels[monsterId] ?? 0;
  }

  getPlayerDamageMultiplier(biome: MonsterBiomeId): number {
    return 1 + this.outputBonus(`player-damage:${biome}`, 'bonus', 'player-damage', biome);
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
    return total * (1 + this.outputBonus(`familiar-damage:${biome}`, 'bonus', 'familiar-damage', biome));
  }

  /** Chance ajoutée par les familiers, avant le point de base de la loterie. */
  getLuck(): number {
    return this.outputBonus('luck', 'flat', 'luck');
  }

  getView(
    biome: MonsterBiomeId,
    context: UnlockContext,
    spawnChoices: { id: string; name: string }[],
    merchantChoices: { id: string; name: string }[],
    luck = 0
  ): BreedingView {
    const unlocked = areEggsUnlocked(context.getWorkerLevel);
    this.ensureBaseSlot(unlocked);
    const familiarDamageMultiplier = 1 + this.outputBonus(`familiar-damage:${biome}`, 'bonus', 'familiar-damage', biome);
    const familiars: FamiliarView[] = listMonster.map((monster) => {
      const level = this.getLevel(monster.id);
      const sameBiome = (monster.biome ?? 'forest') === biome;
      const passive = monster.familiarPassive;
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
        passiveLabel: passiveLabel(passive, level, passive ? this.passiveAmount(passive, level) : 0),
        actions: level > 0 ? this.actionViews(monster, level, spawnChoices, merchantChoices) : [],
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
      luck: Math.max(0, luck),
      eggDropPerLuck: EGG_DROP_CHANCE_PER_LUCK,
      eggDropChance: EGG_DROP_CHANCE_PER_LUCK * Math.max(0, luck),
      autoEgg: this.autoEggView(),
    };
  }

  /**
   * Démarre le cooldown et rend l'action si le familier peut l'utiliser.
   * `page: 'eggs'` ne passe pas par ici.
   */
  beginAction(monsterId: string, actionId: string, choiceId: string | undefined, now: number): FamiliarAction | null {
    const found = this.ownedAction(monsterId, actionId);
    if (!found || found.action.page === 'eggs') return null;
    const key = this.actionKey(monsterId, actionId);
    if ((this.actionReadyAt[key] ?? 0) > now) return null;
    if (found.action.choice && this.canChooseAction(found.action, found.level) && !choiceId) return null;
    this.actionReadyAt[key] = now + this.cooldownSeconds(found.action) * 1000;
    return found.action;
  }

  clearCooldown(monsterId: string, actionId: string): void {
    delete this.actionReadyAt[this.actionKey(monsterId, actionId)];
  }

  toggleAutoEgg(now: number): boolean {
    const action = this.autoEggAction();
    if (!action) return false;
    this.autoEggEnabled = !this.autoEggEnabled;
    if (this.autoEggEnabled) this.autoEggNextAt = now + this.cooldownSeconds(action.action) * 1000;
    return true;
  }

  /** Vrai une fois par intervalle tant que la pose automatique est allumée. */
  consumeAutoEgg(now: number): boolean {
    const action = this.autoEggAction();
    if (!action || !this.autoEggEnabled || now < this.autoEggNextAt) return false;
    this.autoEggNextAt = now + this.cooldownSeconds(action.action) * 1000;
    return true;
  }

  placeNextStockedEgg(context: UnlockContext): boolean {
    if (!areEggsUnlocked(context.getWorkerLevel)) return false;
    this.ensureBaseSlot(true);
    const empty = this.slotViews().find((slot) => slot.monsterId == null);
    const egg = EGG_RESOURCES.find((entry) => this.resources.getResourceAmount(entry.id) > 0);
    if (!empty || !egg) return false;
    return this.placeEgg(empty.id, egg.monsterId, context);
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

  getSaveData(): FamiliarSaveData {
    return {
      levels: { ...this.levels },
      incubations: this.incubations.map((slot) => ({ ...slot })),
      unlockedSlots: this.unlockedSlots,
      actionReadyAt: { ...this.actionReadyAt },
      autoEggEnabled: this.autoEggEnabled,
      autoEggNextAt: this.autoEggNextAt,
    };
  }

  setSaveData(data?: FamiliarSaveData): void {
    this.levels = {};
    this.incubations = [];
    this.unlockedSlots = 0;
    this.actionReadyAt = {};
    this.autoEggEnabled = false;
    this.autoEggNextAt = 0;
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
    Object.entries(data.actionReadyAt ?? {}).forEach(([key, readyAt]) => {
      if (!Number.isFinite(readyAt) || readyAt <= 0) return;
      this.actionReadyAt[key] = readyAt;
    });
    this.autoEggEnabled = data.autoEggEnabled === true;
    this.autoEggNextAt = Number.isFinite(data.autoEggNextAt) ? Math.max(0, data.autoEggNextAt ?? 0) : 0;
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

  private actionChoiceLevel(action: FamiliarAction): number {
    const base = action.choiceLevel ?? 5;
    const unlockId = action.effects[0]?.unlockId;
    if (!unlockId) return base;
    return Math.max(1, base - Math.floor(this.upgradeBonus(unlockId, 'choice-level')));
  }

  private canChooseAction(action: FamiliarAction, level: number): boolean {
    return !!action.choice && level >= this.actionChoiceLevel(action);
  }

  private cooldownSeconds(action: FamiliarAction): number {
    const base = action.effects.reduce((longest, effect) => Math.max(longest, effect.seconds ?? 0), 0);
    const unlockId = action.effects[0]?.unlockId;
    const reduction = unlockId ? this.upgradeBonus(unlockId, 'cooldown') : 0;
    return Math.max(1, base - reduction);
  }

  private actionKey(monsterId: string, actionId: string): string {
    return `${monsterId}:${actionId}`;
  }

  private ownedAction(monsterId: string, actionId: string): { action: FamiliarAction; level: number } | null {
    const monster = listMonster.find((entry) => entry.id === monsterId);
    const action = monster?.actions?.find((entry) => entry.id === actionId);
    const level = this.getLevel(monsterId);
    if (!action || level <= 0) return null;
    return { action, level };
  }

  private autoEggAction(): { action: FamiliarAction } | null {
    for (const monster of listMonster) {
      if (this.getLevel(monster.id) <= 0) continue;
      const action = monster.actions?.find((entry) =>
        entry.page === 'eggs' && entry.effects.some((effect) => effect.type === 'auto-place')
      );
      if (action) return { action };
    }
    return null;
  }

  private autoEggView(): AutoEggView | null {
    const owned = this.autoEggAction();
    if (!owned) return null;
    const remaining = this.autoEggEnabled
      ? Math.max(0, (this.autoEggNextAt - Date.now()) / 1000)
      : 0;
    return {
      intervalSeconds: this.cooldownSeconds(owned.action),
      enabled: this.autoEggEnabled,
      remainingSeconds: remaining,
    };
  }

  private actionViews(
    monster: Monster,
    level: number,
    spawnChoices: { id: string; name: string }[],
    merchantChoices: { id: string; name: string }[]
  ): FamiliarActionView[] {
    const now = Date.now();
    return (monster.actions ?? [])
      .filter((action) => action.page !== 'eggs')
      .map((action) => {
        const canChoose = this.canChooseAction(action, level);
        const readyAt = this.actionReadyAt[this.actionKey(monster.id, action.id)] ?? 0;
        return {
          id: action.id,
          label: action.label,
          choice: action.choice ?? null,
          canChoose,
          choices: canChoose ? (action.choice === 'merchant' ? merchantChoices : spawnChoices) : [],
          cooldownSeconds: this.cooldownSeconds(action),
          remainingSeconds: Math.max(0, (readyAt - now) / 1000),
        };
      });
  }

  private upgradeBonus(upgradeId: string, type: string): number {
    return this.unlockUpgrades?.getBonus(upgradeId, type, { exceptSourceId: 'familiar' }) ?? 0;
  }

  /**
   * Lit le bonus publié. Sans service, retombe sur le calcul local.
   * Le service rappelle activeUpgrades, qui ne repasse pas par cette méthode pour la même source.
   */
  private outputBonus(
    unlockId: string,
    type: string,
    kind: FamiliarPassiveKind,
    biome?: MonsterBiomeId
  ): number {
    if (!this.unlockUpgrades) return this.passiveTotal(kind, biome);
    return this.unlockUpgrades.getBonus(unlockId, type);
  }

  private activeUpgrades(): UnlockUpgrade[] {
    const upgrades: UnlockUpgrade[] = [];
    listMonster.forEach((monster) => {
      const passive = monster.familiarPassive;
      if (!passive) return;
      const level = this.getLevel(monster.id);
      if (level <= 0) return;
      const amount = this.passiveAmount(passive, level);
      if (amount !== 0) upgrades.push(passive.effect.withValue(amount));
    });
    return upgrades;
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
