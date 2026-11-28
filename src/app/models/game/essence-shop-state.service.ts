import { Injectable, Optional } from '@angular/core';
import { EssenceShopItem, scaledLevelWeight } from '../essence-shop-item';
import { listEssenceShopItem } from '../list-essence-shop-item';
import { ResourcesService } from './resources.service';
import { UnlockUpgradeService } from './unlock-upgrade.service';

@Injectable({ providedIn: 'root' })
export class EssenceShopStateService {
  private items: EssenceShopItem[] = listEssenceShopItem;

  constructor(
    private resources: ResourcesService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService
  ) {}

  getItems(): EssenceShopItem[] {
    return this.items;
  }

  getItemsView(): EssenceShopItem[] {
    return this.items.map((item) => ({ ...item, price: this.getPrice(item) }));
  }

  getEssenceMultiplier(): number {
    const essenceShopMultiplier = this.items.reduce(
      (multiplier, item) => multiplier + this.secondaryEssenceBonus(item),
      1
    );
    return essenceShopMultiplier
      * (1 + (this.unlockUpgrades?.getBonus('monster', 'essence') ?? 0));
  }

  /** Essence ajoutée au butin, en plus du pourcentage. */
  getFlatEssence(): number {
    return this.items.reduce((total, item) => {
      if (item.secondaryEssenceMode !== 'flat') return total;
      return total + (item.secondaryEssenceFlat ?? 0) * item.level;
    }, 0);
  }

  getSpawnRateMultiplier(): number {
    return this.positiveMultiplier(
      this.getMultiplier('spawnRate')
      * (1 + (this.unlockUpgrades?.getBonus('monster', 'spawn-rate') ?? 0))
    );
  }

  getMonsterHpMultiplier(): number {
    return this.positiveMultiplier(
      this.getMultiplier('hp')
      * (1 + (this.unlockUpgrades?.getBonus('monster', 'hp') ?? 0))
    );
  }

  getMonsterTimeMultiplier(): number {
    return this.positiveMultiplier(
      this.getMultiplier('time')
      * (1 + (this.unlockUpgrades?.getBonus('monster', 'time') ?? 0))
    );
  }

  getStats(): { spawnRate: number; essence: number; hp: number; time: number; flatEssence: number } {
    return {
      spawnRate: this.getSpawnRateMultiplier(),
      essence: this.getEssenceMultiplier(),
      hp: this.getMonsterHpMultiplier(),
      time: this.getMonsterTimeMultiplier(),
      flatEssence: this.getFlatEssence(),
    };
  }

  getLevels(): number[] {
    return this.items.map((item) => item.level);
  }

  getItemLevel(itemId: string): number {
    return this.items.find((item) => item.id === itemId)?.level ?? 0;
  }

  /** Bonus d'un item d'essence sur un passif de familier. Le % grossit avec le niveau. */
  getPassiveUpgrade(upgradeId: string, type: string): number {
    return this.items.reduce((total, item) => {
      const upgrade = item.passiveUpgrade;
      if (!upgrade || upgrade.upgradeId !== upgradeId || upgrade.type !== type || item.level <= 0) return total;
      return total + upgrade.perLevel * scaledLevelWeight(item.level);
    }, 0);
  }

  canBuyItem(index: number): boolean {
    const item = this.items[index];
    return item != null && this.canBuy(this.getPrice(item));
  }

  private canBuy(price: number): boolean {
    const essence = this.resources.getMonsterEssence();
    return essence >= price;
  }

  buy(index: number): boolean {
    const item = this.items[index];
    if (!item) {
      console.warn('[EssenceShop] index introuvable', { index, itemCount: this.items.length });
      return false;
    }
    const price = this.getPrice(item);
    const essence = this.resources.getMonsterEssence();
    if (essence < price) {
      console.warn('[EssenceShop] essence insuffisante', { index, price, essence });
      return false;
    }
    this.resources.addMonsterEssence(-price);
    item.level += 1;
    item.bought = true;
    return true;
  }

  setBought(bought: boolean[]): void {
    const legacyIndexMap = bought.length === 3 ? [8, 7, 6] : [];
    this.items.forEach((item, index) => {
      const sourceIndex = legacyIndexMap.length > 0 ? legacyIndexMap.indexOf(index) : index;
      item.level = sourceIndex >= 0 && bought[sourceIndex] === true ? 1 : 0;
      item.bought = item.level > 0;
    });
  }

  setLevels(levels: number[]): void {
    this.items.forEach((item, index) => {
      item.level = Math.max(0, Math.floor(levels[index] ?? 0));
      item.bought = item.level > 0;
    });
  }

  private getPrice(item: EssenceShopItem): number {
    return Math.max(1, Math.floor(item.basePrice * Math.pow(item.priceGrowth, item.level)));
  }

  /** Un malus trop fort ne doit pas ramener les PV, le temps ou l'apparition à zéro. */
  private positiveMultiplier(value: number): number {
    return Number.isFinite(value) ? Math.max(0.05, value) : 1;
  }

  private getMultiplier(type: EssenceShopItem['effectType']): number {
    return this.items
      .filter((item) => item.effectType === type)
      .reduce((multiplier, item) => multiplier + (item.effectValue - 1) * scaledLevelWeight(item.level), 1);
  }

  private secondaryEssenceBonus(item: EssenceShopItem): number {
    if (item.secondaryEssenceMode === 'flat') return 0;
    const perLevel = item.secondaryEssenceMultiplier != null
      ? item.secondaryEssenceMultiplier - 1
      : item.effectType === 'essence' ? item.effectValue - 1 : 0;
    return perLevel * scaledLevelWeight(item.level);
  }
}
