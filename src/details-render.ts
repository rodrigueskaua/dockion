import { iconClass, iconFor } from './icons';
import { escapeHtml, glyph, iconContent } from './render';

const tool = {
  info: glyph('<circle cx="12" cy="12" r="9"/><path d="M12 16v-5"/><path d="M12 8h.01"/>', 15),
  logs: glyph('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/>', 15),
  search: glyph('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>', 16),
  close: glyph('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 14),
  wrap: glyph('<path d="M3 6h18"/><path d="M3 12h14a3 3 0 0 1 0 6h-4"/><path d="m15 15-3 3 3 3"/><path d="M3 18h5"/>', 16),
  time: glyph('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 16),
  follow: glyph('<path d="m7 6 5 5 5-5"/><path d="m7 13 5 5 5-5"/>', 16),
  copy: glyph('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>', 18),
  save: glyph('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>', 18),
  clear: glyph('<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4h6v3"/>', 18),
  terminal: glyph('<path d="m4 17 6-5-6-5"/><path d="M12 19h8"/>', 18),
};

const toggle = (key: string, label: string, icon: string): string =>
  `<button class="toggle" data-toggle="${key}" aria-pressed="true" title="${label}" aria-label="${label}">${icon}</button>`;

const logAction = (key: string, label: string, icon: string): string =>
  `<button class="tool" data-logact="${key}" title="${label}" aria-label="${label}">${icon}</button>`;
import { Details, portUrl, webPorts } from './parse';

const row = (label: string, value: string): string => `<div class="kv"><span class="k">${escapeHtml(label)}</span><span class="v">${value}</span></div>`;

const table = (heads: string[], rows: string[][]): string =>
  `<div class="tbl"><div class="th">${heads.map((head) => `<span>${escapeHtml(head)}</span>`).join('')}</div>` +
  rows.map((cells) => `<div class="tr">${cells.join('')}</div>`).join('') +
  `</div>`;

const fold = (id: string, title: string, count: number | undefined, body: string): string =>
  `<details class="fold" data-fold="${id}"><summary><span class="fchev"></span><span class="ftitle">${escapeHtml(title)}</span>` +
  `${count === undefined ? '' : `<span class="fcount">${count}</span>`}</summary><div class="fbody">${body}</div></details>`;

const btn = (action: string, label: string, variant = '', disabled = false): string =>
  `<button class="act${variant ? ` ${variant}` : ''}" data-act="${action}"${disabled ? ' disabled' : ''}>${escapeHtml(label)}</button>`;

export const ago = (value: string, now: number = Date.now()): string => {
  const time = new Date(value).getTime();
  if (Number.isNaN(time) || new Date(value).getFullYear() < 2000) return '-';
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return 'just now';
  const units: Array<[number, string]> = [
    [86400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
  ];
  for (const [size, name] of units) {
    if (seconds >= size) {
      const amount = Math.floor(seconds / size);
      return `${amount} ${name}${amount === 1 ? '' : 's'} ago`;
    }
  }
  return '-';
};

const cell = (value: string): string => `<span class="cell" title="${escapeHtml(value)}">${escapeHtml(value)}</span>`;

export interface RenderedDetails {
  head: string;
  info: string;
}

export const renderShell = (): string =>
  `<div id="head"></div>` +
  `<div class="tabs" role="tablist"><button role="tab" data-tab="info" class="on">${tool.info}<span>Info</span></button><button role="tab" data-tab="logs">${tool.logs}<span>Logs</span></button></div>` +
  `<section id="tab-info"></section>` +
  `<section id="tab-logs" hidden>` +
  `<div class="logbar">` +
  `<div class="find"><span class="mag" aria-hidden="true">${tool.search}</span><input id="logfilter" type="text" placeholder="Filter logs" spellcheck="false" aria-label="Filter logs"><button class="clear" data-clearfilter title="Clear filter" aria-label="Clear filter">${tool.close}</button>` +
  `<span class="opts">${toggle('wrap', 'Wrap long lines', tool.wrap)}${toggle('ts', 'Show timestamps', tool.time)}${toggle('follow', 'Follow new output', tool.follow)}</span></div>` +
  `<span id="logcount" class="hint"></span>` +
  `<span class="tools">${logAction('copy', 'Copy visible lines', tool.copy)}${logAction('save', 'Save visible lines to a file', tool.save)}${logAction('clear', 'Clear the view', tool.clear)}${logAction('terminal', 'Open a terminal in the container', tool.terminal)}</span>` +
  `</div>` +
  `<div id="logwrap"><div id="log" role="log" tabindex="0"></div><button id="jump" hidden>Jump to latest</button></div>` +
  `</section>`;

export const renderDetails = (details: Details, status: string, brandUrl: (brand: string) => string, now: number = Date.now(), busy = false): RenderedDetails => {
  const running = details.state === 'running';
  const icon = iconFor(details.image);
  const web = webPorts(details.ports);
  const header =
    `<div class="dhead"${busy ? ' aria-busy="true"' : ''}><span class="ico ${iconClass(icon)}${busy ? ' pending' : ''}">${iconContent(icon, brandUrl)}<i class="dot ${running ? 'up' : 'down'}"></i></span>` +
    `<div class="dtitle"><div class="dname">${escapeHtml(details.name)}</div><div class="dsub">${busy ? 'Working' : escapeHtml(status)}</div></div>` +
    `<div class="dacts">${[running ? btn('stop', 'Stop', '', busy) : btn('start', 'Start', 'primary', busy), running ? btn('restart', 'Restart', '', busy) : '', running ? btn('shell', 'Shell') : ''].join('')}</div></div>`;
  const links = web.map((port) => `<a class="link" data-url="${escapeHtml(portUrl(port))}">${escapeHtml(portUrl(port).replace(/^https?:\/\//, ''))}</a>`).join(' ');
  const ips = details.networks.filter((network) => network.ip);
  const overview =
    `<div class="card">` +
    row('Image', escapeHtml(details.image)) +
    (links ? row('Open', links) : '') +
    (ips.length > 0 ? row('IP', ips.map((network) => escapeHtml(ips.length > 1 ? `${network.ip} (${network.name})` : network.ip)).join('<br>')) : '') +
    (running ? row('Started', escapeHtml(ago(details.startedAt, now))) : '') +
    (details.health ? row('Health', `<span class="pill">${escapeHtml(details.health)}</span>`) : '') +
    row('ID', `<a data-copy="${escapeHtml(details.id)}" title="Copy full ID">${escapeHtml(details.id.slice(0, 12))}</a>`) +
    `</div>`;

  const more = fold(
    'more',
    'More details',
    undefined,
    `<div class="card">` +
      row('Created', escapeHtml(ago(details.created, now))) +
      row('Restart policy', escapeHtml(details.restartPolicy)) +
      (details.command ? row('Command', `<code>${escapeHtml(details.command)}</code>`) : '') +
      (details.ports.length > 0 ? row('Ports', escapeHtml(details.ports.map((port) => `${port.host}:${port.container}`).join(', '))) : '') +
      `</div>`,
  );

  const mounts =
    details.mounts.length > 0
      ? fold('mounts', 'Mounts', details.mounts.length, table(['Source', 'Destination'], details.mounts.map((mount) => [cell(mount.source), cell(mount.destination)])))
      : '';

  const env =
    details.env.length > 0
      ? fold(
          'env',
          'Environment',
          details.env.length,
          `<p class="hint">Click a value to reveal it.</p>` +
            table(['Key', 'Value'], details.env.map((item) => [cell(item.key), `<span class="cell secret" tabindex="0" data-value="${escapeHtml(item.value)}">••••••••</span>`])),
        )
      : '';

  const own = details.labels.filter((item) => !item.key.startsWith('com.docker.compose.'));
  const compose = details.labels.filter((item) => item.key.startsWith('com.docker.compose.'));
  const labels =
    details.labels.length > 0
      ? fold(
          'labels',
          'Labels',
          details.labels.length,
          (own.length > 0 ? table(['Key', 'Value'], own.map((item) => [cell(item.key), cell(item.value)])) : '') +
            (compose.length > 0 ? fold('compose-labels', 'Compose labels', compose.length, table(['Key', 'Value'], compose.map((item) => [cell(item.key), cell(item.value)]))) : ''),
        )
      : '';

  return { head: header, info: `${overview}${mounts}${env}${labels}${more}` };
};
