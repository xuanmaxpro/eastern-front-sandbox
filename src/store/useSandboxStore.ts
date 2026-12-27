import {portalFromHash,type Entry} from '../history/portals';
import { create } from 'zustand';
import { SNAPSHOT_COUNT } from '../data';
import type { PlaybackSpeed } from '../utils/labels';
import { clampCursor, cursorToDate } from '../utils/timeline';

export type LayerKey =
  | 'zones'
  | 'frontline'
  | 'strongpoints'
  | 'deployment'
  | 'arrows'
  | 'terrain3d'
  | 'roads'
  | 'infrastructure'
  | 'formations';
export type UnitSort = 'committed' | 'remaining' | 'losses';
type ReturnState = Pick<SandboxState, 'cursor' | 'playing' | 'layers' | 'selectedStrongpointId' |
  'selectedFormationId' | 'leftPanelOpen' | 'rightPanelOpen' | 'sheetOpen'>;

export type ModalState =
  | { type: 'guide' | 'search' | 'compare' }
  | { type: 'phase' }
  | { type: 'event'; eventId: string }
  | { type: 'live' }
  | { type: 'history'; entry:Entry; origin: ReturnState }
  | { type: 'campaign' }
  | null;

export const GUIDE_STORAGE_KEY = 'eastern-front-guide-seen-v1';

export const DEFAULT_LAYERS: Record<LayerKey, boolean> = {
  zones: true,
  frontline: true,
  strongpoints: true,
  // 军队番号层默认开启时先隐藏 8 个集群兵力标签，避免符号和数字互相遮挡；需要时可随时打开。
  deployment: false,
  arrows: true,
  terrain3d: false,
  roads: true,
  infrastructure: true,
  formations: true,
};

interface SandboxState {
  /** 目标光标：驱动时间轴、标题、据点状态与图表高亮。 */
  cursor: number;
  /** 平滑后的展示光标：驱动地图几何、兵力数字与损耗率的补间。 */
  displayCursor: number;
  playing: boolean;
  speed: PlaybackSpeed;
  calendar: boolean;
  toggleCalendar: () => void;
  layers: Record<LayerKey, boolean>;
  selectedStrongpointId: string | null;
  selectedFormationId: string | null;
  activeModal: ModalState;
  welcome: boolean;
  focused: boolean;
  dismissWelcome: () => void;
  toggleFocus: () => void;
  openSearch: () => void;
  openCompare: () => void;
  navigate: (index: number, eventId?: string) => void;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  sheetOpen: boolean;
  unitSort: UnitSort;
  unitGroupsOpen: { UA: boolean; RU: boolean };

  setCursor: (value: number, options?: { pause?: boolean }) => void;
  step: (delta: -1 | 1) => void;
  jumpTo: (index: number) => void;
  togglePlay: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  toggleLayer: (key: LayerKey) => void;
  resetLayers: () => void;
  selectStrongpoint: (id: string | null) => void;
  selectFormation: (id: string | null) => void;
  openEvent: (eventId: string) => void;
  openPhase: () => void;
  openGuide: () => void;
  openLive: () => void;
  openHistory: (entry?:Entry) => void;
  openCampaign: () => void;
  closeModal: () => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  closePanels: () => void;
  setSheetOpen: (open: boolean) => void;
  setUnitSort: (sort: UnitSort) => void;
  toggleUnitGroup: (side: 'UA' | 'RU') => void;
}

