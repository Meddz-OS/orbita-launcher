// Telas sobrepostas: detalhes, opções, seletor de artes, edição, adicionar jogo, busca, filtros, menu
import { h, icon, glyph, modal, toast, confirmDialog, actionMenu, textField, choice, toggle, field, fmtPlaytime, fmtDate, SOURCE_LABEL, groupLabel, groupAbbr, osk, tr } from './ui.js';
import { focus, focusFirst, onAction, current, input } from './nav.js';
import { state, mediaUrl, gameById, platforms, sources, collections, STATUSES, statusById, SORTS, copiesOf } from './state.js';
import { openSaves } from './saves.js';
import { achBox } from './achievements.js';
import { shotsStrip, openGallery, openEmuOverride } from './gallery.js';
import { openStats } from './stats.js';
import { gameCollections, openCollections, countIn } from './collections.js';
import { art, logo } from './themes.js';
import { locale } from './i18n.js';

let app = null;
export function bindApp(a) { app = a; }

/* ================================ DETALHES ================================ */
export function openDetails(g) {
  const m = modal({ cls: 'details-layer', onClose: () => app.music.resume('video') });
  const render = () => {
    g = gameById(g.id) || g;
    const hero = mediaUrl(g, 'hero') || mediaUrl(g, 'cover');
    const running = state.running.has(g.id);
    const copies = copiesOf(g);
    const desc = h('div', { class: 'd-desc focusable', tabindex: '-1', 'data-rscroll': true }, g.meta.description || 'Sem descrição. Use “Mais › Buscar informações online” para baixar.');
    const content = h('div', { class: 'details' },
      h('div', { class: 'd-hero', style: hero ? { backgroundImage: `url("${hero}")` } : {} }),
      h('div', { class: 'd-shade' }),
      h('button', { class: 'icon-btn d-close', onclick: () => m.close() }, icon('back')),
      h('div', { class: 'd-content' },
        h('div', { class: 'd-left' },
          logo(g, 'd-logo'),
          h('div', { class: 'd-meta' }, [SOURCE_LABEL[g.source] || g.source, g.platform, g.meta.releaseYear, g.installed ? null : 'Não instalado'].filter(Boolean).join('  •  ')),
          copies.length ? h('div', { class: 'd-copies', 'data-nav-group': 'x' }, h('span', null, 'Também em'),
            copies.map((c) => h('button', { class: 'pill small', onclick: () => copyActions(c, m) }, h('b', null, groupAbbr(c.source)), SOURCE_LABEL[c.source] || c.source, c.installed ? null : h('small', null, ' · não instalado')))) : null,
          h('div', { class: 'd-actions', 'data-nav-group': 'x' },
            h('button', { class: 'pill primary', 'data-autofocus': true, onclick: () => running ? app.stop(g) : app.play(g) }, icon(running ? 'stop' : g.installed ? 'play' : 'download'), running ? 'Parar' : g.installed ? 'Jogar' : 'Instalar'),
            h('button', { class: 'pill', onclick: async () => { await app.update(g.id, { favorite: !g.favorite }); render(); } }, icon(g.favorite ? 'starFill' : 'star'), g.favorite ? 'Favorito' : 'Favoritar'),
            h('button', { class: 'pill' + (g.status ? ' st-' + g.status : ''), onclick: () => pickStatus(g, m) }, icon((statusById(g.status) || { icon: 'list' }).icon), statusById(g.status) ? statusById(g.status).label : 'Status'),
            h('button', { class: 'pill', onclick: () => openArtPicker(g, 'cover') }, icon('image'), 'Artes'),
            h('button', { class: 'pill', onclick: () => openEditor(g) }, icon('edit'), 'Editar'),
            h('button', { class: 'pill', onclick: () => gameOptions(g, { fromDetails: m }) }, icon('menu'), 'Mais')),
          h('div', { class: 'd-stats' },
            stat('Tempo jogado', fmtPlaytime([g, ...copies].reduce((a, x) => a + (x.playtime || 0), 0))), stat('Última vez', fmtDate(Math.max(...[g, ...copies].map((x) => x.lastPlayed || 0)) || null)),
            stat('Sessões', String(g.playCount || 0)), g.meta.rating ? stat('Nota', `${g.meta.rating}/100`) : null,
            g.userRating ? stat('Sua nota', '★'.repeat(g.userRating) + '☆'.repeat(5 - g.userRating)) : null),
          achBox(g),
          hltbBox(g),
          shotsStrip(g),
          desc),
        h('div', { class: 'd-right' },
          art(g, 'cover', 'd-cover'),
          h('dl', { class: 'd-info' },
            info('Desenvolvedora', g.meta.developer), info('Publicadora', g.meta.publisher),
            info('Gêneros', (g.meta.genres || []).join(', ')), info('Plataforma', g.platform),
            info('Loja / origem', SOURCE_LABEL[g.source] || g.source), info('Adicionado', new Date(g.added).toLocaleDateString(locale())),
            g.installDir ? info('Pasta', g.installDir) : null))));
    const vurl = state.settings.appearance.videoBackgrounds && mediaUrl(g, 'video');
    if (vurl) {
      const v = h('video', { class: 'd-video', src: vurl, loop: true, playsinline: true });
      v.muted = !state.settings.appearance.videoSound; v.volume = 0.6;
      setTimeout(() => { if (v.isConnected) v.play().then(() => { v.classList.add('show'); if (!v.muted) app.music.pause('video'); }).catch(() => {}); }, 1200);
      content.querySelector('.d-hero').append(v);
    }
    m.el.replaceChildren(content, hints([['x', 'Jogar'], ['y', 'Opções'], ['b', 'Voltar']]));
    requestAnimationFrame(() => focusFirst(m.el));
  };
  const unsub = onAction((a) => {
    if (m.closed) { unsub(); return false; }
    if (!m.el.isConnected || m.el !== document.querySelector('#overlays > .layer:last-child')) return false;
    const c = current();
    if (c && c.classList.contains('d-desc') && (a === 'up' || a === 'down')) {
      const before = c.scrollTop;
      c.scrollTop += a === 'down' ? 140 : -140;
      if (c.scrollTop !== before) return true;
    }
    if (a === 'x') { state.running.has(g.id) ? app.stop(g) : app.play(g); return true; }
    if (a === 'y') { gameOptions(g, { fromDetails: m }); return true; }
    return false;
  });
  m._render = render;
  m._gameId = g.id;
  openDetails.current = m;
  render();
  return m;
}
/** Ações de uma cópia do jogo em outra loja (mostrada em "Também em"). */
function copyActions(c, details) {
  const store = SOURCE_LABEL[c.source] || c.source;
  actionMenu(`${c.name} — ${store}`, [
    { icon: c.installed ? 'play' : 'download', label: c.installed ? `Jogar pela ${store}` : `Instalar pela ${store}`, action: () => app.play(c) },
    { icon: 'info', label: 'Ver os detalhes desta cópia', action: () => { if (details) details.close(); openDetails(c); } },
    { icon: 'x', label: 'Não juntar esta cópia', hint: 'Ela volta a aparecer separada', action: async () => { await app.update(c.id, { noMerge: true }); app.render(); if (details && details._render) details._render(); } }
  ]);
}

