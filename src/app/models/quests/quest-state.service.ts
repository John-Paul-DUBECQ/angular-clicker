import { Injectable } from '@angular/core';
import { formatNumberValue } from '../../pipes/format-number.pipe';
import { RewardService } from '../reward';
import {
  DISHES_COOKED_COUNTER,
  MUSIC_SECONDS_COUNTER,
  UnlockContext,
  VESSELS_CLICKED_COUNTER,
  musicSecondsCounter,
} from '../unlocks/unlock-method';
import { LIST_QUEST } from './list-quest';
import { QuestDefinition, QuestSaveData, QuestView } from './quest.model';

@Injectable({ providedIn: 'root' })
export class QuestStateService {
  private claimedIds = new Set<string>();
  private baselines: Record<string, Record<string, number>> = {};
  private dishesCooked = 0;
  private vesselsClicked = 0;
  private musicSeconds = 0;
  private musicSecondsBySong: Record<string, number> = {};

  constructor(private rewards: RewardService) {}

  getCounter(counterId: string): number {
    if (counterId === DISHES_COOKED_COUNTER) return this.dishesCooked;
    if (counterId === VESSELS_CLICKED_COUNTER) return this.vesselsClicked;
    if (counterId === MUSIC_SECONDS_COUNTER) return this.musicSeconds;
    if (counterId.startsWith(`${MUSIC_SECONDS_COUNTER}:`)) {
      return this.musicSecondsBySong[counterId.slice(MUSIC_SECONDS_COUNTER.length + 1)] ?? 0;
    }
    return 0;
  }

  isClaimed(questId: string): boolean {
    return this.claimedIds.has(questId);
  }

  recordDish(): void {
    this.dishesCooked += 1;
  }

  recordVesselClick(): void {
    this.vesselsClicked += 1;
  }

  addMusicSeconds(songId: string, seconds: number): void {
    if (seconds <= 0) return;
    this.musicSeconds += seconds;
    this.musicSecondsBySong[songId] = (this.musicSecondsBySong[songId] ?? 0) + seconds;
  }

  getView(context: UnlockContext): QuestView[] {
    const views = LIST_QUEST
      .filter((quest) => this.isVisible(quest, context))
      .map((quest) => this.toView(quest, context));
    const pinnedId = views.find((quest) => quest.main && !quest.claimed)?.id;
    const ordered = views.map((quest) => ({ ...quest, pinned: quest.id === pinnedId }));
    ordered.sort((left, right) => this.rank(left) - this.rank(right));
    return ordered;
  }

  claim(questId: string, context: UnlockContext): boolean {
    const quest = LIST_QUEST.find((entry) => entry.id === questId);
    if (!quest || this.claimedIds.has(questId) || !this.isVisible(quest, context)) return false;
    if (!this.objectivesMet(quest, context)) return false;
    this.rewards.grant(quest.reward);
    this.claimedIds.add(questId);
    return true;
  }

  getSaveData(): QuestSaveData {
    return {
      claimedIds: [...this.claimedIds],
      baselines: Object.fromEntries(
        Object.entries(this.baselines).map(([questId, counters]) => [questId, { ...counters }])
      ),
      dishesCooked: this.dishesCooked,
      vesselsClicked: this.vesselsClicked,
      musicSeconds: this.musicSeconds,
      musicSecondsBySong: { ...this.musicSecondsBySong },
    };
  }

  setSaveData(data?: QuestSaveData): void {
    this.claimedIds = new Set(
      (data?.claimedIds ?? []).filter((id) => LIST_QUEST.some((quest) => quest.id === id))
    );
    this.baselines = {};
    Object.entries(data?.baselines ?? {}).forEach(([questId, counters]) => {
      if (!LIST_QUEST.some((quest) => quest.id === questId) || !counters) return;
      const saved: Record<string, number> = {};
      Object.entries(counters).forEach(([counterId, value]) => {
        if (Number.isFinite(value)) saved[counterId] = value;
      });
      this.baselines[questId] = saved;
    });
    this.dishesCooked = Math.max(0, data?.dishesCooked ?? 0);
    this.vesselsClicked = Math.max(0, data?.vesselsClicked ?? 0);
    this.musicSeconds = Math.max(0, data?.musicSeconds ?? 0);
    this.musicSecondsBySong = {};
    Object.entries(data?.musicSecondsBySong ?? {}).forEach(([songId, value]) => {
      if (Number.isFinite(value) && value > 0) this.musicSecondsBySong[songId] = value;
    });
  }

