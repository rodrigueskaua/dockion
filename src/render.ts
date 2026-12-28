import { t } from './i18n';
import { imageName, LIST_LIMIT, volumeLabel, type ImageInfo, type VolumeInfo } from './extras';
import { iconClass, iconFor, projectSvg, type Icon } from './icons';
import { ContainerInfo, portUrl, webPorts } from './parse';
import { ProjectNode, Snapshot } from './nodes';

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export const glyph = (path: string, size = 16): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

const glyphs = {
  play: glyph('<polygon points="7 4 19 12 7 20 7 4"/>'),
  stop: glyph('<rect x="5" y="5" width="14" height="14" rx="3"/>'),
  open: glyph('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'),
  terminal: glyph('<path d="m4 17 6-5-6-5"/><path d="M12 19h8"/>'),
  more: glyph('<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>'),
  chevron: glyph('<path d="m9 6 6 6-6 6"/>'),
  image: glyph('<path d="M21 8 12 3 3 8v8l9 5 9-5Z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>', 16),
  volume: glyph('<ellipse cx="12" cy="5.5" rx="8" ry="2.75"/><path d="M4 5.5v13c0 1.52 3.58 2.75 8 2.75s8-1.23 8-2.75v-13"/><path d="M4 12c0 1.52 3.58 2.75 8 2.75s8-1.23 8-2.75"/>'),
};

const button = (action: string, label: string, icon: string, secondary = false): string =>
  `<button class="btn${secondary ? ' secondary' : ''}" data-act="${action}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}">${icon}</button>`;

export type BrandUrl = (brand: string) => string;

export const iconContent = (icon: Icon, brandUrl: BrandUrl): string =>
  'id' in icon ? `<img src="${escapeHtml(brandUrl(icon.id))}" alt="">` : `<b>${icon.letter}</b>`;

const slot = (content = ''): string => (content ? content : '<span class="slot"></span>');

const containerRow = (info: ContainerInfo, brandUrl: BrandUrl, busy: boolean): string => {
  const running = info.state === 'running';
  const web = webPorts(info.ports);
  const chips = running
    ? web.map((port) => `<a class="chip" data-url="${escapeHtml(portUrl(port))}" title="${escapeHtml(portUrl(port))}">:${port.host}</a>`).join('')
    : '';
  const buttons = [
    slot(running && web.length > 0 ? button('openBrowser', t('Open in browser'), glyphs.open) : ''),
    slot(running ? button('stop', t('Stop'), glyphs.stop) : button('start', t('Start'), glyphs.play)),
    slot(button('more', t('More'), glyphs.more, true)),
  ].join('');
  const icon = iconFor(info.image, info.service);
  return (
    `<div class="row container${running ? '' : ' stopped'}${busy ? ' pending' : ''}"${busy ? ' aria-busy="true"' : ''} tabindex="0" data-kind="container" data-id="${escapeHtml(info.id)}" title="${escapeHtml(`${info.name}\n${info.status}`)}">` +
    `<span class="ico ${iconClass(icon)}">${iconContent(icon, brandUrl)}<i class="dot ${running ? 'up' : 'down'}"></i></span>` +
    `<span class="txt"><span class="name">${escapeHtml(info.service ?? info.name)}</span><span class="line">${chips}<span class="sub">${escapeHtml(info.image)}</span></span>${running ? '<span class="stat"><span class="mem"></span><span class="cpu"></span><span class="meter"><i></i></span></span>' : `<span class="state">${escapeHtml(t('Stopped'))}</span>`}</span>` +
    `<span class="acts">${buttons}</span>` +
    `</div>`
  );
};

const projectBlock = (project: ProjectNode, brandUrl: BrandUrl, busy: ReadonlySet<string>): string => {
  const up = project.running > 0;
  const pending = busy.has(`project:${project.name}`);
  const buttons = project.isCompose
    ? [
        slot(),
        slot(up ? button('projectStop', t('Compose stop'), glyphs.stop) : button('projectUp', t('Compose up'), glyphs.play)),
        slot(button('more', t('More'), glyphs.more, true)),
      ].join('')
    : '';
  return (
    `<div class="project${up ? '' : ' idle'}" data-name="${escapeHtml(project.name)}" data-default="${up ? 'open' : 'closed'}">` +
    `<div class="row phead${pending ? ' pending' : ''}"${pending ? ' aria-busy="true"' : ''} tabindex="0" data-kind="project" data-id="${escapeHtml(project.name)}">` +
    `<span class="chev">${glyphs.chevron}</span>` +
    `<span class="pico">${projectSvg(project.containers.length, project.running)}</span>` +
    `<span class="txt"><span class="name strong">${escapeHtml(project.name)}</span><span class="sub">${escapeHtml(t('{0}/{1} running', project.running, project.containers.length))}</span><span class="stat total"><span class="mem"></span><span class="cpu"></span><span class="meter"><i></i></span></span></span>` +
    `<span class="acts">${buttons}</span>` +
    `</div>` +
    `<div class="children">${project.containers.map((container) => containerRow(container, brandUrl, busy.has(container.id))).join('')}</div>` +
    `</div>`
  );
};

const section = (label: string, state: 'up' | 'down', projects: ProjectNode[], brandUrl: BrandUrl, busy: ReadonlySet<string>): string =>
  projects.length === 0 ? '' : `<div class="sec ${state}"><i class="sdot"></i>${label}<span class="n">${projects.length}</span></div>${projects.map((project) => projectBlock(project, brandUrl, busy)).join('')}`;

