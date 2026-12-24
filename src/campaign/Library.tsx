import { useEffect, useState } from 'react';
import { ArrowUpRight, Download, Trash2 } from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';
import { useLiveStore } from '../store/useLiveStore';
import { exportPackage } from './archive';
import { type Book, bookmark, pageOf, shelf, useAtlas } from './session';
import type { CampaignPackage } from './model';
import { easternChapters } from './eastern';
import { hundredDays } from './hundredDays';

function select(book: Book | null) {
  useLiveStore.getState().setEnabled(false);
  const ui = useSandboxStore.getState();
  ui.closePanels();
  ui.closeModal();
  useAtlas.setState({ book });
}
export async function openPackage(pack: CampaignPackage) {
  const book: Book = { id: crypto.randomUUID(), pack };
  try {
    await shelf((store) => store.add(book), true);
  } catch {
    book.temporary = true;
  }
  select(book);
}

export function Library() {
  const [books, setBooks] = useState<Book[]>([]);
  const [error, setError] = useState('');
  const current = useAtlas((s) => s.book);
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
      </div>
      {!!books.length && <h3 className="shelf-head">本机收藏　{books.length}</h3>}
      {books.map((book) => (
        <div key={book.id} className="shelf-row">
          <button onClick={() => select(book)}>
            <b>{book.pack.title}</b>
            <small>
              {book.pack.snapshots[0].date}　·　进度 {pageOf(book) + 1} / {book.pack.snapshots.length}
            </small>
          </button>
          <button
            className="icon-btn"
            aria-label={'导出 ' + book.pack.title}
            onClick={() => exportPackage(book.pack)}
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
