import { TestBed } from '@angular/core/testing';
import { ResourcesService } from '../game/resources.service';
import { UnlockContext } from '../unlocks/unlock-method';
import { QuestStateService } from './quest-state.service';

describe('QuestStateService', () => {
  let quests: QuestStateService;
  let resources: ResourcesService;

  function context(levels: Record<number, number> = {}, kills = 0): UnlockContext {
    return {
      clicks: 0,
      getWorkerLevel: (workerIndex) => levels[workerIndex] ?? null,
      getCounter: (counterId) => counterId === 'monster-kills' ? kills : quests.getCounter(counterId),
      getQuestCompleted: (questId) => quests.isClaimed(questId),
    };
  }

  beforeEach(() => {
    TestBed.configureTestingModule({});
    quests = TestBed.inject(QuestStateService);
    resources = TestBed.inject(ResourcesService);
  });

  it('épingle la quête principale et cache la suivante tant qu\'elle n\'est pas récupérée', () => {
    const locked = quests.getView(context());
    expect(locked[0].id).toBe('main-critical-hit');
    expect(locked[0].pinned).toBeTrue();
    expect(locked.some((quest) => quest.id === 'main-streak')).toBeFalse();

    const ready = quests.getView(context({ 2: 1 }));
    expect(ready[0].claimable).toBeTrue();
    const before = resources.getClicks();
    expect(quests.claim('main-critical-hit', context({ 2: 1 }))).toBeTrue();
    expect(resources.getClicks()).toBe(before + 500);

    const next = quests.getView(context({ 2: 1 }));
    expect(next.find((quest) => quest.pinned)?.id).toBe('main-streak');
  });

  it('fait partir une quête événementielle de zéro et garde le total du profil', () => {
    const monsterLevel = { 6: 1 };
    quests.getView(context(monsterLevel, 40));
    const drive = quests.getView(context(monsterLevel, 40)).find((quest) => quest.id === 'event-monster-drive');
    const slayer = quests.getView(context(monsterLevel, 40)).find((quest) => quest.id === 'profile-monster-slayer');

    expect(drive?.objectives[0].current).toBe(0);
    expect(slayer?.objectives[0].current).toBe(40);
    expect(quests.getView(context(monsterLevel, 55)).find((quest) => quest.id === 'event-monster-drive')?.claimable).toBeTrue();
  });
});
