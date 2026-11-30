// Loja de recomps: catálogo, instalação, atualização e configuração da cópia do jogo
import { h, icon, glyph, modal, toast, confirmDialog, actionMenu, tr } from './ui.js';
import { focus, focusFirst, onAction, current } from './nav.js';
import { state } from './state.js';

let app = null;
export function bindRecompApp(a) { app = a; }

const CATS = [
  { id: 'all', label: 'Todos' }, { id: 'installed', label: 'Instalados' }, { id: 'updates', label: 'Atualizações' },
  { id: 'Nintendo 64', label: 'Nintendo 64' }, { id: 'GameCube', label: 'GameCube / Wii' }, { id: 'PlayStation', label: 'PlayStation' },
  { id: 'PlayStation 2', label: 'PS2' }, { id: 'PlayStation 4', label: 'PS4' }, { id: 'Xbox 360', label: 'Xbox 360' }, { id: 'PC', label: 'Outros' }
];

function plat(a) {
  const s = `${a.platform || ''} ${a.name} ${a.game} ${a.repo}`.toLowerCase();
  if (/xbox 360|rexglue|xenon|\bx360\b/.test(s)) return 'Xbox 360';
  if (/gamecube|\bwii\b|twilight|dusk|melee|wind waker|metroid ?prime|\bgc\b/.test(s)) return 'GameCube';
  if (/\bps2\b|playstation 2|tenkaichi|\bico\b/.test(s)) return 'PlayStation 2';
  if (/\bps4\b|playstation 4|bloodborne|nitro-fueled|second son|colossus|\bp\.?t\b/.test(s)) return 'PlayStation 4';
  if (/\bps1\b|\bpsx\b|playstation|symphony|crash|silent hill|spyro/.test(s)) return 'PlayStation';
  if (/\bn64\b|nintendo 64|64|zelda|banjo|kart|star ?fox|dk64|perfect dark|goldeneye/.test(s)) return 'Nintendo 64';
  return 'PC';
}

function fmtSize(b) { if (!b) return ''; const mb = b / 1048576; return mb > 1024 ? (mb / 1024).toFixed(1).replace('.', ',') + ' GB' : Math.round(mb) + ' MB'; }

