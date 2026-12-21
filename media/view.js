(function () {
  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root');
  const search = document.getElementById('search');
  const saved = vscode.getState() || {};
  const open = new Set(saved.open || []);
  const closed = new Set(saved.closed || []);
  let selected = saved.selected || '';
  let timer;

  const persist = () => vscode.setState({ open: [...open], closed: [...closed], selected, filter: search.value });

  const isOpen = (project) => {
    const name = project.dataset.name;
    if (open.has(name)) return true;
    if (closed.has(name)) return false;
    return project.dataset.default === 'open';
  };

  const apply = () => {
    root.querySelectorAll('.project').forEach((project) => project.classList.toggle('collapsed', !isOpen(project)));
    root.querySelectorAll('.container').forEach((row) => row.classList.toggle('selected', row.dataset.id === selected));
  };

  search.value = saved.filter || '';

  window.addEventListener('message', (event) => {
    if (event.data.type === 'render') {
      root.innerHTML = event.data.html;
      apply();
    }
  });

  root.addEventListener('click', (event) => {
    const target = event.target;
    const global = target.closest('[data-global]');
    if (global) {
      vscode.postMessage({ type: 'global', action: global.dataset.global });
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
    }
  });

  root.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('row')) {
      event.preventDefault();
      event.target.click();
    }
  });

  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      vscode.postMessage({ type: 'filter', value: search.value });
      persist();
    }, 120);
  });


  vscode.postMessage({ type: 'ready', filter: search.value });
})();
