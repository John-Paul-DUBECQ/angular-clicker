import { UnlockMethod } from '../unlocks/unlock-method';
import { GameReward } from '../reward';

export type QuestReward = GameReward;

export interface QuestDefinition {
  id: string;
  name: string;
  description: string;
  /** Quête de la chaîne des nouvelles fonctionnalités. Une seule est épinglée. */
  main?: boolean;
  /** Visible une fois cette règle vraie. La chaîne principale utilise la quête précédente. */
  unlockMethod?: UnlockMethod;
  /** Une ou plusieurs conditions, via `UnlockMethod.all`. */
  objectives: UnlockMethod;
  reward: QuestReward;
}

export interface QuestObjectiveView {
  description: string;
  current: number;
  target: number;
  currentLabel: string;
  targetLabel: string;
}

export interface QuestView {
  id: string;
  name: string;
  description: string;
  main: boolean;
  pinned: boolean;
  objectives: QuestObjectiveView[];
  rewardLabel: string;
  claimable: boolean;
  claimed: boolean;
}

export interface QuestSaveData {
  claimedIds: string[];
  baselines: Record<string, Record<string, number>>;
  dishesCooked: number;
  vesselsClicked: number;
  musicSeconds: number;
  musicSecondsBySong: Record<string, number>;
}
