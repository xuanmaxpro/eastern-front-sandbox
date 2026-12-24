import {portalFromHash} from './history/portals';
import { lazy, Suspense, useEffect } from 'react';
import { useAtlas } from './campaign/session';
import { snapshots } from './data';
import { FORMATION_BY_ID } from './data/formations';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useLiveSyncEngine } from './hooks/useLiveSyncEngine';
import { useMediaQuery } from './hooks/useMediaQuery';
import { usePlaybackEngine } from './hooks/usePlaybackEngine';
import { useSandboxStore } from './store/useSandboxStore';
import { nearestIndexFor } from './utils/timeline';
import { EventModal } from './components/EventModal';
import { GuideModal } from './components/GuideModal';
import { LiveSyncModal } from './components/LiveSyncModal';
import { SearchModal, CompareModal } from './components/ExploreModals';
import { Header } from './components/Header';
import { LeftPanel } from './components/LeftPanel';
import { MapStage } from './components/MapStage';
import { MobileDock } from './components/MobileDock';
import { PhaseModal } from './components/PhaseModal';
import { RightPanel } from './components/RightPanel';
import { Timeline } from './components/Timeline';

const CityHistory = lazy(() => import('./history/CityHistory'));
const CampaignModal = lazy(() => import('./components/CampaignModal').then(m => ({ default: m.CampaignModal })));

const Reader = lazy(() => import('./campaign/Reader'));

export default function App() {
  const book = useAtlas(s=>s.book);
  if (book) return <Suspense fallback={<div className="map-message">正在打开战役…</div>}><Reader key={book.id} book={book} /></Suspense>;
  return <EasternFront />;
}

function EasternFront() {
  usePlaybackEngine();
  useKeyboardShortcuts();
  useLiveSyncEngine();

  useEffect(() => {
    const route = () => {
      const state = useSandboxStore.getState();
      const target=portalFromHash();
      if (target) {
        state.dismissWelcome();
        state.openHistory({id:target.id});
      } else if (state.activeModal?.type === 'history') {
        state.closeModal();
      }
    };
    route();
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);

  const isTabletOrBelow = useMediaQuery('(max-width: 1199px)');
  const activeModal = useSandboxStore((state) => state.activeModal);
  const leftPanelOpen = useSandboxStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useSandboxStore((state) => state.rightPanelOpen);
  const closePanels = useSandboxStore((state) => state.closePanels);
  const nearest = useSandboxStore((state) => nearestIndexFor(state.cursor));
  const focused = useSandboxStore((state) => state.focused);
  const isMobile = useMediaQuery('(max-width: 767px)');
  const setSheetOpen = useSandboxStore((state) => state.setSheetOpen);
  useEffect(() => {
    closePanels();
    setSheetOpen(false);
  }, [isTabletOrBelow, isMobile, closePanels, setSheetOpen]);

  useEffect(() => useSandboxStore.subscribe((s) => {
    if (s.welcome && (s.cursor !== 0 || s.playing || s.selectedStrongpointId || s.selectedFormationId || s.focused)) {
      s.dismissWelcome();
    }
  }), []);
  const selectedStrongpointId = useSandboxStore((state) => state.selectedStrongpointId);
  const selectStrongpoint = useSandboxStore((state) => state.selectStrongpoint);
  const selectedFormationId = useSandboxStore((state) => state.selectedFormationId);
  const formationsLayerOn = useSandboxStore((state) => state.layers.formations);
  const selectFormation = useSandboxStore((state) => state.selectFormation);

  // 拖动时间轴切换到某节点后，如果已选据点在该节点不存在，则自动收起据点卡片。
  useEffect(() => {
    if (!selectedStrongpointId) return;
    const stillActive = snapshots[nearest].strongpoints.some((point) => point.id === selectedStrongpointId);
    if (!stillActive) selectStrongpoint(null);
  }, [nearest, selectedStrongpointId, selectStrongpoint]);

  // 关闭番号图层或选中项失效时，自动收起番号详情。
  useEffect(() => {
    if (!selectedFormationId) return;
    if (!formationsLayerOn || !FORMATION_BY_ID.has(selectedFormationId)) selectFormation(null);
  }, [formationsLayerOn, selectedFormationId, selectFormation]);

  const scrimVisible = isTabletOrBelow && (leftPanelOpen || rightPanelOpen);

  return (
    <div className={focused ? 'app-shell is-focused' : 'app-shell'}>
      <Header />
      <main className="workspace">
        <LeftPanel />
        <MapStage />
        <RightPanel variant="desktop" />
        {scrimVisible ? (
          <button
            type="button"
            className="sidebar-scrim"
            aria-label="关闭侧栏"
            onClick={closePanels}
          />
        ) : null}
        {isMobile && !focused && <MobileDock />}
      </main>
      <Timeline />

      {activeModal?.type === 'guide' ? <GuideModal /> : null}
      {activeModal?.type === 'phase' ? <PhaseModal /> : null}
      {activeModal?.type === 'event' ? (
        <EventModal key={activeModal.eventId} eventId={activeModal.eventId} />
      ) : null}
      {activeModal?.type === 'live' ? <LiveSyncModal /> : null}
      {activeModal?.type === 'search' && <SearchModal />}
      {activeModal?.type === 'compare' && <CompareModal />}
      {activeModal?.type === 'history' && <Suspense fallback={<div className="map-message">载入城市档案…</div>}><CityHistory key={activeModal.entry.id} entry={activeModal.entry}/></Suspense>}
      {activeModal?.type === 'campaign' && (
        <Suspense fallback={<div className="modal-backdrop" role="status">正在打开战役工坊…</div>}>
          <CampaignModal />
        </Suspense>
      )}
    </div>
  );
}
