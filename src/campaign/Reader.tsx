import { useMemo } from 'react';
import { makeCities } from './cities';
import type { Entry } from '../history/portals';
import CityHistory from '../history/CityHistory';
import { useState, useEffect, useRef } from 'react';
import { LibraryBig, Download, ChevronLeft, ChevronRight, Play, Pause, ArrowUpRight } from 'lucide-react';
import { CampaignModal } from '../components/CampaignModal';
import { BrandMark } from '../components/BrandMark';
import { useSandboxStore } from '../store/useSandboxStore';
import { type Book, bookmark, pageOf } from './session';
import { chapterEvents, factionsOf, sideOf } from './model';
import { references } from './hundredDays';
import { exportPackage } from './archive';
import { WorldMap } from './WorldMap';
import { ScenarioPanel } from './ScenarioPanel';

export default function Reader({ book }: { book: Book }) {
  const { pack, id } = book;
  const [index, go] = useState(() => pageOf(book));
  const [playing, play] = useState(false);
  const [city, setCity] = useState<Entry>();
  const scenes = useMemo(() => makeCities(pack), [pack]);
  const enter = (entry: Entry) => {
    if (!city) history.pushState({ atlasReader: id }, '');
    setCity(entry);
  };
  useEffect(() => {
    const back = () => setCity(undefined);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const [speed, setSpeed] = useState(1);
  const [layers, setLayers] = useState([true, true, true]);
  const [unsaved, setUnsaved] = useState(book.temporary);
  const library = useSandboxStore((s) => s.activeModal?.type === 'campaign');
  const brief = useRef<HTMLElement>(null);
  const nav = useRef<HTMLElement>(null);
  const count = pack.snapshots.length;
  const current = pack.snapshots[index];

  useEffect(() => {
    const initial = document.title;
    document.title = pack.title + ' · 寰宇沙盘';
    return () => {
      document.title = initial;
    };
  }, [pack]);
  useEffect(() => {
    if (brief.current) brief.current.scrollTop = 0;
    nav.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (book.temporary) return;
    try {
      localStorage.setItem(bookmark(id), String(index));
    } catch {
      setUnsaved(true);
    }
  }, [id, index, book.temporary]);
  useEffect(() => {
    if (!playing || library || city) return;
    if (index >= count - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => go((i) => i + 1), 4200 / speed);
    return () => clearTimeout(timer);
  }, [index, playing, count, speed, library, city]);
  const seek = (i: number) => {
    go(Math.min(count - 1, Math.max(0, i)));
    play(false);
  };
  function toggle() {
    if (count < 2) return;
    if (index === count - 1) go(0);
    play(!playing);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (library || city || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing)
        return;
      if ((e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')) return;
      if (e.key === 'ArrowLeft') seek(index - 1);
      else if (e.key === 'ArrowRight') seek(index + 1);
      else if (e.code === 'Space' && !(e.target as HTMLElement)?.closest('button,select,a')) toggle();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const historic = id === 'waterloo';
  const scenario = book.document?.schema === 'atlas-scenario-v1';
  return (
    <div className="reader">
      <header className="atlas-top">
        <BrandMark />
        <h1>寰宇沙盘</h1>
        <span>{pack.title}</span>
        <button className="btn btn--ghost" aria-label="导出战役包" onClick={() => exportPackage(book.document ?? pack)}>
          <Download size={16} />
          <span>导出战役包</span>
        </button>
        <button
          className="btn atlas-gold"
          onClick={() => {
            play(false);
            useSandboxStore.getState().openCampaign();
          }}
        >
          <LibraryBig size={16} />
          战役库
        </button>
      </header>
      <main className="reader-body">
        <WorldMap
          inCity={!!city}
          targets={scenes}
          enter={enter}
          pack={pack}
          stage={current}
          places={layers[0]}
          units={layers[1]}
          zones={layers[2]}
        />
        <aside ref={brief} className="reader-brief">
          <div className={'atlas-cover ' + (historic ? 'waterloo' : 'custom-cover')}>
            <small>{scenario ? '假设情景　/　原始记录回放' : historic ? '02　/　西欧' : '战役回放　/　示意数据'}</small>
            <strong>{pack.title}</strong>
            {pack.subtitle && <span>{pack.subtitle}</span>}
          </div>
          {unsaved && <p className="save-warning" role="alert">临时浏览，无法保存战役或进度。请导出备份。</p>}
          <ScenarioPanel book={book} index={index} />
          {scenes.length > 0 && (
            <label className="reader-city">
              城市沙盘
              <select
                aria-label="进入城市沙盘"
                value=""
                onChange={(e) => enter({ id: e.target.value, date: current.date })}
              >
                <option value="" disabled>
                  选择地点 · {scenes.length}
                </option>
                {scenes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.frames.length} 帧
                  </option>
                ))}
              </select>
            </label>
          )}
          <article aria-live="polite">
            <time>
              {current.date}　　 {index + 1} / {count}
            </time>
            <h2>{current.phase}</h2>
            {chapterEvents(pack.snapshots, index).map((e, i) => (
              <section key={i}>
                <b>{e.date && e.date + '　'}{e.title}</b>
                <p>{e.summary}</p>
              </section>
            ))}
            <div className="reader-layers">
              {['地点', '部队', '区域与界线'].map((s, i) => (
                <button
                  key={s}
                  className="btn btn--ghost"
                  aria-pressed={layers[i]}
                  onClick={() => setLayers((list) => list.map((v, k) => (i === k ? !v : v)))}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="reader-factions">
              {factionsOf(pack).map((f) => (
                <span key={f.id}>
                  <i style={{ background: f.color }} />
                  {f.name}
                </span>
              ))}
            </div>
            {current.units.map((u, i) => (
              <p key={i}>
                {u.name}　{sideOf(pack, u.side).name}　{u.strength}
              </p>
            ))}
            {current.strongpoints.map((p, i) => (
              <p className="reader-place" key={i}>
                {p.name}　{p.status}
              </p>
            ))}
            {pack.note && <p className="reader-note">{pack.note}</p>}
            {historic &&
              references.map(([name, url]) => (
                <a href={url} key={url} target="_blank" rel="noreferrer">
                  {name}
                  <ArrowUpRight size={13} />
                </a>
              ))}
          </article>
        </aside>
      </main>
      <footer className="reader-timeline">
        <div>
          <button
            className="icon-btn"
            aria-label="上一阶段"
            disabled={!index}
            onClick={() => seek(index - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            className="icon-btn atlas-gold"
            aria-label={playing ? '暂停' : '播放'}
            disabled={count === 1}
            onClick={toggle}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            className="icon-btn"
            aria-label="下一阶段"
            disabled={index === count - 1}
            onClick={() => seek(index + 1)}
          >
            <ChevronRight size={17} />
          </button>
          <button
            className="btn btn--ghost"
            aria-label="切换速度"
            onClick={() => setSpeed(speed === 4 ? 0.5 : speed * 2)}
          >
            {speed}×
          </button>
        </div>
        <nav ref={nav} aria-label="战役时间轴">
          {pack.snapshots.map((s, i) => (
            <button key={i} title={s.phase} aria-pressed={index === i} onClick={() => seek(i)}>
              <time>{s.date}</time>
              {s.phase}
            </button>
          ))}
        </nav>
      </footer>
      {city && (
        <CityHistory
          key={city.id}
          entry={city}
          list={scenes}
          exit={() => {
            if (history.state?.atlasReader === id) history.back();
            else setCity(undefined);
          }}
          change={enter}
        />
      )}
      {library && <CampaignModal />}
    </div>
  );
}
