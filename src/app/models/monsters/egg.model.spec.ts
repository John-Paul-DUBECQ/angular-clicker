import { EGG_FARMER_LEVEL_REQUIRED, EGG_RESOURCES, EggResource, eggUnlockDefinition, FARMER_WORKER_INDEX, randomEgg } from './egg.model';
import { listMonster } from './list-monster';
import { LIST_CHEST } from './lottery.model';
import { MONSTER_WORKER_INDEX } from '../unlocks/monster-unlock';

describe('eggs', () => {
  it('builds one egg named after each monster', () => {
    expect(EGG_RESOURCES.length).toBe(listMonster.length);
    const mosh = new EggResource({ id: 'monster1', name: 'Mosh', biome: 'forest' });
    expect(mosh.id).toBe('egg-monster1');
    expect(mosh.name).toBe('Œuf de Mosh');
    expect(EGG_RESOURCES.every((egg) => egg.name === `Œuf de ${listMonster.find((monster) => monster.id === egg.monsterId)?.name}`)).toBeTrue();
  });

  it('appears as a farmer tier at level 400', () => {
    expect(eggUnlockDefinition.levelRequired).toBe(400);
  });

  it('adds monster eggs to chests only once the farmer can find them', () => {
    const common = LIST_CHEST.find((chest) => chest.id === 'common');
    const rare = LIST_CHEST.find((chest) => chest.id === 'rare');
    const epic = LIST_CHEST.find((chest) => chest.id === 'epic');
    const unlockedEgg = common?.drops.find((drop) => drop.egg === 'unlocked');
    const locked = { clicks: 0, getWorkerLevel: () => EGG_FARMER_LEVEL_REQUIRED - 1 };
    const unlocked = {
      clicks: 0,
      getWorkerLevel: (workerIndex: number) => workerIndex === FARMER_WORKER_INDEX ? EGG_FARMER_LEVEL_REQUIRED : 0,
    };

    expect(unlockedEgg?.unlockMethod?.isUnlocked(locked)).toBeFalse();
    expect(unlockedEgg?.unlockMethod?.isUnlocked(unlocked)).toBeTrue();
    expect(common?.drops.some((drop) => drop.egg === 'biome')).toBeTrue();
    expect(common?.drops.some((drop) => drop.luck === 1)).toBeTrue();
    expect(rare?.drops.some((drop) => drop.egg === 'biome' || drop.egg === 'unlocked')).toBeTrue();
    expect(rare?.drops.some((drop) => (drop.luck ?? 0) > 0)).toBeTrue();
    expect(epic?.drops.some((drop) => drop.egg === 'unlocked')).toBeTrue();
    expect(epic?.drops.some((drop) => drop.egg === 'biome')).toBeTrue();
    expect(epic?.drops.some((drop) => drop.luck === 2)).toBeTrue();
  });

  it('draws a biome egg or an unlocked monster egg', () => {
    expect(randomEgg('biome', { biome: 'beach', random: () => 0 })?.biome).toBe('beach');
    expect(randomEgg('biome', {})).toBeUndefined();

    const egg = randomEgg('unlocked', {
      context: {
        clicks: 0,
        getWorkerLevel: (workerIndex) => workerIndex === MONSTER_WORKER_INDEX ? 1 : 0,
      },
      random: () => 0,
    });
    expect(egg?.monsterId).toBe('monster1');
  });
});
