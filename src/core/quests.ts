export type QuestObjective = 'visit_desert' | 'open_chest' | 'defeat_boss';

export interface QuestState {
  id: QuestObjective;
  title: string;
  description: string;
  objective: QuestObjective;
  current: number;
  target: number;
  completed: boolean;
}

export interface QuestTrackerState {
  quests: QuestState[];
  activeId: QuestObjective | null;
}

const DEFINITIONS: readonly Omit<QuestState, 'current' | 'completed'>[] = [
  { id: 'visit_desert', title: 'Dấu chân sa mạc', description: 'Đến sa mạc phía tây', objective: 'visit_desert', target: 1 },
  { id: 'open_chest', title: 'Rương cổ', description: 'Mở rương kho báu trong sa mạc', objective: 'open_chest', target: 1 },
  { id: 'defeat_boss', title: 'Người bảo vệ cổ', description: 'Đánh bại Ancient Guardian', objective: 'defeat_boss', target: 1 },
];

export function createQuestTracker(): QuestTrackerState {
  const quests = DEFINITIONS.map((q) => ({ ...q, current: 0, completed: false }));
  return { quests, activeId: quests[0]?.id ?? null };
}

export function updateQuestTracker(tracker: QuestTrackerState, objective: QuestObjective): boolean {
  const quest = tracker.quests.find((q) => q.id === objective);
  if (!quest || quest.completed || tracker.activeId !== objective) return false;
  quest.current = quest.target;
  quest.completed = true;
  tracker.activeId = tracker.quests.find((q) => !q.completed)?.id ?? null;
  return true;
}
