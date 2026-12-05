import { Injector } from '@angular/core';
import { RESPECT_CREDIT, RewardService } from './reward';
import { ResourcesService } from './game/resources.service';

describe('RewardService', () => {
  let rewards: RewardService;
  let resources: ResourcesService;

  beforeEach(() => {
    resources = new ResourcesService();
    rewards = new RewardService(resources);
  });

  it('crédite l\'or qu\'il vienne de gold ou de clicks, puis l\'essence et les ressources', () => {
    rewards.grant({
      clicks: 40,
      gold: 10,
      essence: 3,
      resources: [{ resourceId: 'ticket', amount: 2 }],
    });

    expect(resources.getClicks()).toBe(50);
    expect(resources.getMonsterEssence()).toBe(3);
    expect(resources.getResourceAmount('ticket')).toBe(2);
  });

  it('crédite la chance à part de l\'or, même quand gold et clicks sont tous les deux présents', () => {
    rewards.grant({ clicks: 40, gold: 10, luck: 3 });

    expect(resources.getClicks()).toBe(50);
    expect(resources.getBonusLuck()).toBe(3);
    expect(resources.getMonsterEssence()).toBe(0);
  });

  it('convertit les secondes de production en or au moment du gain', () => {
    const workers = { getBaseProductionPerSecond: () => 8 };
    const granting = new RewardService(resources, undefined, workers as never);

    granting.grant({ gold: 10, goldMode: 'production', clicks: 3 });

    expect(resources.getClicks()).toBe(83);
  });

  it('crédite le respect des primes', () => {
    let respect = 0;
    const injector = {
      get: (token: unknown) => token === RESPECT_CREDIT ? { addRespect: (amount: number) => { respect += amount; } } : null,
    } as Injector;
    const granting = new RewardService(resources, injector);

    granting.grant({ respect: 12, gold: 4 });

    expect(respect).toBe(12);
    expect(resources.getClicks()).toBe(4);
  });

  it('regroupe les toasts pendant un rattrapage', () => {
    const shown: string[] = [];
    rewards.reward$.subscribe((reward) => shown.push(reward.title ?? ''));

    rewards.beginBatch();
    rewards.grant({ gold: 5 }, { notify: true, title: 'Monstre' });
    rewards.grant({ essence: 2, resources: [{ resourceId: 'food', amount: 1 }] }, { notify: true });
    expect(shown.length).toBe(0);

    rewards.endBatch();
    expect(shown).toEqual(['Gains en arrière-plan']);
    expect(resources.getClicks()).toBe(5);
    expect(resources.getMonsterEssence()).toBe(2);
    expect(resources.getResourceAmount('food')).toBe(1);
  });
});
