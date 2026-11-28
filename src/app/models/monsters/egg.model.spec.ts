import { EGG_FARMER_LEVEL_REQUIRED, EGG_RESOURCES, EggResource, eggResourceId, eggUnlockDefinition, FARMER_WORKER_INDEX } from './egg.model';
import { listMonster } from './list-monster';
import { LIST_CHEST } from './lottery.model';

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
    const moshEgg = common?.drops.find((drop) => drop.resourceId === eggResourceId('monster1'));
    const locked = { clicks: 0, getWorkerLevel: () => EGG_FARMER_LEVEL_REQUIRED - 1 };
    const unlocked = {
      clicks: 0,
      getWorkerLevel: (workerIndex: number) => workerIndex === FARMER_WORKER_INDEX ? EGG_FARMER_LEVEL_REQUIRED : 0,
    };

    expect(moshEgg?.unlockMethod?.isUnlocked(locked)).toBeFalse();
    expect(moshEgg?.unlockMethod?.isUnlocked(unlocked)).toBeTrue();
    expect(rare?.drops.some((drop) => drop.resourceId === eggResourceId('monster3'))).toBeTrue();
    expect(rare?.drops.some((drop) => drop.resourceId === eggResourceId('monster4'))).toBeTrue();
    expect(epic?.drops.some((drop) => drop.resourceId === eggResourceId('monster2'))).toBeTrue();
  });
});
