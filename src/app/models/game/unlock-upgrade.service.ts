import { Injectable } from '@angular/core';
import { ShopItem } from '../shop-item';
import { UnlockUpgrade, UnlockUpgradeQuery } from '../unlocks/unlock-upgrade';

export interface UnlockUpgradeSource {
  id: string;
  activeUpgrades(): readonly UnlockUpgrade[];
}

@Injectable({ providedIn: 'root' })
export class UnlockUpgradeService {
  private shopItems: ShopItem[] = [];
  private sources: UnlockUpgradeSource[] = [];
  /** Sources déjà en train de répondre, pour ne pas les rappeler. */
  private excluded = new Set<string>();
  /** Bonus temporaires lancés par activate(), jusqu'à leur fin. */
  private timed: { upgrade: UnlockUpgrade; endsAt: number }[] = [];

  setShopItems(items: ShopItem[]): void {
    this.shopItems = items;
  }

  register(source: UnlockUpgradeSource): void {
    if (this.sources.some((entry) => entry.id === source.id)) return;
    this.sources.push(source);
  }

  /**
   * Démarre un bonus temporaire. Permanent et while-combo ne passent pas par ici :
   * ils restent publiés par leur source.
   */
  activate(upgrade: UnlockUpgrade, now = Date.now()): void {
    if (upgrade.duration !== 'temporary' || (upgrade.seconds ?? 0) <= 0) return;
    this.timed.push({ upgrade, endsAt: now + (upgrade.seconds ?? 0) * 1000 });
  }

  getBonus(unlockId: string, type: string, query?: UnlockUpgradeQuery): number {
    return this.sum((upgrade) => this.accepts(upgrade, query) && upgrade.matches(unlockId, type), query);
  }

  /** Somme des bonus actifs d'un type, filtrés par identifiant. */
  sumBonusByType(
    type: string,
    acceptUnlockId: (unlockId: string) => boolean,
    query?: UnlockUpgradeQuery
  ): number {
    return this.sum(
      (upgrade) => this.accepts(upgrade, query) && upgrade.type === type && acceptUnlockId(upgrade.unlockId),
      query
    );
  }

  getMultiplier(unlockId: string, type: string, minimum = 0.05): number {
    return Math.max(minimum, 1 + this.getBonus(unlockId, type));
  }

  private accepts(upgrade: UnlockUpgrade, query?: UnlockUpgradeQuery): boolean {
    return query?.duration == null || upgrade.duration === query.duration;
  }

  private sum(matches: (upgrade: UnlockUpgrade) => boolean, query?: UnlockUpgradeQuery): number {
    const now = query?.now ?? Date.now();
    const shop = this.shopItems.reduce((total, item) => {
      const upgrade = item.unlockUpgrade;
      if (!item.bought || upgrade == null || upgrade.duration !== 'permanent' || !matches(upgrade)) return total;
      return total + upgrade.value;
    }, 0);
    const timed = this.activeTimed(now).reduce((total, upgrade) => {
      return matches(upgrade) ? total + upgrade.value : total;
    }, shop);
    return this.sources.reduce((total, source) => {
      if (source.id === query?.exceptSourceId || this.excluded.has(source.id)) return total;
      this.excluded.add(source.id);
      try {
        return source.activeUpgrades().reduce((sourceTotal, upgrade) => {
          if (upgrade.duration === 'on-click' || !matches(upgrade)) return sourceTotal;
          return sourceTotal + upgrade.value;
        }, total);
      } finally {
        this.excluded.delete(source.id);
      }
    }, timed);
  }

  private activeTimed(now: number): UnlockUpgrade[] {
    this.timed = this.timed.filter((entry) => entry.endsAt > now);
    return this.timed.map((entry) => entry.upgrade);
  }
}