export async function openRecompStore(startId) {
  const m = modal({ cls: 'recomp-layer' });
  let data = { apps: [] }; let cat = 'all'; let query = '';
  const progress = {}; // id -> {phase, loaded, total, message}
  const grid = h('div', { class: 'rc-grid', 'data-rscroll': true, 'data-zone': true, 'data-zone-up': '.rc-head' });
  const chips = h('div', { class: 'rc-chips', 'data-nav-group': 'x' });
  const status = h('span', { class: 'rc-status' });
  const search = h('input', { class: 'rc-search', placeholder: 'Buscar recomp ou jogo…' });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); renderGrid(); });

  const filtered = () => data.apps.filter((a) => {
    if (cat === 'installed' && !a.installed) return false;
    if (cat === 'updates' && !a.update) return false;
    if (!['all', 'installed', 'updates'].includes(cat) && plat(a) !== cat) return false;
    if (query && !`${a.name} ${a.game} ${a.repo} ${a.author}`.toLowerCase().includes(query)) return false;
    return true;
  });

  const renderChips = () => chips.replaceChildren(glyph('lb'), ...CATS.map((c) => {
    const n = c.id === 'all' ? data.apps.length : c.id === 'installed' ? data.apps.filter((a) => a.installed).length : c.id === 'updates' ? data.apps.filter((a) => a.update).length : data.apps.filter((a) => plat(a) === c.id).length;
    if (!n && c.id !== 'all' && c.id !== 'installed') return null;
    return h('button', { class: 'tab' + (cat === c.id ? ' active' : ''), onclick: () => { cat = c.id; renderChips(); renderGrid(); } }, c.label, h('small', null, ' ' + n));
  }).filter(Boolean), glyph('rb'));

  const card = (a) => {
    const p = progress[a.id];
    return h('button', { class: 'rc-card', 'data-rid': a.id, onclick: () => openProject(a) },
      h('div', { class: 'rc-cover' }, a.cover ? h('img', { src: a.cover, loading: 'lazy' }) : h('span', null, a.name)),
      h('div', { class: 'rc-badges' },
        a.installed ? h('span', { class: 'rc-b ok' }, a.update ? 'Atualizar' : 'Instalado') : null,
        a.inRecompLauncher && !a.installed ? h('span', { class: 'rc-b rl' }, 'No RecompLauncher') : null,
        a.ai ? h('span', { class: 'rc-b ai' }, 'IA') : null),
      p && ['download', 'extract', 'release', 'installer', 'prepare'].includes(p.phase) ? h('div', { class: 'rc-prog' }, h('i', { style: { width: pct(p) + '%' } })) : null,
      h('div', { class: 'rc-txt' }, h('b', null, a.name), h('small', null, [a.game, a.version ? 'v' + a.version : ''].filter(Boolean).join(' · '))));
  };
  const pct = (p) => (p.total ? Math.min(100, Math.round(p.loaded / p.total * 100)) : p.phase === 'extract' ? 100 : 5);

  const renderGrid = () => {
    const list = filtered();
    grid.replaceChildren(...(list.length ? list.map(card) : [h('div', { class: 'art-empty' }, data.apps.length ? 'Nada nesta categoria.' : 'Não consegui carregar o catálogo. Verifique a internet e tente atualizar.')]));
  };

  const load = async (force) => {
    status.textContent = tr('Carregando catálogo…');
    try { data = await window.api.recomp.list(force); } catch (e) { data = { apps: [] }; }
    status.textContent = tr(`${data.apps.length} recomps · catálogo ${data.from === 'online' ? 'atualizado' : data.from === 'recomplauncher' ? 'do RecompLauncher (offline)' : 'em cache'}`);
    renderChips(); renderGrid();
    if (startId) { const a = data.apps.find((x) => x.id === startId); if (a) openProject(a); startId = null; }
    else if (m.el.contains(current()) && current() === search && document.body.dataset.input === 'gamepad') { const f = grid.querySelector('.rc-card'); if (f) focus(f); }
  };

  m.el.append(h('div', { class: 'recomp' },
    h('header', { class: 'rc-head', 'data-zone': true, 'data-zone-down': '.rc-grid' },
      h('div', { class: 'rc-title' }, h('h2', null, icon('sparkle'), ' Recomps'), status),
      h('div', { class: 'rc-tools' }, search,
        h('button', { class: 'btn', onclick: () => load(true) }, icon('refresh'), 'Atualizar catálogo'),
        h('button', { class: 'btn', onclick: () => app.openSettings('recomp') }, icon('settings'), 'Configurar'),
        h('button', { class: 'btn', onclick: () => m.close() }, icon('x'), 'Fechar')),
      chips),
    grid,
    h('p', { class: 'rc-foot' }, 'Catálogo do recomplauncher.com. Os programas vêm direto do GitHub de cada projeto e são conferidos pelo checksum. Nenhum arquivo de jogo é baixado: você usa a sua própria cópia.')));

  const offProg = window.api.on.recompProgress((p) => {
    progress[p.id] = p;
    const el = grid.querySelector(`[data-rid="${CSS.escape(p.id)}"]`);
    if (el) {
      let bar = el.querySelector('.rc-prog');
      if (['done', 'error'].includes(p.phase)) { if (bar) bar.remove(); }
      else { if (!bar) { bar = h('div', { class: 'rc-prog' }, h('i')); el.append(bar); } bar.firstChild.style.width = pct(p) + '%'; }
    }
    if (projectView && projectView.id === p.id) projectView.progress(p);
  });
  const unsub = onAction((a) => {
    if (m.closed) { unsub(); offProg(); return false; }
    if (m.el !== document.querySelector('#overlays > .layer:last-child')) return false;
    if (a === 'lb' || a === 'rb') {
      const vis = [...chips.querySelectorAll('.tab')];
      const i = vis.findIndex((x) => x.classList.contains('active'));
      const nx = vis[(i + (a === 'lb' ? -1 : 1) + vis.length) % vis.length];
      if (nx) { nx.click(); const f = grid.querySelector('.rc-card'); if (f) focus(f); }
      return true;
    }
    if (a === 'select') { focus(search); return true; }
    return false;
  });
  await load(false);
  if (!m.el.contains(current())) { const f = grid.querySelector('.rc-card'); if (f) focus(f); else focusFirst(m.el); }

  /* --------------------------- Página do projeto --------------------------- */
  let projectView = null;
  async function openProject(a) {
    const pm = modal({ cls: 'rc-project-layer', onClose: () => { projectView = null; load(false); } });
    const bar = h('div', { class: 'rc-pbar' }, h('i'));
    const msg = h('div', { class: 'rc-pmsg' });
    const actions = h('div', { class: 'rc-actions', 'data-nav-group': 'x' });
    projectView = {
      id: a.id,
      progress(p) {
        msg.textContent = tr(p.message || '');
        bar.classList.toggle('show', !['done', 'error'].includes(p.phase));
        bar.firstChild.style.width = pct(p) + '%';
        if (p.phase === 'download' && p.total) msg.textContent = tr(`Baixando ${fmtSize(p.loaded)} de ${fmtSize(p.total)}`);
        if (p.phase === 'error') msg.textContent = '⚠ ' + tr(p.message);
      }
    };
    const refresh = async () => {
      const list = await window.api.recomp.list(false);
      a = list.apps.find((x) => x.id === a.id) || a;
      const installs = await window.api.recomp.installs();
      const rec = installs[a.id];
      const gameId = 'recomps:' + a.id;
      const busy = progress[a.id] && !['done', 'error'].includes(progress[a.id].phase);
      actions.replaceChildren(...[
        !a.installed || a.update ? h('button', { class: 'pill primary', 'data-autofocus': true, disabled: busy || null, onclick: () => doInstall() }, icon('download'), a.installed ? `Atualizar para v${a.version}` : 'Instalar') : null,
        a.installed ? h('button', { class: 'pill' + (a.update ? '' : ' primary'), 'data-autofocus': a.update ? null : true, onclick: () => { pm.close(); m.close(); app.play({ id: gameId }); } }, icon('play'), 'Jogar') : null,
        a.installed ? h('button', { class: 'pill', onclick: () => setupCopy(a) }, icon('gamepad'), rec && rec.romConfigured ? 'Trocar cópia do jogo' : 'Configurar cópia do jogo') : null,
        a.installed ? h('button', { class: 'pill', onclick: () => moreMenu(a, rec, pm) }, icon('menu'), 'Mais') : null,
        !a.installed ? h('button', { class: 'pill', onclick: () => window.api.app.openExternal(`https://github.com/${a.repo}`) }, icon('link'), 'GitHub') : null].filter(Boolean));
      requestAnimationFrame(() => { if (!pm.el.contains(current())) focusFirst(pm.el); });
    };
    const doInstall = async () => {
      progress[a.id] = { phase: 'release' };
      projectView.progress({ phase: 'release', message: 'Consultando o GitHub…' });
      refresh();
      const r = await window.api.recomp.install(a.id);
      if (!r.ok) { toast(r.error, 'error', 7000); refresh(); return; }
      toast(`${a.name} instalado!`, 'ok');
      await refresh();
      const info = await window.api.recomp.romInfo(a.id);
      if (!info.none && (info.automatic || info.needs)) setupCopy(a);
    };
    pm.el.append(h('div', { class: 'rc-project' },
      h('div', { class: 'rc-hero', style: a.hero || a.cover ? { backgroundImage: `url("${a.hero || a.cover}")` } : {} }),
      h('div', { class: 'rc-shade' }),
      h('div', { class: 'rc-pcontent', 'data-rscroll': true },
        a.logo ? h('img', { class: 'rc-logo', src: a.logo }) : h('h1', { class: 'logo-text' }, a.name),
        h('div', { class: 'rc-meta' }, [a.name !== a.game ? a.name : null, a.game, plat(a), a.version ? 'v' + a.version : null, a.author, fmtSize(a.size)].filter(Boolean).join('  •  ')),
        a.needs ? h('div', { class: 'rc-needs' }, icon('info'), a.needs) : null,
        actions, bar, msg,
        h('p', { class: 'rc-desc' }, a.description || a.blurb || ''),
        h('small', { class: 'rc-repo' }, `github.com/${a.repo}`))));
    await refresh();
    if (progress[a.id]) projectView.progress(progress[a.id]);
  }

  async function moreMenu(a, rec, pm) {
    actionMenu(a.name, [
      { icon: 'gamepad', label: 'Configurar cópia do jogo', action: () => setupCopy(a) },
      { icon: 'monitor', label: 'Escolher o executável', hint: rec && rec.exe ? rec.exe.split(/[\\/]/).pop() : '', action: async () => {
        const f = await window.api.dialog.openFile({ defaultPath: rec && rec.path, filters: [{ name: 'Programas', extensions: ['exe', 'bat', 'cmd'] }] });
        if (f) { await window.api.recomp.setExe(a.id, f); toast('Executável definido', 'ok'); }
      } },
      { icon: 'folder', label: 'Abrir pasta do jogo', action: () => rec && window.api.app.openPath(rec.path) },
      { icon: 'link', label: 'Página no GitHub', action: () => window.api.app.openExternal(`https://github.com/${a.repo}`) },
      { icon: 'refresh', label: 'Reinstalar esta versão', action: async () => { const r = await window.api.recomp.install(a.id); toast(r.ok ? 'Reinstalado' : r.error, r.ok ? 'ok' : 'error'); } },
      { icon: 'trash', label: 'Desinstalar', danger: true, action: async () => {
        const ok = await confirmDialog(`Desinstalar ${a.name}?`, 'A pasta do jogo será apagada, incluindo saves e configurações guardados dentro dela. Saves guardados em AppData ficam.', [{ label: 'Desinstalar', value: true, danger: true }, { label: 'Cancelar', value: false }]);
        if (ok) { await window.api.recomp.uninstall(a.id); toast('Desinstalado', 'ok'); pm.close(); }
      } }
    ]);
  }

  async function setupCopy(a) {
    const info = await window.api.recomp.romInfo(a.id);
    const dm = modal({ cls: 'dialog-layer' });
    const out = h('div', { class: 'rc-setup-out' });
    const pick = async (folder) => {
      const exts = (info.extensions || []).map((e) => e.replace(/^\./, '')).filter(Boolean);
      const p = folder ? await window.api.dialog.openFolder({}) : await window.api.dialog.openFile({ filters: exts.length ? [{ name: 'Cópia do jogo', extensions: exts }, { name: 'Todos', extensions: ['*'] }] : undefined });
      if (!p) return;
      out.replaceChildren(h('div', { class: 'spinner-wrap small' }, h('div', { class: 'spinner' }), h('span', null, 'Configurando…')));
      const r = await window.api.recomp.configureRom(a.id, p);
      if (!r.ok) { out.replaceChildren(h('p', { class: 'rc-err' }, '⚠ ' + r.error)); return; }
      out.replaceChildren(
        ...r.steps.map((s) => h('p', { class: 'rc-ok' }, '✓ ', s)),
        ...r.warnings.map((s) => h('p', { class: 'rc-warn' }, '⚠ ', s)),
        h('div', { class: 'dialog-buttons' },
          h('button', { class: 'btn primary', 'data-autofocus': true, onclick: () => { dm.close(); app.play({ id: 'recomps:' + a.id, name: a.name, installed: true }); } }, icon('play'), 'Jogar agora'),
          h('button', { class: 'btn', onclick: () => dm.close() }, 'Fechar')));
      requestAnimationFrame(() => focusFirst(dm.el));
    };
    dm.el.append(h('div', { class: 'dialog wide' },
      h('h2', null, 'Cópia do jogo — ', a.name),
      info.needs ? h('p', null, info.needs) : null,
      info.what && info.what !== info.needs ? h('p', null, info.what) : null,
      info.note ? h('p', { class: 'muted' }, info.note) : null,
      info.extensions.length ? h('p', { class: 'muted' }, 'Formatos aceitos: ', info.extensions.join(', ')) : null,
      info.romPath ? h('p', { class: 'muted' }, 'Configurado: ', info.romPath) : null,
      info.automatic ? h('p', { class: 'rc-ok' }, '✓ O Orbita configura este jogo sozinho: é só escolher a sua cópia.') : null,
      h('div', { class: 'dialog-buttons' },
        info.kind !== 'folder' ? h('button', { class: 'btn primary', 'data-autofocus': true, onclick: () => pick(false) }, icon('folder'), 'Escolher arquivo') : null,
        info.kind !== 'file' ? h('button', { class: 'btn' + (info.kind === 'folder' ? ' primary' : ''), onclick: () => pick(true) }, icon('folder'), 'Escolher pasta') : null,
        h('button', { class: 'btn', onclick: () => dm.close() }, 'Agora não')),
      out));
    requestAnimationFrame(() => focusFirst(dm.el));
  }
}
