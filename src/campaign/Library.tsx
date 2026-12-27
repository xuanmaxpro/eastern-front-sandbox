import { useEffect, useRef, useState } from 'react';
import { installControl } from '../lab/cache';
import { ArrowUpRight, Download, Trash2 } from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';
import { useLiveStore } from '../store/useLiveStore';
import { exportPackage } from './archive';
import { type Book, bookmark, pageOf, shelf, useAtlas } from './session';
import { parseDocument } from './scenario';
import { easternChapters } from './eastern';
import { hundredDays } from './hundredDays';
import { cursorToDate } from '../utils/timeline';

function select(book: Book | null) {
  useLiveStore.getState().setEnabled(false);
  const ui = useSandboxStore.getState();
  ui.closePanels();
  ui.closeModal();
  useAtlas.setState({ book });
}
export async function openPackage(input: unknown, current = () => true) {
  const modal = useSandboxStore.getState().activeModal;
  const previous = useAtlas.getState().book;
  const book: Book = { id: crypto.randomUUID(), ...parseDocument(input) };
  try {
    await shelf((store) => store.add(book), true);
  } catch {
    book.temporary = true;
  }
  if (current() && modal === useSandboxStore.getState().activeModal && previous === useAtlas.getState().book)
    select(book);
}

export function Library() {
  const install=useRef<HTMLButtonElement>(null), manage=useRef<HTMLButtonElement>(null), cacheNote=useRef<HTMLSpanElement>(null);
  useEffect(()=>{if(install.current&&cacheNote.current&&manage.current)installControl(install.current,cacheNote.current,manage.current,true)},[]);
  const [books, setBooks] = useState<Book[]>([]);
  const [error, setError] = useState('');
  const current = useAtlas((s) => s.book);
  const day = current ? current.pack.snapshots[pageOf(current)].date : cursorToDate(useSandboxStore.getState().cursor);
  const lab = new URLSearchParams({ atlas:'1', date: day.slice(0, 10), book: current?.id ?? 'eastern' });
  useEffect(() => {
    shelf<Book[]>((s) => s.getAll())
      .then(setBooks)
      .catch(() => setError('浏览器存储不可用，导入的战役仅在本次打开时有效。'));
  }, []);
  async function remove(book: Book) {
    if (!window.confirm('从本机移除《' + book.pack.title + '》及其阅读进度？')) return;
    try {
      await shelf((s) => s.delete(book.id), true);
      setBooks((list) => list.filter((b) => b.id !== book.id));
      localStorage.removeItem(bookmark(book.id));
    } catch {
      setError('移除失败，请检查存储权限。');
    }
  }
  return (
    <>
      <div className="atlas-shelf">
        <button className="atlas-cover dnipro" onClick={() => select(null)}>
          <small>01　/　东欧</small>
          <strong>俄乌战争</strong>
          <span>2022 — 2026　·　20 个示意节点</span>
          <ArrowUpRight size={20} />
        </button>
        <button
          className="atlas-cover waterloo"
          onClick={() => select({ id: 'waterloo', pack: hundredDays })}
        >
          <small>02　/　西欧</small>
          <strong>百日王朝与滑铁卢</strong>
          <span>1815　·　4 个历史节点</span>
          <ArrowUpRight size={20} />
        </button>
      </div>
      <div className="shelf-export">
        <a href="./sim/" target="_blank" rel="noreferrer" className="text-link">推演工坊 · 雾河城市集 ↗</a>
        <a href={'./lab/?' + lab} target="_blank" rel="noreferrer" className="text-link">
          地图试验 · 三维地球 ↗
        </a>
        <button
          type="button"
          className="text-link"
          onClick={() => exportPackage(easternChapters())}
          title="仅导出基础节点，不含装备详情与同步增量"
        >
          <Download size={13} />
          导出东欧基础节点
        </button>
        <button type="button" className="text-link" onClick={() => exportPackage(hundredDays)}>
          <Download size={13} />
          导出滑铁卢战役包
        </button>
        <button type="button" className="text-link" onClick={() => select({ id: 'eastern', pack: easternChapters() })}>
          查看东欧节点并创建情景
        </button>
      </div>
      <div className="shelf-offline">
        <button ref={install} id="install-reader" className="btn btn--ghost">缓存回放与工坊</button>
        <button ref={manage} id="manage-cache" className="btn btn--ghost">管理缓存</button>
        <span role="status" id="reader-cache" ref={cacheNote}>含四城战史和推演，约 90 MiB。三维地球可单独缓存。</span>
      </div>
      {!!books.length && <h3 className="shelf-head">本机收藏　{books.length}</h3>}
      {books.map((book) => (
        <div key={book.id} className="shelf-row">
          <button onClick={() => select(book)}>
            <b>{book.pack.title}</b>
            <small>
              {book.document?.schema === 'atlas-scenario-v1' &&
                `情景 ${book.document.id.slice(0, 8)} · 第 ${book.document.checkpoint.step} 步 · `}
              {book.pack.snapshots[0].date}　·　进度 {pageOf(book) + 1} / {book.pack.snapshots.length}
            </small>
          </button>
          <button
            className="icon-btn"
            aria-label={'导出 ' + book.pack.title}
            onClick={() => exportPackage(book.document ?? book.pack)}
          >
            <Download size={15} />
          </button>
          <button
            disabled={book.id === current?.id}
            className="icon-btn"
            aria-label={'移除 ' + book.pack.title}
            onClick={() => remove(book)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
