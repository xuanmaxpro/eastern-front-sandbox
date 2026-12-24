// 只移动文字和示意番号牌。地理锚点与据点菱形始终保留在原坐标。
type Box = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;
function overlaps(a: Box, b: Box) {
  return a.left < b.right + 3 && a.right > b.left - 3 && a.top < b.bottom + 3 && a.bottom > b.top - 3;
}

// 优先贴近锚点。小屏底部有抽屉，沿抽屉上沿尝试更多横向位置。
const badgeOffsets = [
  [0, 0], [0, -29], [0, 29], [-32, 0], [32, 0],
  [-30, -29], [30, -29], [-30, 29], [30, 29], [0, -58], [0, 58],
  ...[-58, 58, -42, 42, -15, 15, -72].flatMap(y => [-48, 48, -24, 24, -66, 66].map(x => [x, y])),
];

export function arrangeLabels(stage: HTMLElement) {
  const area = stage.getBoundingClientRect();
  const all = (selector: string) => Array.from(stage.querySelectorAll<HTMLElement>(selector));
  const pins = all('.sp-pin');
  const badges = all('.formation-badge');
  const labels = all('.sp-label').sort((a, b) =>
    Number(a.parentElement?.dataset.priority) - Number(b.parentElement?.dataset.priority));
  const names = all('.base-label');
  for (const element of [...badges, ...labels, ...names]) {
    element.style.translate = '';
    element.classList.remove('decluttered');
  }
  const blocked: Box[] = [
    ...pins, ...all('.map-legend, .map-controls, .phase-hud, .focus-control, .atlas-relief, .terrain-tools, .map-drawer-toggles, .unit-deploy'),
  ].map(el => el.getBoundingClientRect()).filter(r => r.width > 0);
  const dock = stage.parentElement?.querySelector('.mobile-dock:not(.is-open)');
  if (dock) blocked.push(dock.getBoundingClientRect());
  // 先一次读完 DOM，避免在循环中交替触发布局和样式更新。
  const items = [...badges, ...labels, ...names].map(el => ({ el, r: el.getBoundingClientRect() }));
  for (const { el, r } of items) {
    if (!r.width || !overlaps(area, r)) continue;
    const badge = el.classList.contains('formation-badge');
    const label = el.classList.contains('sp-label');
    const offsets = badge ? badgeOffsets
      : label ? [[0,0],[0,-23],[0,23]] : [[0,0]];
    let placed = false;
    for (const [dx, dy] of offsets) {
      const shift = badge ? Math.min(area.right - r.right - 5, Math.max(area.left - r.left + 5, dx)) : dx;
      const rect = { left: r.left + shift, top: r.top + dy, right: r.right + shift, bottom: r.bottom + dy };
      if (rect.left < area.left || rect.right > area.right || rect.top < area.top || rect.bottom > area.bottom
        || blocked.some(b => overlaps(b, rect))) continue;
      blocked.push(rect);
      if (shift || dy) el.style.translate = shift + 'px ' + dy + 'px';
      placed = true;
      break;
    }
    if (!placed && !el.matches('.is-selected, :focus-visible')) {
      el.classList.add('decluttered');
    }
  }
}