/** Escolher o status do jogo (jogando, na fila, zerado…). */
export function pickStatus(g, details) {
  const set = async (status) => { await app.update(g.id, { status }); if (details && details._render) details._render(); };
  actionMenu('Status — ' + g.name, [
    ...STATUSES.map((s) => ({ icon: s.icon, label: s.label, hint: g.status === s.id ? 'Atual' : null, action: () => set(s.id) })),
    g.status ? { icon: 'x', label: 'Tirar o status', action: () => set('') } : null
  ]);
}
/** Sua nota para o jogo, de 1 a 5 estrelas. */
export function pickRating(g, details) {
  const set = async (userRating) => { await app.update(g.id, { userRating }); if (details && details._render) details._render(); };
  actionMenu('Sua nota — ' + g.name, [
    ...[5, 4, 3, 2, 1].map((n) => ({ icon: 'starFill', label: '★'.repeat(n) + '☆'.repeat(5 - n), hint: g.userRating === n ? 'Atual' : null, action: () => set(n) })),
    g.userRating ? { icon: 'x', label: 'Tirar a nota', action: () => set(0) } : null
  ]);
}

/* ----------------------- Tempo para zerar (HowLongToBeat) ----------------------- */
const fmtH = (n) => `${Number(n).toLocaleString(locale(), { maximumFractionDigits: 1 })} h`;
function hltbContent(g) {
  const x = g.hltb;
  if (!x || !x.checked) return state.settings.metadata.hltb === false ? null : h('span', { class: 'muted' }, 'Buscando o tempo para zerar…');
  if (!x.found) return null;
  return [
    h('div', { class: 'd-hltb-title' }, 'Tempo para zerar', h('small', null, ' · HowLongToBeat')),
    h('div', { class: 'd-hltb-row' },
      x.main ? stat('História', fmtH(x.main)) : null,
      x.mainExtra ? stat('História + extras', fmtH(x.mainExtra)) : null,
      x.complete ? stat('100%', fmtH(x.complete)) : null)
  ];
}
/** Caixa do tempo para zerar nos detalhes; busca na hora se ainda não tem e se atualiza sozinha. */
function hltbBox(g) {
  const box = h('div', { class: 'd-hltb' }, hltbContent(g));
  if (!(g.hltb && g.hltb.checked) && state.settings.metadata.hltb !== false) {
    window.api.hltb.fetch([g.id]);
    const off = window.api.on.gameUpdated((u) => {
      if (!box.isConnected) { off(); return; }
      if (u && u.id === g.id && u.hltb && u.hltb.checked) { box.replaceChildren(...[].concat(hltbContent(u) || [])); off(); }
    });
    setTimeout(() => { if (box.isConnected && !(gameById(g.id).hltb || {}).checked) box.replaceChildren(); off(); }, 45000);
  }
  return box;
}

function stat(label, value) { return h('div', { class: 'd-stat' }, h('span', null, label), h('b', null, value)); }
function info(label, value) { return value ? [h('dt', null, label), h('dd', null, value)] : null; }

export function hints(list) {
  return h('div', { class: 'hints' }, list.map(([b, t]) => h('span', { class: 'hint' }, glyph(b), t)));
}

