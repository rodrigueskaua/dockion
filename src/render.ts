import { iconClass, iconFor, projectSvg, type Icon } from './icons';
import { ContainerInfo, portUrl, webPorts } from './parse';
import { ProjectNode, Snapshot } from './nodes';

export const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const glyph = (path: string): string =>
  `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;

const glyphs = {
  play: glyph('<polygon points="7 4 19 12 7 20 7 4"/>'),
  stop: glyph('<rect x="5" y="5" width="14" height="14" rx="3"/>'),
  globe: glyph('<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19"/><path d="M12 2.5c2.6 2.7 3.9 5.9 3.9 9.5s-1.3 6.8-3.9 9.5c-2.6-2.7-3.9-5.9-3.9-9.5S9.4 5.2 12 2.5Z"/>'),
  terminal: glyph('<path d="m4 17 6-5-6-5"/><path d="M12 19h8"/>'),
  more: glyph('<circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/>'),
  chevron: glyph('<path d="m9 6 6 6-6 6"/>'),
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
    slot(running && web.length > 0 ? button('openBrowser', 'Open in browser', glyphs.globe) : ''),
    slot(running ? button('stop', 'Stop', glyphs.stop) : button('start', 'Start', glyphs.play)),
    slot(button('more', 'More', glyphs.more, true)),
  ].join('');
  const icon = iconFor(info.image, info.service);
  return (
    `<div class="row container${running ? '' : ' stopped'}${busy ? ' pending' : ''}"${busy ? ' aria-busy="true"' : ''} tabindex="0" data-kind="container" data-id="${escapeHtml(info.id)}" title="${escapeHtml(`${info.name}\n${info.status}`)}">` +
    `<span class="ico ${iconClass(icon)}">${iconContent(icon, brandUrl)}<i class="dot ${running ? 'up' : 'down'}"></i></span>` +
    `<span class="txt"><span class="name">${escapeHtml(info.service ?? info.name)}</span><span class="line">${chips}<span class="sub">${escapeHtml(info.image)}</span></span>${running ? '<span class="stat"><span class="mem"></span><span class="cpu"></span><span class="meter"><i></i></span></span>' : '<span class="state">Stopped</span>'}</span>` +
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
        slot(up ? button('projectStop', 'Compose stop', glyphs.stop) : button('projectUp', 'Compose up', glyphs.play)),
        slot(button('more', 'More', glyphs.more, true)),
      ].join('')
    : '';
  return (
    `<div class="project${up ? '' : ' idle'}" data-name="${escapeHtml(project.name)}" data-default="${up ? 'open' : 'closed'}">` +
    `<div class="row phead${pending ? ' pending' : ''}"${pending ? ' aria-busy="true"' : ''} tabindex="0" data-kind="project" data-id="${escapeHtml(project.name)}">` +
    `<span class="chev">${glyphs.chevron}</span>` +
    `<span class="pico">${projectSvg()}</span>` +
    `<span class="txt"><span class="name strong">${escapeHtml(project.name)}</span><span class="sub">${project.running}/${project.containers.length} running</span><span class="stat total"><span class="mem"></span><span class="cpu"></span><span class="meter"><i></i></span></span></span>` +
    `<span class="acts">${buttons}</span>` +
    `</div>` +
    `<div class="children">${project.containers.map((container) => containerRow(container, brandUrl, busy.has(container.id))).join('')}</div>` +
    `</div>`
  );
};

const section = (label: string, projects: ProjectNode[], brandUrl: BrandUrl, busy: ReadonlySet<string>): string =>
  projects.length === 0 ? '' : `<div class="sec">${label}<span>${projects.length}</span></div>${projects.map((project) => projectBlock(project, brandUrl, busy)).join('')}`;

const message = (title: string, text: string, buttons: Array<[string, string]> = []): string =>
  `<div class="empty"><div class="etitle">${escapeHtml(title)}</div><div class="etext">${escapeHtml(text)}</div>` +
  `${buttons.map(([action, label]) => `<button class="primary" data-global="${action}">${escapeHtml(label)}</button>`).join('')}</div>`;

export const renderBody = (snapshot: Snapshot, brandUrl: BrandUrl): string => {
  if (snapshot.failure === 'down') {
    return message('Docker is not running', 'Start it to see and manage your containers.', [['startDocker', 'Start Docker']]);
  }
  if (snapshot.failure === 'missing') {
    return message('Docker was not found', 'Install Docker or point dockion to the docker executable.', [
      ['openSettings', 'Set docker path'],
      ['install', 'Install Docker'],
    ]);
  }
  if (snapshot.failure === 'other') {
    return message('Docker returned an error', snapshot.failureMessage ?? '', [['refresh', 'Try again']]);
  }
  if (snapshot.total === 0) {
    return message('No containers yet', 'Run docker compose up in a project and it will show up here.');
  }
  const body = section('Running', snapshot.running, brandUrl, snapshot.busy) + section('Stopped', snapshot.stopped, brandUrl, snapshot.busy);
  return body || message('No matches', `Nothing matches "${snapshot.filter}".`);
};
