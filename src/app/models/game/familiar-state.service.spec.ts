import { TestBed } from '@angular/core/testing';
import { FamiliarStateService } from './familiar-state.service';
import { ResourcesService } from './resources.service';
import { eggResourceId } from '../monsters/egg.model';

describe('FamiliarStateService', () => {
  let familiars: FamiliarStateService;
  let resources: ResourcesService;
  const unlocked = {
    clicks: 0,
    getWorkerLevel: (workerIndex: number) => workerIndex === 1 ? 400 : 0,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    familiars = TestBed.inject(FamiliarStateService);
    resources = TestBed.inject(ResourcesService);
  });

  it('hatches an egg into a familiar and levels it with the next egg', () => {
    resources.addResource(eggResourceId('monster1'), 2);
    expect(familiars.placeEgg(0, 'monster1', unlocked)).toBeTrue();
    for (let click = 0; click < 39; click += 1) {
      expect(familiars.clickEgg(0)).toBeFalse();
    }
    expect(familiars.clickEgg(0)).toBeTrue();
    expect(familiars.getLevel('monster1')).toBe(1);

    expect(familiars.placeEgg(0, 'monster1', unlocked)).toBeTrue();
    for (let click = 0; click < 39; click += 1) familiars.clickEgg(0);
    expect(familiars.clickEgg(0)).toBeTrue();
    expect(familiars.getLevel('monster1')).toBe(2);
  });

  it('deals pet damage only in the familiar biome', () => {
    familiars.setSaveData({ levels: { monster1: 2, monster4: 1 }, incubations: [], unlockedSlots: 1 });

    expect(familiars.getPetDamagePerSecond('forest')).toBe(50);
    expect(familiars.getPetDamagePerSecond('beach')).toBeCloseTo(40 * 1.03);
    expect(familiars.getPetDamagePerSecond('mine')).toBe(0);
    expect(familiars.getPlayerDamageMultiplier('forest')).toBeCloseTo(1.04);
    expect(familiars.getPlayerDamageMultiplier('beach')).toBe(1);
    familiars.setSaveData({ levels: { monster1: 2, monster3: 2 }, incubations: [], unlockedSlots: 1 });
    expect(familiars.getPetDamagePerSecond('forest')).toBeCloseTo((50 + 160) * (1 + 0.03 * 2));
    expect(familiars.getLuck()).toBe(0);
    familiars.setSaveData({ levels: { monster8: 3 }, incubations: [], unlockedSlots: 1 });
    expect(familiars.getLuck()).toBe(3);
  });

  it('keeps incubations and levels through a save', () => {
    resources.addResource(eggResourceId('monster1'), 1);
    familiars.placeEgg(0, 'monster1', unlocked);
    familiars.clickEgg(0);
    const saved = familiars.getSaveData();
    familiars.setSaveData();
    expect(familiars.getLevel('monster1')).toBe(0);
    familiars.setSaveData(saved);
    expect(familiars.getSaveData().incubations[0].clicks).toBe(1);
    expect(familiars.getSaveData().unlockedSlots).toBe(1);
  });
});