function guideAlreadySeen(): boolean {
  try {
    return window.localStorage.getItem(GUIDE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberGuideSeen(): void {
  try {
    window.localStorage.setItem(GUIDE_STORAGE_KEY, '1');
  } catch {
    // 隐私模式禁用 storage 时忽略，不影响核心交互。
  }
}

export const useSandboxStore = create<SandboxState>((set, get) => ({
  cursor: 0,
  displayCursor: 0,
  playing: false,
  speed: 1,
  calendar: false,
  toggleCalendar: () => set(s => ({calendar: !s.calendar})),
  layers: { ...DEFAULT_LAYERS },
  selectedStrongpointId: null,
  selectedFormationId: null,
  activeModal: null,
  welcome: !guideAlreadySeen(),
  focused: false,
  dismissWelcome: () => {
    rememberGuideSeen();
    set({ welcome: false });
  },
  toggleFocus: () => set((state) => ({
    focused: !state.focused, leftPanelOpen: false, rightPanelOpen: false, sheetOpen: false,
  })),
  openSearch: () => set({ activeModal: { type: 'search' }, playing: false }),
  openCompare: () => set({ activeModal: { type: 'compare' }, playing: false }),
  navigate: (index, eventId) => set({
    cursor: clampCursor(index), playing: false, selectedStrongpointId: null, selectedFormationId: null,
    sheetOpen: false, leftPanelOpen: false, rightPanelOpen: false,
    activeModal: eventId ? { type: 'event', eventId } : null,
  }),
  leftPanelOpen: false,
  rightPanelOpen: false,
  sheetOpen: false,
  unitSort: 'committed',
  unitGroupsOpen: { UA: true, RU: true },

  setCursor: (value, options) => {
    const cursor = clampCursor(value);
    const pause = options?.pause ?? true;
    set((state) => ({
      cursor,
      playing: pause ? false : state.playing,
    }));
  },

  step: (delta) => {
    const current = get().cursor;
    const epsilon = 1e-4;
    const target =
      delta > 0
        ? Math.min(SNAPSHOT_COUNT - 1, Math.floor(current + epsilon) + 1)
        : Math.max(0, Math.ceil(current - epsilon) - 1);
    set({ cursor: target, playing: false });
  },

  jumpTo: (index) => {
    set({ cursor: clampCursor(index), playing: false });
  },

  togglePlay: () => {
    const { playing, cursor } = get();
    if (!playing && cursor >= SNAPSHOT_COUNT - 1 - 1e-3) {
      // 末尾再次播放：从头开始，并让 displayCursor 同步归零，避免“倒带”扫过所有节点。
      set({ cursor: 0, displayCursor: 0, playing: true });
      return;
    }
    set({ playing: !playing });
  },

  setSpeed: (speed) => set({ speed }),

  toggleLayer: (key) =>
    set((state) => ({
      layers: { ...state.layers, [key]: !state.layers[key] },
      ...(key === 'strongpoints' ? { selectedStrongpointId: null } : {}),
      ...(key === 'formations' ? { selectedFormationId: null } : {}),
    })),

  resetLayers: () => set({ layers: { ...DEFAULT_LAYERS } }),

  selectStrongpoint: (id) =>
    set((state) => ({
      selectedStrongpointId:
        id === null || state.selectedStrongpointId === id ? null : id,
      ...(id !== null ? { selectedFormationId: null } : {}),
      ...(id !== null ? { playing: false } : {}),
    })),

  selectFormation: (id) =>
    set((state) => ({
      selectedFormationId: id === null || state.selectedFormationId === id ? null : id,
      ...(id !== null ? { playing: false, selectedStrongpointId: null } : {}),
    })),

  openEvent: (eventId) => set({ activeModal: { type: 'event', eventId }, playing: false }),
  openPhase: () => set({ activeModal: { type: 'phase' }, playing: false }),
  openGuide: () => set({ activeModal: { type: 'guide' }, playing: false }),
  openLive: () => set({ activeModal: { type: 'live' }, playing: false, selectedStrongpointId: null, selectedFormationId: null }),
  openHistory: (entry = { id: 'azovstal' }) => {
    const { cursor, playing, layers, selectedStrongpointId, selectedFormationId,
      leftPanelOpen, rightPanelOpen, sheetOpen, activeModal } = get();
    const origin = activeModal?.type === 'history' ? activeModal.origin :
      { cursor, playing, layers, selectedStrongpointId, selectedFormationId, leftPanelOpen, rightPanelOpen, sheetOpen };
    const target = { ...entry, date: entry.date ?? cursorToDate(cursor) };
    if (!portalFromHash()) history.pushState({ atlasCity: true }, '', '#' + entry.id);
    else if (location.hash !== '#' + entry.id) history.replaceState(history.state, '', '#' + entry.id);
    set({ activeModal: { type: 'history', entry: target, origin }, playing: false,
      leftPanelOpen: false, rightPanelOpen: false, sheetOpen: false });
  },
  openCampaign: () => set({ activeModal: { type: 'campaign' }, playing: false, selectedStrongpointId: null, selectedFormationId: null }),

  closeModal: () => {
    const active = get().activeModal;
    if (active?.type === 'history') {
      if (portalFromHash()) {
        if (history.state?.atlasCity) history.back();
        else history.replaceState(history.state, '', location.pathname + location.search);
      }
      set({ ...active.origin, activeModal: null });
      return;
    }
    if (active?.type === 'guide') get().dismissWelcome();
    set({ activeModal: null });
  },

  toggleLeftPanel: () =>
    set((state) => ({
      leftPanelOpen: !state.leftPanelOpen,
      rightPanelOpen: false,
      ...(!state.leftPanelOpen ? { playing: false } : {}),
    })),

  toggleRightPanel: () =>
    set((state) => ({
      rightPanelOpen: !state.rightPanelOpen,
      leftPanelOpen: false,
      ...(!state.rightPanelOpen ? { playing: false } : {}),
    })),

  closePanels: () => set({ leftPanelOpen: false, rightPanelOpen: false }),

  setSheetOpen: (open) =>
    set({
      sheetOpen: open,
      leftPanelOpen: false,
      rightPanelOpen: false,
      ...(open ? { playing: false } : {}),
    }),

  setUnitSort: (sort) => set({ unitSort: sort }),

  toggleUnitGroup: (side) =>
    set((state) => ({
      unitGroupsOpen: {
        ...state.unitGroupsOpen,
        [side]: !state.unitGroupsOpen[side],
      },
    })),
}));