/* ============================ OPÇÕES DO JOGO ============================ */
export function gameOptions(g, opts = {}) {
  g = gameById(g.id) || g;
  const running = state.running.has(g.id);
  actionMenu(g.name, [
    { icon: running ? 'stop' : 'play', label: running ? 'Parar jogo' : (g.installed ? 'Jogar' : 'Instalar'), action: () => running ? app.stop(g) : app.play(g) },
    !opts.fromDetails ? { icon: 'info', label: 'Detalhes', action: () => openDetails(g) } : null,
    { icon: g.favorite ? 'starFill' : 'star', label: g.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos', action: () => app.update(g.id, { favorite: !g.favorite }) },
    { icon: (statusById(g.status) || { icon: 'list' }).icon, label: 'Status…', hint: statusById(g.status) ? statusById(g.status).label : 'Jogando, na fila, zerado…', action: () => pickStatus(g, opts.fromDetails) },
    { icon: 'starFill', label: 'Sua nota…', hint: g.userRating ? '★'.repeat(g.userRating) : 'De 1 a 5 estrelas', action: () => pickRating(g, opts.fromDetails) },
    g.noMerge ? { icon: 'link', label: 'Juntar com as outras lojas de novo', action: async () => { await app.update(g.id, { noMerge: false }); app.render(); } } : null,
    { icon: 'clock', label: 'Buscar o tempo para zerar de novo', hint: 'HowLongToBeat', action: async () => { await window.api.hltb.fetch([g.id], true); toast('Buscando no HowLongToBeat…'); } },
    g.launch && g.launch.type === 'emulator' ? { icon: 'gamepad', label: 'Emulador e core…', hint: g.emuOverride && (g.emuOverride.emulatorId || g.emuOverride.core) ? 'Escolhido para este jogo' : 'Usar outro emulador ou core só neste jogo', action: () => openEmuOverride(g) } : null,
    { icon: 'image', label: 'Prints', hint: 'Galeria de capturas do jogo', action: () => openGallery(g) },
    { icon: 'save', label: 'Saves e backups', hint: 'Guardar ou restaurar os saves', action: () => openSaves(g) },
    { icon: 'bookmark', label: 'Coleções…', hint: 'Pôr ou tirar este jogo de uma coleção', action: () => gameCollections(g) },
    g.source === 'recomps' ? { icon: 'sparkle', label: 'Configurar cópia do jogo / atualizar', action: () => app.openRecomp(g.sourceId) } : null,
    { icon: 'image', label: 'Escolher capa, fundo, logo e ícone', action: () => openArtPicker(g, 'cover') },
    { icon: 'monitor', label: 'Escolher vídeo de fundo', hint: g.media && g.media.video ? 'definido' : '', action: () => openArtPicker(g, 'video') },
    { icon: 'refresh', label: 'Baixar artes e informações novamente', hint: 'Mantém as artes escolhidas manualmente', action: async () => { await window.api.metadata.fetch([g.id], { force: true }); toast('Atualizando metadados de ' + g.name); } },
    { icon: 'search', label: 'Buscar informações online…', action: () => searchInfoDialog(g) },
    { icon: 'edit', label: 'Editar jogo', action: () => openEditor(g) },
    g.installDir ? { icon: 'folder', label: 'Abrir pasta do jogo', action: () => window.api.game.openFolder(g.id) } : null,
    { icon: g.hidden ? 'eye' : 'eyeOff', label: g.hidden ? 'Mostrar na biblioteca' : 'Ocultar da biblioteca', action: () => app.update(g.id, { hidden: !g.hidden }) },
    { icon: 'trash', label: 'Remover da biblioteca', danger: true, action: async () => {
      const ok = await confirmDialog('Remover jogo?', `“${g.name}” sai da biblioteca do launcher (os arquivos do jogo não são apagados). Jogos de lojas voltam na próxima sincronização — para escondê-los use “Ocultar”.`, [{ label: 'Remover', value: true, danger: true }, { label: 'Cancelar', value: false }]);
      if (ok) { await window.api.library.remove(g.id); if (opts.fromDetails) opts.fromDetails.close(); app.reload(); }
    } }
  ]);
}

/* ============================= SELETOR DE ARTES ============================= */
const KINDS = [
  { id: 'cover', label: 'Capa' }, { id: 'hero', label: 'Fundo' }, { id: 'logo', label: 'Logo' },
  { id: 'icon', label: 'Ícone' }, { id: 'wide', label: 'Banner' }, { id: 'video', label: 'Vídeo' }
];
export function openArtPicker(g, kind = 'cover') {
  const m = modal({ cls: 'art-layer' });
  let cur = kind; let token = 0;
  const grid = h('div', { class: 'art-grid', 'data-rscroll': true });
  const tabs = h('div', { class: 'art-tabs' });
  const label = h('span', { class: 'art-src' });
  const load = async () => {
    const my = ++token;
    tabs.replaceChildren(glyph('lb'), ...KINDS.map((k) => h('button', { class: 'tab' + (k.id === cur ? ' active' : ''), onclick: () => { cur = k.id; load(); } }, k.label)), glyph('rb'));
    grid.className = `art-grid art-grid-${cur}`;
    grid.replaceChildren(h('div', { class: 'spinner-wrap' }, h('div', { class: 'spinner' }), h('span', null, 'Buscando no SteamGridDB e outras fontes…')));
    let list = [];
    try { list = await window.api.metadata.options(g.id, cur); } catch (e) { list = []; }
    if (my !== token) return;
    const gg = gameById(g.id) || g;
    label.textContent = tr(list[0] && list[0].sgdbId ? `SteamGridDB #${list[0].sgdbId}` : (state.settings.metadata.sgdbKey ? 'Jogo não encontrado no SteamGridDB' : 'Sem chave do SteamGridDB (Configurações › Metadados)'));
    const curUrl = mediaUrl(gg, cur);
    const items = [];
    if (curUrl) items.push(h('div', { class: 'art-opt current' }, cur === 'video' ? h('video', { src: curUrl, muted: true, autoplay: true, loop: true, playsinline: true }) : h('img', { src: curUrl }), h('span', { class: 'art-opt-src' }, 'Atual')));
    for (const o of list) {
      const thumb = o.thumb || o.url || (o.file ? 'media://file/' + encodeURIComponent(o.file) : '');
      const el = h('button', {
        class: 'art-opt', title: [o.source, o.style, o.author].filter(Boolean).join(' · '),
        onclick: async () => {
          el.classList.add('loading');
          try {
            const ng = await window.api.media.set(g.id, cur, { url: o.url, file: o.file, exeIcon: o.exeIcon });
            app.replaceGame(ng);
            toast('Arte aplicada', 'ok', 1800);
            grid.querySelectorAll('.art-opt.chosen').forEach((x) => x.classList.remove('chosen'));
            el.classList.add('chosen');
          } catch (e) { toast('Falha ao baixar a imagem', 'error'); }
          el.classList.remove('loading');
        }
      }, thumb ? h('img', { src: thumb, loading: 'lazy', onerror: (ev) => { const b = ev.target.closest('.art-opt'); if (b) b.remove(); } }) : icon('monitor', 'big'), cur === 'video' ? h('span', { class: 'play-mark' }, '▶') : null,
      h('span', { class: 'art-opt-src' }, o.source + (o.title ? ' · ' + o.title : '') + (o.animated ? ' · animada' : '') + (o.width ? ` · ${o.width}×${o.height}` : '')));
      items.push(el);
    }
    if (!list.length) items.push(h('div', { class: 'art-empty' }, cur === 'video' ? 'Nenhum trailer encontrado. Use “Arquivo local” para escolher um vídeo (MP4 ou WEBM) do seu PC, ou “URL” com o link direto de um vídeo.' : 'Nenhuma opção encontrada. Tente “Buscar outro jogo”, um arquivo local ou uma URL.'));
    grid.replaceChildren(...items);
    const first = grid.querySelector('button.art-opt');
    if (first && m.el.contains(current()) === false) focus(first);
  };
  m.el.append(h('div', { class: 'art-picker' },
    h('header', null, h('h2', null, 'Artes — ', g.name), label),
    tabs,
    h('div', { class: 'art-tools' },
      h('button', { class: 'btn', 'data-autofocus': true, onclick: () => sgdbSearch(g, () => load()) }, icon('search'), 'Buscar outro jogo no SteamGridDB'),
      h('button', { class: 'btn', onclick: async () => {
        const f = await window.api.dialog.openFile({ filters: cur === 'video' ? [{ name: 'Vídeos', extensions: ['mp4', 'webm', 'm4v', 'mkv', 'mov'] }] : [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'ico'] }] });
        if (f) { app.replaceGame(await window.api.media.set(g.id, cur, { file: f })); toast('Arte aplicada', 'ok'); load(); }
      } }, icon('folder'), 'Arquivo local'),
      h('button', { class: 'btn', onclick: () => promptText('Colar URL da imagem', '', async (url) => {
        if (!url) return;
        try { app.replaceGame(await window.api.media.set(g.id, cur, { url })); toast('Arte aplicada', 'ok'); load(); } catch (_) { toast('Não foi possível baixar essa URL', 'error'); }
      }) }, icon('link'), 'URL'),
      h('button', { class: 'btn', onclick: async () => { app.replaceGame(await window.api.media.clear(g.id, cur)); load(); } }, icon('trash'), 'Remover')),
    grid,
    hints([['lb', ''], ['rb', 'Tipo de arte'], ['a', 'Aplicar'], ['b', 'Fechar']])));
  const unsub = onAction((a) => {
    if (m.closed) { unsub(); return false; }
    if (m.el !== document.querySelector('#overlays > .layer:last-child')) return false;
    if (a === 'lb' || a === 'rb') {
      const i = KINDS.findIndex((k) => k.id === cur);
      cur = KINDS[(i + (a === 'lb' ? -1 : 1) + KINDS.length) % KINDS.length].id;
      load();
      return true;
    }
    return false;
  });
  requestAnimationFrame(() => focusFirst(m.el));
  load();
}

