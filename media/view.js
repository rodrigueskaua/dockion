(function () {
  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root');
  const search = document.getElementById('search');
  const i18n = JSON.parse(document.body.dataset.i18n || '{}');
  const usageTitle = (memory, cpu) => (i18n.usage || 'Memory {0}, CPU {1} of all cores').replace('{0}', memory).replace('{1}', cpu);
  const saved = vscode.getState() || {};
  const open = new Set(saved.open || []);
  const closed = new Set(saved.closed || []);
  const extras = new Set(saved.extras || []);
  let selected = saved.selected || '';
  let timer;
  let entered = false;
  const states = new Map();
  let usage = { containers: {}, projects: {} };

  const persist = () => vscode.setState({ open: [...open], closed: [...closed], extras: [...extras], selected, filter: search.value });

  const isOpen = (project) => {
    const name = project.dataset.name;
    if (open.has(name)) return true;
    if (closed.has(name)) return false;
    return project.dataset.default === 'open';
  };

  const apply = () => {
    root.querySelectorAll('.project').forEach((project) => project.classList.toggle('collapsed', !isOpen(project)));
    root.querySelectorAll('.container').forEach((row) => row.classList.toggle('selected', row.dataset.id === selected));
    root.querySelectorAll('.xtab').forEach((tab) => {
      const on = extras.has(tab.dataset.extra);
      tab.classList.toggle('on', on);
      tab.setAttribute('aria-expanded', String(on));
    });
    root.querySelectorAll('.xpanel').forEach((panel) => {
      panel.hidden = !extras.has(panel.dataset.extra);
    });
  };

  const index = (rows) => rows.forEach((row, position) => row.style.setProperty('--i', Math.min(position, 6)));

  const stamp = () => {
    const offset = `-${Math.round(performance.now() % 900)}ms`;
    root.querySelectorAll('.pending .ico, .pending .pico').forEach((element) => element.style.setProperty('--spin-offset', offset));
  };

  const fill = (stat, value) => {
    if (!stat) return;
    stat.hidden = !value;
    if (!value) return;
    stat.querySelector('.mem').textContent = value.memory;
    stat.querySelector('.cpu').textContent = value.cpu;
    stat.querySelector('.meter').style.setProperty('--w', `${value.level}%`);
    stat.dataset.load = value.level >= 85 ? 'high' : value.level >= 60 ? 'mid' : 'low';
    stat.title = usageTitle(value.memory, value.cpu);
  };

  const applyUsage = () => {
    root.querySelectorAll('.container').forEach((row) => fill(row.querySelector('.stat'), usage.containers[row.dataset.id]));
    root.querySelectorAll('.project').forEach((project) => fill(project.querySelector('.phead .stat'), usage.projects[project.dataset.name]));
  };

  search.value = saved.filter || '';

  window.addEventListener('message', (event) => {
    if (event.data.type === 'render') {
      const previous = new Map(states);
      root.innerHTML = event.data.html;
      apply();
      applyUsage();
      index([...root.querySelectorAll('.row')]);
      states.clear();
      root.querySelectorAll('.container').forEach((row) => {
        const state = row.querySelector('.dot.up') ? 'up' : 'down';
        states.set(row.dataset.id, state);
        if (entered && previous.has(row.dataset.id) && previous.get(row.dataset.id) !== state) row.classList.add('changed');
      });
      if (!entered && root.querySelector('.row')) {
        entered = true;
        root.classList.add('enter');
        setTimeout(() => root.classList.remove('enter'), 700);
      }
      stamp();
    } else if (event.data.type === 'usage') {
      usage = { containers: event.data.containers || {}, projects: event.data.projects || {} };
      applyUsage();
    }
  });

  root.addEventListener('click', (event) => {
    const target = event.target;
    const global = target.closest('[data-global]');
    if (global) {
      vscode.postMessage({ type: 'global', action: global.dataset.global });
      return;
    }
    const xtab = target.closest('.xtab');
    if (xtab) {
      const kind = xtab.dataset.extra;
      const wasOpen = extras.has(kind);
      extras.clear();
      if (!wasOpen) extras.add(kind);
      apply();
      persist();
      vscode.postMessage({ type: 'extras', extras: [...extras] });
      return;
    }
    const copy = target.closest('[data-copy]');
    if (copy) {
      vscode.postMessage({ type: 'copy', value: copy.dataset.copy });
      return;
    }
    const chip = target.closest('[data-url]');
    if (chip) {
      vscode.postMessage({ type: 'url', url: chip.dataset.url });
      return;
    }
    const button = target.closest('[data-act]');
    const row = target.closest('.row');
    if (button && row) {
      vscode.postMessage({ type: 'action', action: button.dataset.act, kind: row.dataset.kind, id: row.dataset.id });
      return;
    }
    if (row && row.classList.contains('container')) {
      selected = row.dataset.id;
      apply();
      persist();
      vscode.postMessage({ type: 'select', id: selected });
      return;
    }
    const head = target.closest('.phead');
    if (head) {
      const project = head.parentElement;
      const name = project.dataset.name;
      if (isOpen(project)) {
        open.delete(name);
        closed.add(name);
      } else {
        closed.delete(name);
        open.add(name);
      }
      apply();
      persist();
      if (isOpen(project)) {
        index([...project.querySelectorAll('.children .row')]);
        project.classList.add('opening');
        setTimeout(() => project.classList.remove('opening'), 700);
      }
    }
  });

  root.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('row')) {
      event.preventDefault();
      event.target.click();
    }
  });

  const clearSearch = () => {
    search.value = '';
    search.dispatchEvent(new Event('input'));
    search.focus();
  };
  document.getElementById('clear').addEventListener('click', clearSearch);
  document.getElementById('gear').addEventListener('click', () => vscode.postMessage({ type: 'global', action: 'customize' }));
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value !== '') {
      event.preventDefault();
      clearSearch();
    }
  });

  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      vscode.postMessage({ type: 'filter', value: search.value });
      persist();
    }, 120);
  });


  vscode.postMessage({ type: 'ready', filter: search.value, extras: [...extras] });
})();
