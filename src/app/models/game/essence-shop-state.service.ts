import { Injectable, Optional } from '@angular/core';
import { EssenceShopItem, scaledUpgradeTotal } from '../essence-shop-item';
import { listEssenceShopItem } from '../list-essence-shop-item';
import { ResourcesService } from './resources.service';
import { UnlockUpgradeService } from './unlock-upgrade.service';
import { UnlockUpgrade } from '../unlocks/unlock-upgrade';

@Injectable({ providedIn: 'root' })
export class EssenceShopStateService {
  private items: EssenceShopItem[] = listEssenceShopItem;

  constructor(
    private resources: ResourcesService,
    @Optional() private unlockUpgrades?: UnlockUpgradeService
  ) {
    this.unlockUpgrades?.register({
      id: 'essence-shop',
      activeUpgrades: () => this.activeUpgrades(),
    });
  }

  getItems(): EssenceShopItem[] {
    return this.items;
  }

  getItemsView(): EssenceShopItem[] {
    return this.items.map((item) => ({ ...item, price: this.getPrice(item) }));
  }

  getEssenceMultiplier(): number {
    return 1 + this.bonus('monster', 'essence');
  }

  /** Essence ajoutée au butin, en plus du pourcentage. */
  getFlatEssence(): number {
    return this.bonus('monster', 'essence-flat');
  }

  getSpawnRateMultiplier(): number {
    return this.positiveMultiplier(1 + this.bonus('monster', 'spawn-rate'));
  }

  getMonsterHpMultiplier(): number {
    return this.positiveMultiplier(1 + this.bonus('monster', 'hp'));
  }

  getMonsterTimeMultiplier(): number {
    return this.positiveMultiplier(1 + this.bonus('monster', 'time'));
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
    return this.scaledBonus(upgradeId, type);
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

  private positiveMultiplier(value: number): number {
    return Number.isFinite(value) ? Math.max(0.05, value) : 1;
  }

  /** Lit le total centralisé, ou le calcule localement si le service n'est pas branché. */
  private bonus(unlockId: string, type: string): number {
    if (this.unlockUpgrades) return this.unlockUpgrades.getBonus(unlockId, type);
    return this.scaledBonus(unlockId, type);
  }

  private scaledBonus(unlockId: string, type: string): number {
    return this.items.reduce((total, item) => total + this.itemBonus(item, unlockId, type), 0);
  }

  private itemBonus(item: EssenceShopItem, unlockId: string, type: string): number {
    return item.unlockUpgrades.reduce((total, entry) => {
      if (!entry.upgrade.matches(unlockId, type)) return total;
      return total + scaledUpgradeTotal(entry, item.level);
    }, 0);
  }

  private activeUpgrades(): UnlockUpgrade[] {
    const upgrades: UnlockUpgrade[] = [];
    this.items.forEach((item) => {
      item.unlockUpgrades.forEach((entry) => {
        const value = scaledUpgradeTotal(entry, item.level);
        if (value !== 0) upgrades.push(entry.upgrade.withValue(value));
      });
    });
    return upgrades;
  }
}