function sgdbSearch(g, done) {
  if (!state.settings.metadata.sgdbKey) { toast('Adicione sua chave do SteamGridDB em Configurações › Metadados', 'error', 5000); return; }
  const m = modal({ cls: 'dialog-layer' });
  const results = h('div', { class: 'menu-list', 'data-nav-group': 'y' });
  const tf = textField('Nome do jogo', g.name, async (v) => run(v));
  const run = async (term) => {
    results.replaceChildren(h('div', { class: 'spinner-wrap small' }, h('div', { class: 'spinner' })));
    const list = await window.api.metadata.searchSgdb(term);
    results.replaceChildren(...(list.length ? list.slice(0, 20).map((r) => h('button', {
      class: 'menu-item', onclick: async () => { await window.api.metadata.setSgdbGame(g.id, r.id); m.close(); done(); }
    }, h('span', null, r.name), h('small', null, [r.release_date ? new Date(r.release_date * 1000).getFullYear() : '', r.verified ? '✔ verificado' : ''].filter(Boolean).join(' · ')))) : [h('div', { class: 'art-empty' }, 'Nada encontrado.')]));
  };
  m.el.append(h('div', { class: 'dialog wide' }, h('h2', null, 'Buscar no SteamGridDB'), tf, results));
  requestAnimationFrame(() => focusFirst(m.el));
  run(g.name);
}

