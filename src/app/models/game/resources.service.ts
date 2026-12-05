import { Injectable } from '@angular/core';
import { RESOURCE_DEFINITIONS, ResourceCost, ResourceStock } from '../resource';
import { EGG_RESOURCES } from '../monsters/egg.model';

const RESOURCE_CATALOG = [...RESOURCE_DEFINITIONS, ...EGG_RESOURCES];

export const DEFAULT_MAX_MANA = 600;
/** Régénération de base par tick (10 ticks/s → 0.5 mana/s). */
const DEFAULT_MANA_REGEN_PER_TICK = 0.5;

/** Ressources spéciales (ex. récompenses de mob). */
export interface GameResources {
  /** Essence / âmes gagnées en tuant des mobs (plus si tué à la dernière seconde). */
  monsterEssence: number;
}

/** Service global pour les ressources : clics (monnaie), mana (sorts), ressources mob. */
@Injectable({ providedIn: 'root' })
export class ResourcesService {
  private clicks = 0;
  private mana = 0;
  private maxMana = DEFAULT_MAX_MANA;
  private manaRegenPerTick = DEFAULT_MANA_REGEN_PER_TICK;
  private monsterEssence = 0;
  /** Chance permanente gagnée en récompense, hors plats et familiers. */
  private bonusLuck = 0;
  private resourceAmounts: Record<string, number> = {};
  /** Nombre total de clics manuels sur la zone de clic (hors auto). */
  private totalManualClicks = 0;

  getClicks(): number {
    return this.clicks;
  }

  setClicks(value: number): void {
    this.clicks = Math.max(0, value);
  }

  addClicks(amount: number): void {
    this.clicks = Math.max(0, this.clicks + amount);
  }

  incrementTotalManualClicks(count: number = 1): void {
    if (count <= 0) return;
    this.totalManualClicks += count;
  }

  getTotalManualClicks(): number {
    return this.totalManualClicks;
  }

  canSpend(amount: number): boolean {
    return this.clicks >= amount;
  }

  /** Retourne true si le paiement a été effectué. */
  spendClicks(amount: number, epsilon = 0.001): boolean {
    if (!Number.isFinite(amount) || amount < 0) return false;
    if (amount === 0) return true;
    const tolerance = Math.max(epsilon, Math.abs(amount) * 1e-9);
    if (this.clicks + tolerance < amount) return false;
    this.clicks = Math.max(0, this.clicks - amount);
    return true;
  }

  // --- Mana (pour lancer les sorts) ---

  getMana(): number {
    return this.mana;
  }

  setMana(value: number): void {
    this.mana = Math.max(0, Math.min(this.maxMana, value));
  }

  getMaxMana(): number {
    return this.maxMana;
  }

  setMaxMana(value: number): void {
    this.maxMana = Math.max(0, value);
    this.mana = Math.min(this.mana, this.maxMana);
  }

  /** Régénération mana par tick (10 ticks/s). Les bonus Magicien/shop sont appliqués par le game state. */
  setManaRegenPerTick(value: number): void {
    this.manaRegenPerTick = Math.max(0, value);
  }

  addMana(amount: number): void {
    this.mana = Math.min(this.maxMana, Math.max(0, this.mana + amount));
  }

  canSpendMana(amount: number): boolean {
    return this.mana >= amount;
  }

  spendMana(amount: number, epsilon = 0.001): boolean {
    if (this.mana < amount - epsilon) return false;
    this.mana = Math.max(0, this.mana - amount);
    return true;
  }

  /** Appelé chaque tick pour régénérer le mana. */
  tickManaRegen(): void {
    this.addMana(this.manaRegenPerTick);
  }

  /** Optionnel : gagner du mana en cliquant (ex: 0.5 mana par clic). */
  addManaOnClick(amount: number): void {
    this.addMana(amount);
  }

  // --- Ressources mob (essence / âmes) ---

  getMonsterEssence(): number {
    return this.monsterEssence;
  }

  setMonsterEssence(value: number): void {
    this.monsterEssence = Math.max(0, value);
  }

  addMonsterEssence(amount: number): void {
    this.monsterEssence = Math.max(0, this.monsterEssence + amount);
  }

  getBonusLuck(): number {
    return this.bonusLuck;
  }

  setBonusLuck(value: number): void {
    this.bonusLuck = Math.max(0, value);
  }

  addBonusLuck(amount: number): void {
    this.bonusLuck = Math.max(0, this.bonusLuck + amount);
  }

  spendMonsterEssence(amount: number, epsilon = 0.001): boolean {
    if (this.monsterEssence < amount - epsilon) return false;
    this.monsterEssence = Math.max(0, this.monsterEssence - amount);
    return true;
  }

  getResourceAmount(resourceId: string): number {
    return this.resourceAmounts[resourceId] ?? 0;
  }

  addResource(resourceId: string, amount: number): void {
    this.resourceAmounts[resourceId] = Math.max(0, this.getResourceAmount(resourceId) + amount);
  }

  canSpendResources(costs: ResourceCost[]): boolean {
    return costs.every((cost) => this.getResourceAmount(cost.resourceId) >= cost.amount);
  }

  spendResources(costs: ResourceCost[]): boolean {
    if (!this.canSpendResources(costs)) return false;
    costs.forEach((cost) => this.addResource(cost.resourceId, -cost.amount));
    return true;
  }

  getResourceStocks(): ResourceStock[] {
    return RESOURCE_CATALOG.map((resource) => ({
      ...resource,
      amount: this.getResourceAmount(resource.id),
    }));
  }

  getResourceAmounts(): Record<string, number> {
    return { ...this.resourceAmounts };
  }

  setResourceAmounts(amounts: Record<string, number> | undefined): void {
    this.resourceAmounts = {};
    for (const resource of RESOURCE_CATALOG) {
      this.resourceAmounts[resource.id] = Math.max(0, amounts?.[resource.id] ?? 0);
    }
  }

  setTotalManualClicks(value: number): void {
    this.totalManualClicks = Math.max(0, value);
  }
}
