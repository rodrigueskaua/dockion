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

const folder = (cls: string, path: string): string =>
  `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

export const projectSvg = (): string =>
  folder('f-closed', 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z') +
  folder('f-open', 'm6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2');