export function promptText(title, value, cb, opts = {}) {
  const m = modal({ cls: 'dialog-layer' });
  let v = value;
  const tf = textField(title, value, (x) => { v = x; }, opts);
  m.el.append(h('div', { class: 'dialog wide' }, h('h2', null, title), tf,
    h('div', { class: 'dialog-buttons' },
      h('button', { class: 'btn primary', onclick: () => { v = tf.input.value; m.close(); cb(v); } }, 'OK'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'))));
  requestAnimationFrame(() => { focus(tf.input); if (input.lastDevice === 'gamepad') osk(tf.input); });
}

/* =========================== BUSCAR INFORMAÇÕES =========================== */
function searchInfoDialog(g) {
  const m = modal({ cls: 'dialog-layer' });
  const results = h('div', { class: 'info-results', 'data-nav-group': 'y', 'data-rscroll': true });
  const tf = textField('Nome do jogo', g.name, (v) => run(v));
  const run = async (term) => {
    results.replaceChildren(h('div', { class: 'spinner-wrap small' }, h('div', { class: 'spinner' })));
    const list = await window.api.metadata.searchInfo(term);
    results.replaceChildren(...(list.length ? list.map((r) => h('button', {
      class: 'info-item', onclick: async () => {
        m.close();
        const alsoArt = r.source === 'Steam' ? await confirmDialog('Atualizar artes também?', 'Usar esse jogo da Steam como referência para baixar capa, fundo e logo novamente?', [{ label: 'Sim, artes e informações', value: true, primary: true }, { label: 'Só informações', value: false }]) : false;
        const ng = await window.api.metadata.applyInfo(g.id, Object.assign({}, r, { alsoArt: !!alsoArt }));
        app.replaceGame(ng); toast('Informações atualizadas', 'ok');
      }
    }, r.image ? h('img', { src: r.image }) : h('span', { class: 'info-noimg' }), h('div', null, h('b', null, r.name), h('small', null, [r.source, r.year].filter(Boolean).join(' · '))))) : [h('div', { class: 'art-empty' }, 'Nada encontrado. Para mais fontes, configure o IGDB em Configurações › Metadados.')]));
  };
  m.el.append(h('div', { class: 'dialog wide' }, h('h2', null, 'Buscar informações online'), tf, results));
  requestAnimationFrame(() => focusFirst(m.el));
  run(g.name);
}

/* ================================ EDITOR ================================ */
export async function openEditor(g, opts = {}) {
  g = gameById(g.id) || g;
  const d = JSON.parse(JSON.stringify(g));
  const edited = {};
  const s = state.settings;
  const m = modal({ cls: 'editor-layer' });
  const emus = s.emulators || [];
  const plats = await window.api.emulators.platforms();
  const L = d.launch;

  const launchBox = h('div', { class: 'launch-box' });
  const renderLaunch = () => {
    const kids = [];
    if (L.type === 'exe') {
      kids.push(textField('Executável / atalho', L.target, (v) => { L.target = v; edited.launch = true; }, { browse: 'file', filters: [{ name: 'Programas', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd'] }, { name: 'Todos', extensions: ['*'] }] }));
      kids.push(textField('Argumentos', L.args, (v) => { L.args = v; edited.launch = true; }));
      kids.push(textField('Pasta de trabalho', L.workingDir, (v) => { L.workingDir = v; edited.launch = true; }, { browse: 'folder' }));
    } else if (L.type === 'url') {
      kids.push(textField('URL / protocolo', L.url, (v) => { L.url = v; edited.launch = true; }, { help: 'Ex.: steam://rungameid/123, uplay://launch/…, shell:AppsFolder\\…' }));
    } else if (L.type === 'emulator') {
      kids.push(choice('Emulador', emus.length ? emus.map((e) => ({ value: e.id, label: e.name })) : [{ value: '', label: 'Nenhum emulador configurado' }], L.emulatorId, (v) => { L.emulatorId = v; edited.launch = true; }));
      kids.push(textField('Arquivo da ROM / jogo', L.romPath, (v) => { L.romPath = v; edited.launch = true; }, { browse: 'file' }));
      kids.push(textField('Argumentos (opcional, substitui os do emulador)', L.args, (v) => { L.args = v; edited.launch = true; }, { help: 'Variáveis: {rom} {romName} {romDir} {emuDir} {core}' }));
      kids.push(choice('Sistema', plats.map((p) => ({ value: p.id, label: p.name })), (d.extra && d.extra.platformId) || 'other', (v) => { d.extra = Object.assign({}, d.extra, { platformId: v }); d.platform = plats.find((p) => p.id === v).name; edited.platform = true; }));
    }
    launchBox.replaceChildren(...kids);
  };
  renderLaunch();

  const form = h('div', { class: 'form', 'data-rscroll': true },
    h('h2', null, opts.isNew ? 'Novo jogo' : 'Editar jogo'),
    textField('Nome', d.name, (v) => { d.name = v; edited.name = true; }),
    textField('Plataforma', d.platform, (v) => { d.platform = v; edited.platform = true; }),
    choice('Como abrir', [{ value: 'exe', label: 'Executável' }, { value: 'url', label: 'URL / protocolo da loja' }, { value: 'emulator', label: 'Emulador' }], L.type, (v) => { L.type = v; edited.launch = true; renderLaunch(); }),
    launchBox,
    textField('Descrição', d.meta.description, (v) => { d.meta.description = v; edited.description = true; }, { multiline: true, rows: 5 }),
    textField('Gêneros (separados por vírgula)', (d.meta.genres || []).join(', '), (v) => { d.meta.genres = v.split(',').map((x) => x.trim()).filter(Boolean); edited.genres = true; }),
    h('div', { class: 'form-cols' },
      textField('Desenvolvedora', d.meta.developer, (v) => { d.meta.developer = v; edited.developer = true; }),
      textField('Publicadora', d.meta.publisher, (v) => { d.meta.publisher = v; edited.publisher = true; }),
      textField('Ano', d.meta.releaseYear, (v) => { d.meta.releaseYear = v; edited.releaseYear = true; })),
    textField('Pasta de instalação (usada para medir o tempo de jogo)', d.installDir, (v) => { d.installDir = v; }, { browse: 'folder' }),
    textField('Música do jogo (toca quando ele está em foco)', d.music || '', (v) => { d.music = v; }, { browse: 'file', filters: [{ name: 'Áudio', extensions: ['mp3', 'ogg', 'flac', 'wav', 'm4a', 'opus'] }], help: 'O arquivo é copiado para a pasta do launcher.' }),
    h('div', { class: 'dialog-buttons sticky' },
      h('button', { class: 'btn primary', onclick: async () => {
        const patch = { name: d.name, platform: d.platform, launch: L, meta: d.meta, installDir: d.installDir, extra: d.extra, userEdited: edited };
        let ng = await window.api.library.update(g.id, patch);
        if ((d.music || '') !== (g.music || '')) ng = await window.api.music.setGameMusic(g.id, d.music || '');
        app.replaceGame(ng); m.close(); toast('Jogo salvo', 'ok');
        if (opts.isNew) window.api.metadata.fetch([g.id], { force: false });
      } }, icon('check'), 'Salvar'),
      h('button', { class: 'btn', onclick: () => searchInfoDialog(g) }, icon('search'), 'Buscar informações'),
      h('button', { class: 'btn', onclick: () => openArtPicker(g, 'cover') }, icon('image'), 'Artes'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar')));
  m.el.append(h('div', { class: 'editor' }, form));
  requestAnimationFrame(() => focusFirst(m.el));
}

/* ============================= ADICIONAR JOGO ============================= */
export function addGameMenu() {
  actionMenu('Adicionar jogos', [
    { icon: 'monitor', label: 'Jogo do PC (executável ou atalho)', hint: '.exe, .lnk, .url, .bat', action: addExe },
    { icon: 'gamepad', label: 'Jogo de emulador (ROM)', hint: 'Escolha a ROM e o emulador', action: addRom },
    { icon: 'folder', label: 'Escanear uma pasta de jogos (uma vez)', hint: 'Detecta o executável de cada subpasta', action: scanOnce },
    { icon: 'refresh', label: 'Monitorar uma pasta de jogos', hint: 'Re-escaneada a cada sincronização', action: watchFolder },
    { icon: 'cpu', label: 'Configurar emuladores e pastas de ROMs', action: () => app.openSettings('emulators') },
    { icon: 'sparkle', label: 'Instalar recomps (loja)', action: () => app.openRecomp() }
  ]);
}

async function addExe() {
  const f = await window.api.dialog.openFile({ filters: [{ name: 'Programas', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd'] }] });
  if (!f) return;
  const base = f.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/[._-]+/g, ' ');
  const g = await window.api.library.addManual({ name: base, launch: { type: 'exe', target: f, workingDir: f.replace(/[\\/][^\\/]+$/, '') } });
  app.replaceGame(g);
  openEditor(g, { isNew: true });
}

async function addRom() {
  const emus = state.settings.emulators || [];
  if (!emus.length) {
    const go = await confirmDialog('Nenhum emulador configurado', 'Adicione um emulador primeiro (RetroArch, Dolphin, PCSX2, etc.).', [{ label: 'Configurar agora', value: true, primary: true }, { label: 'Cancelar', value: false }]);
    if (go) app.openSettings('emulators');
    return;
  }
  const f = await window.api.dialog.openFile({});
  if (!f) return;
  const plats = await window.api.emulators.platforms();
  const emu = emus[0];
  const platId = (emu.platforms && emu.platforms[0]) || 'other';
  const name = f.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/\s*[([][^)\]]*[)\]]/g, '').trim();
  const g = await window.api.library.addManual({
    name, source: 'emulator', platform: (plats.find((p) => p.id === platId) || {}).name || 'Outro',
    installDir: f.replace(/[\\/][^\\/]+$/, ''), launch: { type: 'emulator', emulatorId: emu.id, romPath: f }
  });
  await window.api.library.update(g.id, { extra: { platformId: platId, romFile: f.split(/[\\/]/).pop() } });
  app.replaceGame(await window.api.library.get(g.id));
  openEditor(g, { isNew: true });
}

async function scanOnce() {
  const dir = await window.api.dialog.openFolder({});
  if (!dir) return;
  const found = await window.api.library.scanFolder(dir);
  if (!found.length) { toast('Nenhum executável encontrado nessa pasta', 'error'); return; }
  const sel = new Set(found.map((_, i) => i));
  const m = modal({ cls: 'dialog-layer' });
  const list = h('div', { class: 'check-list', 'data-nav-group': 'y', 'data-rscroll': true }, found.map((f, i) => {
    const b = h('button', { class: 'check-item on', onclick: () => { sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('on'); } },
      h('span', { class: 'box' }, icon('check')), h('div', null, h('b', null, f.name), h('small', null, f.launch.target)));
    return b;
  }));
  m.el.append(h('div', { class: 'dialog wide' }, h('h2', null, `${found.length} jogos encontrados`), h('p', null, 'Desmarque o que não é jogo. Você pode editar os nomes depois.'), list,
    h('div', { class: 'dialog-buttons' },
      h('button', { class: 'btn primary', onclick: async () => {
        const n = await window.api.library.addMany(found.filter((_, i) => sel.has(i)));
        m.close(); toast(`${n} jogos adicionados — baixando artes…`, 'ok'); app.reload();
      } }, icon('plus'), 'Adicionar selecionados'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'))));
  requestAnimationFrame(() => focusFirst(m.el));
}

async function watchFolder() {
  const dir = await window.api.dialog.openFolder({});
  if (!dir) return;
  const folders = [...(state.settings.integrations.folders || []), { path: dir }];
  state.settings = await window.api.settings.set({ integrations: { folders } });
  toast('Pasta adicionada. Sincronizando…', 'ok');
  app.sync();
}

/* ================================= BUSCA ================================= */
export function openSearch() {
  const m = modal({ cls: 'search-layer' });
  const results = h('div', { class: 'search-results', 'data-rscroll': true });
  const inp = h('input', { class: 'search-input', placeholder: 'Buscar jogos, gêneros, plataformas…', value: state.filter.search || '' });
  const run = () => {
    const q = inp.value.trim().toLowerCase();
    const list = state.games.filter((g) => !g.hidden || state.settings.general.showHidden)
      .filter((g) => !q || `${g.name} ${(g.meta.genres || []).join(' ')} ${g.platform} ${SOURCE_LABEL[g.source] || ''}`.toLowerCase().includes(q))
      .sort((a, b) => (b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)) || b.lastPlayed - a.lastPlayed)
      .slice(0, 60);
    results.replaceChildren(...list.map((g) => h('div', { class: 'card card-cover focusable', tabindex: '-1', 'data-id': g.id, onclick: () => { m.close(); openDetails(g); } }, art(g, 'cover'), h('div', { class: 'card-name' }, g.name))));
    if (!list.length) results.append(h('div', { class: 'art-empty' }, 'Nenhum resultado.'));
  };
  inp.addEventListener('input', run);
  m.el.append(h('div', { class: 'search' },
    h('div', { class: 'search-bar' }, icon('search'), inp,
      h('button', { class: 'btn small', onclick: () => { app.setFilter({ search: inp.value.trim() }); app.setTab('all'); m.close(); } }, icon('filter'), 'Filtrar biblioteca')),
    results, hints([['a', 'Abrir / digitar'], ['b', 'Fechar']])));
  run();
  requestAnimationFrame(() => { focus(inp); if (input.lastDevice === 'gamepad') osk(inp, { live: true }); });
}

/* ================================= FILTROS ================================= */
export function openFilter() {
  const m = modal({ cls: 'dialog-layer' });
  const isSys = (k) => !!k && k.startsWith('sys:');
  const keyOf = (g) => (g.source === 'emulator' ? 'sys:' + (g.platform || 'Outro') : g.source);
  const build = () => {
    const f = state.filter;
    const keys = sources();
    const count = (k) => state.games.filter((g) => keyOf(g) === k && (!g.hidden || state.settings.general.showHidden)).length;
    const pick = (k) => { app.setFilter({ source: f.source === k ? null : k, platform: null }); rebuild('[data-k="' + (k || '') + '"]'); };
    const chip = (k, label, n, abbr) => h('button', { class: 'f-chip' + (k && k.startsWith('sys:') ? ' sys' : '') + ((f.source || null) === k ? ' active' : ''), 'data-k': k || '', onclick: () => pick(k) },
      h('span', { class: 'f-abbr' }, abbr), h('span', { class: 'f-name' }, label), h('small', null, String(n)));
    const stores = keys.filter((k) => !isSys(k));
    const systems = keys.filter(isSys);
    const emuTotal = state.games.filter((g) => g.source === 'emulator').length;
    // Plataformas que não são de emulador (ex.: N64 dos recomps) continuam filtráveis
    const otherPl = platforms().filter((p) => p !== 'PC' && !state.games.some((g) => g.source === 'emulator' && g.platform === p));
    return h('div', { class: 'dialog filter-dialog' },
      h('h2', null, 'Filtrar biblioteca'),
      h('div', { class: 'f-title' }, 'Lojas e origens'),
      h('div', { class: 'f-chips' },
        chip(null, 'Tudo', state.games.length, '∗'),
        stores.map((k) => chip(k, groupLabel(k), count(k), groupAbbr(k)))),
      systems.length ? [
        h('div', { class: 'f-title' }, 'Sistemas (emuladores)'),
        h('div', { class: 'f-chips' },
          systems.length > 1 ? chip('emulator', 'Todos os emuladores', emuTotal, 'EMU') : null,
          systems.map((k) => chip(k, groupLabel(k), count(k), groupAbbr(k))))] : null,
      collections().length ? [
        h('div', { class: 'f-title' }, 'Coleções'),
        h('div', { class: 'f-chips' }, collections().map((c) => h('button', {
          class: 'f-chip col' + (f.collection === c.id ? ' active' : ''), 'data-k': 'col:' + c.id,
          onclick: () => { app.setFilter({ collection: f.collection === c.id ? null : c.id }); rebuild('[data-k="col:' + c.id + '"]'); }
        }, h('span', { class: 'f-abbr' }, icon(c.kind === 'manual' ? 'bookmark' : 'sparkle')), h('span', { class: 'f-name' }, c.name), h('small', null, String(countIn(c))))),
        h('button', { class: 'f-chip', onclick: () => { m.close(); openCollections(); } }, h('span', { class: 'f-abbr' }, icon('apps')), h('span', { class: 'f-name' }, 'Gerenciar coleções')))] : null,
      h('div', { class: 'f-title' }, 'Status'),
      h('div', { class: 'f-chips' }, [...STATUSES, { id: 'none', label: 'Sem status', icon: 'list' }].map((st) => {
        const n = state.games.filter((g) => (!g.hidden || state.settings.general.showHidden) && (st.id === 'none' ? !g.status : g.status === st.id)).length;
        return h('button', { class: 'f-chip col' + (f.status === st.id ? ' active' : ''), 'data-k': 'st:' + st.id,
          onclick: () => { app.setFilter({ status: f.status === st.id ? null : st.id }); rebuild('[data-k="st:' + st.id + '"]'); } },
        h('span', { class: 'f-abbr' }, icon(st.icon)), h('span', { class: 'f-name' }, st.label), h('small', null, String(n)));
      })),
      choice('Ordenar por', SORTS, state.settings.general.librarySort || 'default', async (v) => { state.settings = await window.api.settings.set({ general: { librarySort: v } }); app.render(); },
        'Vale para todas as abas. “Padrão da aba” mantém a ordem de cada uma (Recentes por data, Mais jogados por tempo…).'),
      otherPl.length ? choice('Outras plataformas', [{ value: null, label: 'Todas' }, ...otherPl.map((p) => ({ value: p, label: p }))], f.platform, (v) => app.setFilter({ platform: v })) : null,
      toggle('Somente instalados', f.installedOnly, (v) => app.setFilter({ installedOnly: v })),
      toggle('Mostrar jogos ocultos', state.settings.general.showHidden, async (v) => { state.settings = await window.api.settings.set({ general: { showHidden: v } }); app.render(); rebuild(); }),
      h('div', { class: 'dialog-buttons' },
        h('button', { class: 'btn primary', onclick: () => m.close() }, 'Pronto'),
        h('button', { class: 'btn', onclick: () => { app.clearFilter(); m.close(); } }, 'Limpar filtros')));
  };
  const rebuild = (sel) => {
    m.el.replaceChildren(build());
    requestAnimationFrame(() => { const t = sel && m.el.querySelector(sel); t ? focus(t) : focusFirst(m.el); });
  };
  rebuild('.f-chip.active');
}

/* ================================ MENU ================================ */
export function openMainMenu() {
  const up = state.update;
  actionMenu(null, [
    up && ['ready', 'available'].includes(up.status) && up.canSelfUpdate ? { icon: 'download', label: `Atualizar para a versão ${up.latest}`, action: () => import('./update.js').then((u) => u.openUpdateDialog(up)) } : null,
    { icon: 'refresh', label: 'Sincronizar bibliotecas', action: () => app.sync() },
    { icon: 'image', label: 'Baixar artes e informações faltantes', action: async () => { const n = await window.api.metadata.fetchMissing(); toast(n ? `Baixando metadados de ${n} jogos…` : 'Nada faltando — tudo baixado!', 'ok'); } },
    { icon: 'plus', label: 'Adicionar jogo', action: () => addGameMenu() },
    { icon: 'apps', label: 'Coleções', action: () => openCollections() },
    { icon: 'trophy', label: 'Estatísticas', action: () => openStats() },
    { icon: 'sparkle', label: 'Loja de recomps', action: () => app.openRecomp() },
    { icon: 'play', label: 'Música: próxima faixa', hint: 'RT', action: () => { app.music.hold.delete('user'); app.music.next(); } },
    { icon: 'stop', label: 'Música: pausar / retomar', hint: 'LT', action: () => app.music.toggleUser() },
    { icon: 'search', label: 'Buscar', action: () => openSearch() },
    { icon: 'settings', label: 'Configurações', action: () => app.openSettings() },
    { icon: 'monitor', label: 'Alternar tela cheia', hint: 'F11', action: () => window.api.app.toggleFullscreen() },
    { icon: 'chevronLeft', label: 'Minimizar launcher', action: () => window.api.app.minimize() },
    { icon: 'moon', label: 'Suspender PC', action: async () => { if (await confirmDialog('Suspender o PC?', null)) window.api.app.power('sleep'); } },
    { icon: 'refresh', label: 'Reiniciar PC', action: async () => { if (await confirmDialog('Reiniciar o PC agora?', 'Jogos abertos serão fechados.')) window.api.app.power('restart'); } },
    { icon: 'power', label: 'Desligar PC', danger: true, action: async () => { if (await confirmDialog('Desligar o PC agora?', 'Jogos abertos serão fechados.')) window.api.app.power('shutdown'); } },
    { icon: 'x', label: 'Sair do launcher', action: () => window.api.app.quit() }
  ], { cls: 'main-menu', brand: true });
}
