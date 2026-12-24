import { create } from 'zustand';
import type { EquipmentDelta, EquipmentCategoryCount } from '../types';
import { DEMO_LIVE_FEED, type LiveFeed, type LiveFeedUpdate } from '../data/liveFeed';

export type LiveMode = 'demo' | 'remote';
export type LiveStatus = 'idle' | 'live' | 'complete' | 'connecting' | 'error';

export interface LiveLogEntry {
  id: string;
  title: string;
  summary: string;
  at: string;
  ingestedAt: string;
  origin: 'demo' | 'remote';
  deltas: EquipmentDelta[];
}

export interface LiveFormationOverride {
  readiness?: string;
  liveNote?: string;
}

interface LiveState {
  enabled: boolean;
  mode: LiveMode;
  status: LiveStatus;
  appliedIds: string[];
  appliedCount: number;
  demoCursor: number;
  totalDemo: number;
  feedTitle: string;
  sourceLabel: string;
  intervalMs: number;
  lastSyncAt: string | null;
  lastError: string | null;
  lastUpdateId: string | null;
  remoteUrl: string;
  remoteRevision: string | null;
  lastHttpStatus: number | null;
  pollCount: number;
  log: LiveLogEntry[];
  equipmentDeltas: EquipmentDelta[];
  formationUpdates: Record<string, LiveFormationOverride>;

  setMode: (mode: LiveMode) => void;
  setRemoteUrl: (url: string) => void;
  setEnabled: (enabled: boolean) => void;
  setStatus: (status: LiveStatus) => void;
  setLiveError: (message: string) => void;
  markDemoComplete: () => void;
  applyNextDemo: () => boolean;
  applyUpdate: (update: LiveFeedUpdate, origin: 'demo' | 'remote') => boolean;
  ingestRemoteFeed: (feed: LiveFeed, httpStatus: number, revision: string | null) => number;
  markRemotePoll: (httpStatus: number, revision: string | null) => void;
  resetLive: () => void;
}

const INITIAL = {
  enabled: false,
  mode: 'demo' as LiveMode,
  status: 'idle' as LiveStatus,
  appliedIds: [] as string[],
  appliedCount: 0,
  demoCursor: 0,
  totalDemo: DEMO_LIVE_FEED.updates.length,
  feedTitle: DEMO_LIVE_FEED.title,
  sourceLabel: DEMO_LIVE_FEED.sourceLabel,
  intervalMs: DEMO_LIVE_FEED.intervalMs,
  lastSyncAt: null as string | null,
  lastError: null as string | null,
  lastUpdateId: null as string | null,
  remoteUrl: '',
  remoteRevision: null as string | null,
  lastHttpStatus: null as number | null,
  pollCount: 0,
  log: [] as LiveLogEntry[],
  equipmentDeltas: [] as EquipmentDelta[],
  formationUpdates: {} as Record<string, LiveFormationOverride>,
};

function mergeUpdate(
  state: LiveState,
  update: LiveFeedUpdate,
  origin: 'demo' | 'remote',
  ingestedAt: string,
): Partial<LiveState> {
  if (state.appliedIds.includes(update.id)) return {};
  const nextDeltas = [...state.equipmentDeltas, ...(update.equipmentDeltas ?? [])];
  const nextFormation = { ...state.formationUpdates };
  for (const patch of update.formationUpdates ?? []) {
    nextFormation[patch.formationId] = {
      ...nextFormation[patch.formationId],
      ...(patch.readiness ? { readiness: patch.readiness } : {}),
      ...(patch.liveNote ? { liveNote: patch.liveNote } : {}),
    };
  }
  const entry: LiveLogEntry = {
    id: update.id,
    title: update.title,
    summary: update.summary,
    at: update.at,
    ingestedAt,
    origin,
    deltas: update.equipmentDeltas ?? [],
  };
  return {
    appliedIds: [...state.appliedIds, update.id],
    appliedCount: state.appliedCount + 1,
    lastSyncAt: ingestedAt,
    lastUpdateId: update.id,
    equipmentDeltas: nextDeltas,
    formationUpdates: nextFormation,
    log: [entry, ...state.log].slice(0, 40),
  };
}

export const useLiveStore = create<LiveState>((set, get) => ({
  ...INITIAL,

  setMode: (mode) => {
    if (get().mode === mode) return;
    set({ ...INITIAL, mode, remoteUrl: get().remoteUrl });
  },

  setRemoteUrl: (url) => set({ remoteUrl: url.trim() }),

  setEnabled: (enabled) => {
    const { mode, status } = get();
    if (enabled) {
      set({
        enabled: true,
        lastError: null,
        status: mode === 'demo' ? (status === 'complete' ? 'complete' : 'live') : 'connecting',
      });
    } else {
      set({ enabled: false, status: status === 'error' ? 'idle' : status === 'complete' ? 'complete' : 'idle', lastError: null });
    }
  },

  setStatus: (status) => set({ status }),
  setLiveError: (message) => set({ status: 'error', lastError: message }),
  markDemoComplete: () => set({ enabled: false, status: 'complete' }),

  applyUpdate: (update, origin) => {
    const state = get();
    if (state.appliedIds.includes(update.id)) return false;
    const ingestedAt = new Date().toISOString();
    set(mergeUpdate(state, update, origin, ingestedAt));
    return true;
  },

  applyNextDemo: () => {
    const state = get();
    const update = DEMO_LIVE_FEED.updates[state.demoCursor];
    if (!update) return false;
    const ingestedAt = new Date().toISOString();
    const patch = mergeUpdate(state, update, 'demo', ingestedAt);
    set({ ...patch, demoCursor: state.demoCursor + 1 });
    return true;
  },

  ingestRemoteFeed: (feed, httpStatus, revision) => {
    const state = get();
    let next: LiveState = {
      ...state,
      feedTitle: feed.title,
      sourceLabel: feed.sourceLabel,
      intervalMs: feed.intervalMs,
      lastHttpStatus: httpStatus,
      pollCount: state.pollCount + 1,
      remoteRevision: revision ?? feed.generatedAt,
      lastError: null,
      lastSyncAt: new Date().toISOString(),
      status: state.enabled || state.appliedCount > 0 ? 'live' : 'idle',
    };
    let added = 0;
    for (const update of feed.updates) {
      if (next.appliedIds.includes(update.id)) continue;
      next = { ...next, ...mergeUpdate(next, update, 'remote', new Date().toISOString()) };
      added += 1;
    }
    set(next);
    return added;
  },

  markRemotePoll: (httpStatus, revision) =>
    set((state) => ({
      lastHttpStatus: httpStatus,
      pollCount: state.pollCount + 1,
      lastError: null,
      remoteRevision: revision ?? state.remoteRevision,
      lastSyncAt: new Date().toISOString(),
      status: state.status === 'connecting' ? 'live' : state.status,
    })),

  resetLive: () =>
    set({
      ...INITIAL,
      mode: get().mode,
      remoteUrl: get().remoteUrl,
    }),
}));

/** 给日志/UI 展示用的数据类型标签。 */
export function deltaTargetLabel(delta: EquipmentDelta): string {
  if (delta.modelId) return `坦克型号 ${delta.modelId}`;
  if (delta.categoryId) return categoryLabel(delta.categoryId);
  return '装备';
}

function categoryLabel(id: NonNullable<EquipmentDelta['categoryId']>): string {
  const labels: Record<EquipmentCategoryCount['id'], string> = {
    ifv: '步兵战车',
    apc: '装甲输送车',
    artillery: '身管火炮',
    mlrs: '多管火箭炮',
    airDefense: '防空系统',
  };
  return labels[id];
}
