import { UnlockContext, UnlockMethod } from './unlock-method';

describe('UnlockMethod', () => {
  const context: UnlockContext = {
    clicks: 100,
    totalManualClicks: 20,
    getWorkerLevel: (workerIndex) => workerIndex === 2 ? 10 : null,
    getShopItemBought: (ref) => ref === 'training',
    getEssenceShopItemLevel: (itemId) => itemId === 'bait' ? 2 : 0,
    getHouseLevel: (houseId) => houseId === 'mine' ? 3 : 0,
    getPowerBought: (powerId) => powerId === 'fire',
    getPlannedCombatWins: (combatId) => combatId === 'first-combat' ? 1 : 0,
    getRespect: () => 40,
  };

  it('évalue les moyens d’unlock principaux', () => {
    expect(UnlockMethod.workerLevel(2, 10).isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.minClicks(101).isUnlocked(context)).toBeFalse();
    expect(UnlockMethod.shopItemBought('training').isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.essenceShopLevel('bait', 2).isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.houseLevel('mine', 4).isUnlocked(context)).toBeFalse();
    expect(UnlockMethod.powerBought('fire').isUnlocked(context)).toBeTrue();
  });

  it('combine les conditions avec all et any', () => {
    const workerAndShop = UnlockMethod.all(
      UnlockMethod.workerLevel(2, 10),
      UnlockMethod.shopItemBought('training')
    );
    expect(workerAndShop.isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.any(UnlockMethod.minClicks(101), UnlockMethod.houseLevel('mine', 3))
      .isUnlocked(context)).toBeTrue();
  });

  it('débloque un combat après sa victoire précédente', () => {
    expect(UnlockMethod.plannedCombatCompleted('first-combat').isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.plannedCombatCompleted('first-combat', 2).isUnlocked(context)).toBeFalse();
    expect(UnlockMethod.plannedCombatCompleted('unknown-combat').isUnlocked(context)).toBeFalse();
    expect(UnlockMethod.minRespect(40).isUnlocked(context)).toBeTrue();
    expect(UnlockMethod.minRespect(41).isUnlocked(context)).toBeFalse();
  });

  it('conserve le niveau worker pour les paliers affiches', () => {
    const method = UnlockMethod.all(
      UnlockMethod.shopItemBought('training'),
      UnlockMethod.workerLevel(2, 10)
    );

    expect(method.getWorkerLevelRequirement(2)).toBe(10);
    expect(method.getWorkerLevelRequirement(1)).toBeUndefined();
  });

  it('distingue un total de profil et un compteur qui part de zéro', () => {
    const totals: Record<string, number> = { 'monster-kills': 12 };
    const profile: UnlockContext = {
      ...context,
      getCounter: (counterId) => totals[counterId] ?? 0,
    };
    const fresh: UnlockContext = {
      ...profile,
      counterBaselines: { 'monster-kills': 12 },
    };

    expect(UnlockMethod.monsterKills(10).isUnlocked(profile)).toBeTrue();
    expect(UnlockMethod.monsterKills(10).getProgress(profile)[0].current).toBe(12);
    expect(UnlockMethod.monsterKills(5, 'since-start').isUnlocked(profile)).toBeFalse();
    totals['monster-kills'] = 16;
    expect(UnlockMethod.monsterKills(5, 'since-start').isUnlocked(fresh)).toBeFalse();
    totals['monster-kills'] = 17;
    expect(UnlockMethod.monsterKills(5, 'since-start').isUnlocked(fresh)).toBeTrue();
    expect(UnlockMethod.monsterKills(5, 'since-start').getProgress(fresh)[0].current).toBe(5);
  });

  it('réunit plusieurs conditions', () => {
    const combined = UnlockMethod.all(
      UnlockMethod.monsterKills(1),
      UnlockMethod.workerLevel(2, 10, 'Mineur 10')
    );
    const profile: UnlockContext = {
      ...context,
      getCounter: () => 1,
    };

    expect(combined.isUnlocked(profile)).toBeTrue();
    expect(combined.getProgress(profile).length).toBe(2);
    expect(combined.getSinceStartCounterIds()).toEqual([]);
  });
});