const copyRow = (kind: string, value: string, icon: string, name: string, sub: string, meta = ''): string =>
  `<div class="row xrow" tabindex="0" data-kind="${kind}" data-copy="${escapeHtml(value)}" title="${escapeHtml(t('Copy name'))}">` +
  `${icon}<span class="txt"><span class="name">${escapeHtml(name)}</span><span class="sub">${escapeHtml(sub)}</span></span>${meta ? `<span class="meta">${meta}</span>` : ''}</div>`;

const usedPill = (): string => `<span class="used">${escapeHtml(t('In use'))}</span>`;

const volumeRow = (volume: VolumeInfo): string =>
  copyRow(
    'volume',
    volume.name,
    `<span class="ico plain">${glyphs.volume}</span>`,
    volumeLabel(volume.name),
    volume.users.length > 0 ? volume.users.join(', ') : t('Not used'),
    volume.users.length > 0 ? usedPill() : '',
  );

const imageRow = (image: ImageInfo, brandUrl: BrandUrl): string => {
  const name = imageName(image);
  const icon = iconFor(image.repository === '<none>' ? '' : image.repository);
  const meta = `${image.size ? `<span class="size">${escapeHtml(image.size)}</span>` : ''}${image.users > 0 ? usedPill() : ''}`;
  return copyRow('image', name, `<span class="ico ${iconClass(icon)}">${iconContent(icon, brandUrl)}</span>`, name, image.created, meta);
};

const panel = (kind: string, loaded: boolean, rows: string[]): string => {
  const shown = rows.slice(0, LIST_LIMIT).join('');
  const more = rows.length > LIST_LIMIT ? `<div class="xempty">${escapeHtml(t('and {0} more, use the search to narrow down', rows.length - LIST_LIMIT))}</div>` : '';
  const empty = loaded && rows.length === 0 ? `<div class="xempty">${escapeHtml(t('Nothing here'))}</div>` : '';
  return `<div class="xpanel" data-extra="${kind}" hidden>${shown}${more}${empty}</div>`;
};

const tab = (kind: string, label: string, icon: string, loaded: boolean, count: number): string =>
  `<button class="xtab" data-extra="${kind}" aria-expanded="false">${icon}<span class="xlabel">${label}</span>${loaded ? `<span class="xcount">${count}</span>` : ''}</button>`;

const extrasHtml = (snapshot: Snapshot, brandUrl: BrandUrl): string => {
  const volumes = snapshot.shown.has('volumes');
  const images = snapshot.shown.has('images');
  if (!volumes && !images) return '';
  return (
    `<div class="xwrap"><div class="xtabs">` +
    (volumes ? tab('volumes', t('Volumes'), glyphs.volume, true, snapshot.volumes.length) : '') +
    (images ? tab('images', t('Images'), glyphs.image, true, snapshot.images.length) : '') +
    `</div>` +
    (volumes ? panel('volumes', true, snapshot.volumes.map(volumeRow)) : '') +
    (images ? panel('images', true, snapshot.images.map((image) => imageRow(image, brandUrl))) : '') +
    `</div>`
  );
};

const message = (title: string, text: string, buttons: Array<[string, string]> = []): string =>
  `<div class="empty"><div class="etitle">${escapeHtml(title)}</div><div class="etext">${escapeHtml(text)}</div>` +
  `${buttons.map(([action, label]) => `<button class="primary" data-global="${action}">${escapeHtml(label)}</button>`).join('')}</div>`;

// Placeholder rows in the shape of the list. They do not use .row, so they are not clickable.
const skeleton = (): string =>
  `<div class="skel" role="status" aria-label="${escapeHtml(t('Loading containers'))}">` +
  '<div class="skrow"><i class="skico"></i><span class="sktxt"><i></i><i></i></span></div>'.repeat(4) +
  `</div>`;

export const viewStrings = (): Record<string, string> => ({
  usage: t('Memory {0}, CPU {1} of all cores'),
});

export const renderBody = (snapshot: Snapshot, brandUrl: BrandUrl): string => {
  if (snapshot.loading) return skeleton();
  if (snapshot.failure === 'down') {
    return message(t('Docker is not running'), t('Start it to see and manage your containers.'), [['startDocker', t('Start Docker')]]);
  }
  if (snapshot.failure === 'missing') {
    return message(t('Docker was not found'), t('Install Docker or point dockion to the docker executable.'), [
      ['openSettings', t('Set docker path')],
      ['install', t('Install Docker')],
    ]);
  }
  if (snapshot.failure === 'other') {
    return message(t('Docker returned an error'), snapshot.failureMessage ?? '', [['refresh', t('Try again')]]);
  }
  const tail = extrasHtml(snapshot, brandUrl);
  if (snapshot.total === 0) {
    return message(t('No containers yet'), t('Run docker compose up in a project and it will show up here.')) + tail;
  }
  const body = section(t('Running'), 'up', snapshot.running, brandUrl, snapshot.busy) + section(t('Stopped'), 'down', snapshot.stopped, brandUrl, snapshot.busy);
  const hasRows = snapshot.volumes.length + snapshot.images.length > 0;
  return (body || (hasRows ? '' : message(t('No matches'), t('Nothing matches "{0}".', snapshot.filter)))) + tail;
};
