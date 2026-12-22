import { brandAliases, monogramHues } from './brands';

export type Icon = { id: string } | { letter: string; hue: number };

const tokens = (text: string): string[] => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

const known = (word: string): string | undefined => {
  if (Object.hasOwn(brandAliases, word)) return brandAliases[word];
  const bare = word.replace(/\d+$/, '');
  return bare && bare !== word && Object.hasOwn(brandAliases, bare) ? brandAliases[bare] : undefined;
};

const lookup = (text: string): string | undefined => {
  const words = tokens(text);
  for (const size of [3, 2]) {
    for (let start = 0; start + size <= words.length; start += 1) {
      const id = known(words.slice(start, start + size).join('-'));
      if (id) return id;
    }
  }
  for (const word of words) {
    const id = known(word);
    if (id) return id;
  }
  return undefined;
};

const repository = (image: string): string[] => {
  const parts = image.split('@')[0].split('/');
  if (parts.length > 1 && /:\d+$|\.[a-z]|^localhost$/i.test(parts[0])) parts.shift();
  parts[parts.length - 1] = parts[parts.length - 1].split(':')[0];
  return parts.reverse();
};

const hash = (text: string): number => {
  let value = 5381;
  for (const char of text) value = (value * 33 + char.charCodeAt(0)) >>> 0;
  return value;
};

export const iconFor = (image: string, service?: string): Icon => {
  const names = repository(image);
  for (const name of [...names, service ?? '']) {
    const id = lookup(name);
    if (id) return { id };
  }
  const label = names[0] || service || '';
  const letter = (label.match(/[a-z0-9]/i)?.[0] ?? '').toUpperCase();
  return letter ? { letter, hue: hash(label.toLowerCase()) % monogramHues } : { id: 'docker' };
};

export const iconClass = (icon: Icon): string => ('id' in icon ? `b-${icon.id}` : `mono h${icon.hue}`);

export interface Cell {
  col: number;
  row: number;
}

export const MAX_BOXES = 3;

export const boxLayout = (count: number): Cell[] => {
  const n = Math.min(MAX_BOXES, Math.max(1, Math.floor(count) || 1));
  const cells: Cell[] = [{ col: -1, row: 0 }, { col: 1, row: 0 }, { col: 0, row: 1 }];
  if (n === 1) return [{ col: 0, row: 0 }];
  return cells.slice(0, n);
};

export const litBoxes = (running: number, total: number, cells: number): number =>
  running <= 0 || total <= 0 ? 0 : Math.min(cells, Math.max(1, Math.round((running / total) * cells)));

const COS = Math.cos(Math.PI / 6);
const GAP = 0.76;

const n2 = (value: number): string => String(Math.round(value * 100) / 100);

const cube = (cx: number, cy: number, size: number, classes: string): string => {
  const reach = size * COS;
  const points = [
    [cx, cy - size],
    [cx + reach, cy - size / 2],
    [cx + reach, cy + size / 2],
    [cx, cy + size],
    [cx - reach, cy + size / 2],
    [cx - reach, cy - size / 2],
  ];
  const outline = `M${points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z`;
  const edges = `M${n2(points[5][0])} ${n2(points[5][1])}L${n2(cx)} ${n2(cy)}L${n2(points[1][0])} ${n2(points[1][1])}M${n2(cx)} ${n2(cy)}V${n2(points[3][1])}`;
  return `<g class="${classes}"><path class="hex" d="${outline}"/><path class="edge" d="${edges}"/></g>`;
};

export const projectSvg = (total = 3, running = 0): string => {
  const cells = boxLayout(total);
  const rows = Math.max(...cells.map((cell) => cell.row)) + 1;
  const cols = cells.map((cell) => cell.col);
  const minCol = Math.min(...cols);
  const maxCol = Math.max(...cols);
  const span = maxCol - minCol;
  const grid = Math.min(9.5, 22 / (span * COS + 2 * COS * GAP), 22 / (1.5 * (rows - 1) + 2 * GAP));
  const size = grid * GAP;
  const middle = (minCol + maxCol) / 2;
  const baseY = 12 + (1.5 * grid * (rows - 1)) / 2;
  const lit = litBoxes(running, total, cells.length);
  const boxes = cells
    .map((cell, index) => {
      const side = cell.col < middle ? 'cl' : cell.col > middle ? 'cr' : 'cc';
      const classes = `layer i${index} r${cell.row} ${side}${index < lit ? ' on' : ''}`;
      return cube(12 + (cell.col - middle) * COS * grid, baseY - cell.row * 1.5 * grid, size, classes);
    })
    .join('');
  return `<svg class="stack" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">${boxes}</svg>`;
};
