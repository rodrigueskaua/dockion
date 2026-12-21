(function () {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const head = $('head');
  const info = $('tab-info');
  const logSection = $('tab-logs');
  const log = $('log');
  const filterInput = $('logfilter');
  const countEl = $('logcount');
  const jump = $('jump');
  const saved = vscode.getState() || {};
  const folds = new Set();
  const i18n = JSON.parse(document.body.dataset.i18n || '{}');
  const tr = (key, fallback, ...args) => (i18n[key] || fallback).replace(/\{(\d+)\}/g, (_, index) => args[Number(index)]);
  const options = { wrap: saved.wrap !== false, ts: saved.ts !== false, follow: true };
  const MAX_LINES = 5000;
  const entries = [];
  let partial = '';
  let pending = [];
  let frame = 0;
  let filter = '';
  let tab = 'info';
  let quiet = 0;

  const persist = () => vscode.setState({ wrap: options.wrap, ts: options.ts });

  const enter = (element) => {
    element.classList.remove('pane-enter');
    void element.offsetWidth;
    element.classList.add('pane-enter');
    setTimeout(() => element.classList.remove('pane-enter'), 320);
  };

  const applyTab = (animate) => {
    document.querySelectorAll('.tabs button').forEach((button) => button.classList.toggle('on', button.dataset.tab === tab));
    info.hidden = tab !== 'info';
    logSection.hidden = tab !== 'logs';
    if (tab === 'logs') scrollToEnd();
    if (animate) enter(tab === 'info' ? info : logSection);
  };

  const stamp = () => {
    const offset = `-${Math.round(performance.now() % 900)}ms`;
    document.querySelectorAll('.ico.pending').forEach((element) => element.style.setProperty('--spin-offset', offset));
  };

  const applyOptions = () => {
    log.classList.toggle('nowrap', !options.wrap);
    log.classList.toggle('hide-ts', !options.ts);
    document.querySelectorAll('[data-toggle]').forEach((button) => button.setAttribute('aria-pressed', String(options[button.dataset.toggle])));
  };

  const atBottom = () => log.scrollTop + log.clientHeight >= log.scrollHeight - 24;

  const scrollToEnd = () => {
    log.scrollTop = log.scrollHeight;
  };

  const updateCount = () => {
    const visible = entries.filter((entry) => !entry.el.hidden).length;
    countEl.textContent = filter ? tr('filtered', '{0} of {1} lines', visible, entries.length) : tr('lines', '{0} lines', entries.length);
  };

  const ansi = (text, target) => {
    const cleaned = text.replace(/\u001b\[[0-9;?]*[A-LN-Za-ln-z]/g, '');
    const pattern = /\u001b\[([0-9;]*)m/g;
    let fg = '';
    let bold = false;
    let last = 0;
    let match;
    const push = (chunk) => {
      if (!chunk) return;
      if (!fg && !bold) {
        target.appendChild(document.createTextNode(chunk));
        return;
      }
      const span = document.createElement('span');
      span.className = `${fg ? 'c' + fg : ''}${bold ? ' b' : ''}`.trim();
      span.textContent = chunk;
      target.appendChild(span);
    };
    while ((match = pattern.exec(cleaned))) {
      push(cleaned.slice(last, match.index));
      last = pattern.lastIndex;
      for (const code of (match[1] || '0').split(';')) {
        const value = Number(code);
        if (value === 0) {
          fg = '';
          bold = false;
        } else if (value === 1) bold = true;
        else if (value === 22) bold = false;
        else if (value === 39) fg = '';
        else if ((value >= 30 && value <= 37) || (value >= 90 && value <= 97)) fg = String(value);
      }
    }
    push(cleaned.slice(last));
    return cleaned.replace(pattern, '');
  };

  const level = (text) => {
    if (/(^|[^a-z])(error|fatal|critical|emergency|exception)([^a-z]|$)/i.test(text)) return 'lv-error';
    if (/(^|[^a-z])(warn|warning)([^a-z]|$)/i.test(text)) return 'lv-warn';
    return '';
  };

  const jsonLevel = (data) => {
    const value = String(data.level ?? data.severity ?? data.lvl ?? '').toLowerCase();
    if (/^(error|err|fatal|critical|panic|emerg|alert)$/.test(value)) return 'lv-error';
    if (/^(warn|warning)$/.test(value)) return 'lv-warn';
    return '';
  };

  const parseJson = (body) => {
    const text = body.trim();
    if (text.length < 2 || text[0] !== '{' || text[text.length - 1] !== '}') return undefined;
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
    } catch {
      return undefined;
    }
  };

  const token = (parent, kind, text) => {
    const span = document.createElement('span');
    span.className = kind;
    span.textContent = text;
    parent.appendChild(span);
  };

  const writeJson = (value, target, pretty, depth) => {
    if (value === null) return token(target, 'jb', 'null');
    if (typeof value === 'string') return token(target, 'js', JSON.stringify(value));
    if (typeof value === 'number') return token(target, 'jn', String(value));
    if (typeof value === 'boolean') return token(target, 'jb', String(value));
    const list = Array.isArray(value);
    const items = list ? value.map((item) => [null, item]) : Object.entries(value);
    const [open, close] = list ? ['[', ']'] : ['{', '}'];
    if (items.length === 0) return token(target, 'jp', open + close);
    if (!pretty && depth >= 3) return token(target, 'jp', `${open}…${close}`);
    const indent = (level) => '\n' + '  '.repeat(level);
    token(target, 'jp', open + (pretty ? indent(depth + 1) : ' '));
    items.forEach(([key, item], position) => {
      if (position > 0) token(target, 'jp', pretty ? ',' + indent(depth + 1) : ', ');
      if (key !== null) {
        token(target, 'jk', JSON.stringify(key));
        token(target, 'jp', ': ');
      }
      writeJson(item, target, pretty, depth + 1);
    });
    token(target, 'jp', (pretty ? indent(depth) : ' ') + close);
  };

  const jsonLines = new WeakMap();

  const makeLine = (raw) => {
    const el = document.createElement('div');
    el.className = 'line';
    let body = raw;
    const stamp = raw.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s?([\s\S]*)$/);
    if (stamp) {
      const time = document.createElement('span');
      time.className = 'ts';
      const date = new Date(stamp[1]);
      time.textContent = date.toLocaleTimeString(undefined, { hour12: false });
      time.title = date.toLocaleString();
      el.appendChild(time);
      body = stamp[2];
    }
    const text = document.createElement('span');
    text.className = 'msg';
    const data = parseJson(body);
    let plain;
    if (data) {
      plain = body;
      writeJson(data, text, false, 0);
      el.classList.add('json');
      el.title = tr('expand', 'Click to expand');
      jsonLines.set(el, { data, text });
    } else {
      plain = ansi(body, text);
    }
    el.appendChild(text);
    const lv = data ? jsonLevel(data) : level(plain);
    if (lv) el.classList.add(lv);
    const full = (stamp ? stamp[1] + ' ' : '') + plain;
    const entry = { el, plain: plain.toLowerCase(), full };
    el.hidden = filter !== '' && !entry.plain.includes(filter);
    return entry;
  };

  const flush = () => {
    frame = 0;
    if (pending.length === 0) return;
    const stick = options.follow;
    const fragment = document.createDocumentFragment();
    for (const entry of pending) {
      entries.push(entry);
      fragment.appendChild(entry.el);
    }
    pending = [];
    log.appendChild(fragment);
    while (entries.length > MAX_LINES) entries.shift().el.remove();
    updateCount();
    if (stick) scrollToEnd();
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(flush);
  };

  const append = (text) => {
    const parts = (partial + text).split('\n');
    partial = parts.pop();
    for (const part of parts) pending.push(makeLine(part.replace(/\r$/, '')));
    schedule();
  };

  const clearLog = () => {
    entries.length = 0;
    pending = [];
    partial = '';
    log.textContent = '';
    updateCount();
  };

  const visibleText = () =>
    entries
      .filter((entry) => !entry.el.hidden)
      .map((entry) => (options.ts ? entry.full : entry.full.replace(/^\S+Z /, '')))
      .join('\n');

  const meta = (text) => {
    const el = document.createElement('div');
    el.className = 'line meta';
    el.textContent = text;
    log.appendChild(el);
    if (options.follow) scrollToEnd();
  };

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type === 'render') {
      head.innerHTML = message.head;
      info.innerHTML = message.info;
      quiet = performance.now() + 250;
      info.querySelectorAll('details[data-fold]').forEach((item) => {
        if (folds.has(item.dataset.fold)) item.open = true;
      });
      stamp();
    } else if (message.type === 'tab') {
      const changed = tab !== message.tab;
      tab = message.tab;
      applyTab(changed);
    } else if (message.type === 'reset') {
      clearLog();
    } else if (message.type === 'log') {
      append(message.text);
    } else if (message.type === 'logend') {
      if (partial) {
        pending.push(makeLine(partial));
        partial = '';
        flush();
      }
      meta(tr('end', 'End of stream'));
    }
  });

  log.addEventListener('scroll', () => {
    const bottom = atBottom();
    jump.hidden = bottom;
    if (!bottom && options.follow) {
      options.follow = false;
      applyOptions();
    } else if (bottom && !options.follow) {
      options.follow = true;
      applyOptions();
    }
  });

  jump.addEventListener('click', () => {
    options.follow = true;
    applyOptions();
    scrollToEnd();
    jump.hidden = true;
  });

  filterInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || filterInput.value === '') return;
    event.preventDefault();
    filterInput.value = '';
    filterInput.dispatchEvent(new Event('input'));
  });

  filterInput.addEventListener('input', () => {
    filter = filterInput.value.trim().toLowerCase();
    for (const entry of entries) entry.el.hidden = filter !== '' && !entry.plain.includes(filter);
    updateCount();
    if (options.follow) scrollToEnd();
  });

  info.addEventListener(
    'toggle',
    (event) => {
      const item = event.target;
      if (!item.dataset || !item.dataset.fold) return;
      if (item.open) {
        folds.add(item.dataset.fold);
        const body = item.querySelector(':scope > .fbody');
        if (body && performance.now() > quiet) {
          body.classList.add('opened');
          setTimeout(() => body.classList.remove('opened'), 320);
        }
      } else folds.delete(item.dataset.fold);
    },
    true,
  );

  document.addEventListener('click', (event) => {
    const target = event.target;
    const tabButton = target.closest('[data-tab]');
    if (tabButton) {
      const changed = tab !== tabButton.dataset.tab;
      tab = tabButton.dataset.tab;
      applyTab(changed);
      vscode.postMessage({ type: 'tab', tab });
      return;
    }
    if (target.closest('[data-clearfilter]')) {
      filterInput.value = '';
      filterInput.dispatchEvent(new Event('input'));
      filterInput.focus();
      return;
    }
    const toggle = target.closest('[data-toggle]');
    if (toggle) {
      const key = toggle.dataset.toggle;
      options[key] = !options[key];
      applyOptions();
      persist();
      if (key === 'follow' && options.follow) {
        scrollToEnd();
        jump.hidden = true;
      }
      return;
    }
    const jsonLine = target.closest('.line.json');
    if (jsonLine && !window.getSelection().toString()) {
      const view = jsonLines.get(jsonLine);
      const pretty = !view.text.classList.contains('pretty');
      view.text.classList.toggle('pretty', pretty);
      view.text.textContent = '';
      writeJson(view.data, view.text, pretty, 0);
      jsonLine.title = pretty ? tr('collapse', 'Click to collapse') : tr('expand', 'Click to expand');
      return;
    }
    const logAction = target.closest('[data-logact]');
    if (logAction) {
      const action = logAction.dataset.logact;
      if (action === 'clear') clearLog();
      else if (action === 'copy') vscode.postMessage({ type: 'copy', value: visibleText() });
      else if (action === 'save') vscode.postMessage({ type: 'save', text: visibleText() });
      else if (action === 'terminal') vscode.postMessage({ type: 'terminal' });
      return;
    }
    const action = target.closest('[data-act]');
    if (action) return vscode.postMessage({ type: 'action', action: action.dataset.act });
    const url = target.closest('[data-url]');
    if (url) return vscode.postMessage({ type: 'url', url: url.dataset.url });
    const copy = target.closest('[data-copy]');
    if (copy) return vscode.postMessage({ type: 'copy', value: copy.dataset.copy });
    const secret = target.closest('.secret');
    if (secret) {
      const shown = secret.dataset.shown === '1';
      secret.textContent = shown ? '••••••••' : secret.dataset.value;
      secret.dataset.shown = shown ? '0' : '1';
    }
  });

  applyOptions();
  applyTab();
  vscode.postMessage({ type: 'ready' });
})();