  private isVisible(quest: QuestDefinition, context: UnlockContext): boolean {
    return quest.unlockMethod?.isUnlocked(context) ?? true;
  }

  private objectivesMet(quest: QuestDefinition, context: UnlockContext): boolean {
    return quest.objectives.isUnlocked(this.withBaselines(quest, context));
  }

  private toView(quest: QuestDefinition, context: UnlockContext): QuestView {
    const progressContext = this.withBaselines(quest, context);
    const claimable = !this.claimedIds.has(quest.id) && quest.objectives.isUnlocked(progressContext);
    return {
      id: quest.id,
      name: quest.name,
      description: quest.description,
      main: quest.main === true,
      pinned: false,
      objectives: quest.objectives.getProgress(progressContext).map((objective) => ({
        description: objective.description,
        current: objective.current,
        target: objective.target,
        currentLabel: this.formatAmount(objective.counterId, objective.current),
        targetLabel: this.formatAmount(objective.counterId, objective.target),
      })),
      rewardLabel: this.rewardLabel(quest),
      claimable,
      claimed: this.claimedIds.has(quest.id),
    };
  }

  /** Photographie les compteurs `since-start` la première fois que la quête est visible. */
  private withBaselines(quest: QuestDefinition, context: UnlockContext): UnlockContext {
    const counterIds = quest.objectives.getSinceStartCounterIds();
    if (counterIds.length === 0) return context;
    const saved = this.baselines[quest.id] ?? {};
    let changed = false;
    counterIds.forEach((counterId) => {
      if (Object.prototype.hasOwnProperty.call(saved, counterId)) return;
      saved[counterId] = context.getCounter?.(counterId) ?? 0;
      changed = true;
    });
    if (changed || !this.baselines[quest.id]) this.baselines[quest.id] = saved;
    return { ...context, counterBaselines: saved };
  }

  private rewardLabel(quest: QuestDefinition): string {
    const parts: string[] = [];
    const fixedGold = quest.reward.goldMode === 'production' ? 0 : (quest.reward.gold ?? 0);
    const gold = fixedGold + (quest.reward.clicks ?? 0);
    if (quest.reward.goldMode === 'production' && quest.reward.gold) {
      parts.push(`${formatNumberValue(quest.reward.gold, 0)} s de production`);
    }
    if (gold) parts.push(`${formatNumberValue(gold, 0)} or`);
    if (quest.reward.essence) parts.push(`${formatNumberValue(quest.reward.essence, 0)} essence`);
    if (quest.reward.luck) parts.push(`${formatNumberValue(quest.reward.luck, 0)} chance`);
    if (quest.reward.respect) parts.push(`${formatNumberValue(quest.reward.respect, 0)} respect`);
    quest.reward.resources?.forEach((entry) => {
      parts.push(`${formatNumberValue(entry.amount, 0)} ${entry.resourceId === 'ticket' ? 'ticket(s)' : entry.resourceId}`);
    });
    return parts.join(', ') || 'Aucune';
  }

  private formatAmount(counterId: string | undefined, value: number): string {
    if (counterId === MUSIC_SECONDS_COUNTER || counterId === musicSecondsCounter('cristal')
      || counterId?.startsWith(`${MUSIC_SECONDS_COUNTER}:`)) {
      const minutes = value / 60;
      return minutes.toLocaleString('fr-FR', { maximumFractionDigits: minutes >= 10 ? 0 : 1 });
    }
    return formatNumberValue(value, 0);
  }

  private rank(quest: QuestView): number {
    if (quest.pinned) return 0;
    if (quest.claimable) return 1;
    if (!quest.claimed) return 2;
    return 3;
  }
}
