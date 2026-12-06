// Galeria de prints do jogo e escolha de emulador/core por jogo
import { h, icon, modal, toast, choice, textField, fmtDate } from './ui.js';
import { focus, focusFirst, onAction } from './nav.js';
import { state, gameById } from './state.js';
import { tr } from './i18n.js';

let app = null;
export function bindGalleryApp(a) { app = a; }

const url = (f) => 'media://file/' + encodeURIComponent(f);
const when = (ts) => { const d = new Date(ts); const p = (n) => String(n).padStart(2, '0'); return `${fmtDate(ts)} ${p(d.getHours())}:${p(d.getMinutes())}`; };

/** Faixa de prints nos detalhes do jogo (só aparece se houver algum). */
export function shotsStrip(g) {
  const box = h('div', { class: 'd-shots' });
  window.api.shots.list(g.id).then((list) => {
    if (!box.isConnected || !list.length) return;
    box.replaceChildren(
      h('div', { class: 'd-hltb-title' }, 'Prints', h('small', null, ` · ${list.length}`)),
      h('div', { class: 'd-shots-row', 'data-nav-group': 'x' },
        list.slice(0, 5).map((s, i) => h('button', { class: 'd-shot', onclick: () => openGallery(g, list, i) }, h('img', { src: url(s.file), alt: '', loading: 'lazy' }))),
        list.length > 5 ? h('button', { class: 'd-shot more', onclick: () => openGallery(g, list) }, tr(`+${list.length - 5}`)) : null));
  });
  return box;
}

/** Galeria em tela cheia: grade de prints; ao abrir um, vira visualizador com anterior/próximo. */
export async function openGallery(g, list, startAt) {
  list = list || await window.api.shots.list(g.id);
  let viewer = null;
  // B / Esc: no visualizador volta para a grade; na grade fecha a galeria
  const m = modal({ cls: 'stats-layer', onBack: () => {
    if (viewer === null) { m.close(); return; }
    const was = viewer; grid();
    requestAnimationFrame(() => { const t = m.el.querySelector(`.gl-item[data-i="${was}"]`); if (t) focus(t); });
  } });

  const grid = () => {
    viewer = null;
    m.el.replaceChildren(h('div', { class: 'stats-page gallery', 'data-rscroll': true },
      h('div', { class: 'st-head' },
        h('button', { class: 'icon-btn', onclick: () => m.close() }, icon('back')),
        h('h2', null, 'Prints — ', g.name),
        h('span', { class: 'muted' }, list.length === 1 ? '1 imagem' : tr(`${list.length} imagens`)),
        h('div', { class: 'gl-actions' },
          h('button', { class: 'btn small', onclick: async () => {
            const d = await window.api.dialog.openFolder({});
            if (!d) return;
            const cur = gameById(g.id) || g;
            const dirs = [...new Set([...(cur.shotDirs || []), d])];
            const ng = await window.api.shots.setDirs(g.id, dirs);
            if (ng) app.replaceGame(ng);
            list = await window.api.shots.list(g.id);
            grid();
          } }, icon('plus'), 'Adicionar pasta de prints'),
          h('button', { class: 'btn small', onclick: () => window.api.shots.openFolder(g.id) }, icon('folder'), 'Abrir pasta'))),
      list.length
        ? h('div', { class: 'gl-grid' }, list.map((s, i) => h('button', { class: 'gl-item', 'data-i': i, 'data-autofocus': i === 0 ? true : null, onclick: () => view(i) },
          h('img', { src: url(s.file), alt: '', loading: 'lazy' }), h('small', null, `${when(s.date)} · ${tr(s.source)}`))))
        : h('p', { class: 'muted' }, 'Nenhum print ainda. Tire prints pelo menu do jogo (aperte e solte Select + Start), pela Steam (F12), pelo emulador ou pela Xbox Game Bar (Win + Alt + PrtSc). Se o jogo guarda prints em outra pasta, use “Adicionar pasta de prints”.')));
    requestAnimationFrame(() => focusFirst(m.el));
  };

  const view = (i) => {
    viewer = i;
    const s = list[i];
    m.el.replaceChildren(h('div', { class: 'gl-viewer' },
      h('img', { src: url(s.file), alt: '' }),
      h('div', { class: 'gl-bar' },
        h('button', { class: 'icon-btn', onclick: () => grid() }, icon('back')),
        h('span', null, `${i + 1} / ${list.length}`), h('span', { class: 'muted' }, `${when(s.date)} · ${tr(s.source)}`),
        h('div', { class: 'gl-actions' },
          h('button', { class: 'btn small', onclick: () => view((i - 1 + list.length) % list.length) }, '‹'),
          h('button', { class: 'btn small', 'data-autofocus': true, onclick: () => view((i + 1) % list.length) }, '›'),
          h('button', { class: 'btn small', onclick: async () => {
            await window.api.media.set(g.id, 'hero', { file: s.file });
            toast('Agora este print é o fundo do jogo', 'ok');
          } }, icon('image'), 'Usar como fundo'),
          h('button', { class: 'btn small', onclick: () => window.api.shots.openFolder(g.id, s.file) }, icon('folder'), 'Mostrar na pasta')))));
    requestAnimationFrame(() => focusFirst(m.el));
  };

  const unsub = onAction((a) => {
    if (m.closed) { unsub(); return false; }
    if (m.el !== document.querySelector('#overlays > .layer:last-child')) return false;
    if (viewer !== null) {
      if (a === 'left' || a === 'lb') { view((viewer - 1 + list.length) % list.length); return true; }
      if (a === 'right' || a === 'rb') { view((viewer + 1) % list.length); return true; }
    }
    return false;
  });
  if (startAt !== undefined && list.length) view(startAt); else grid();
}

/* =========================== Emulador e core por jogo =========================== */
export async function openEmuOverride(g) {
  const s = state.settings;
  const emus = s.emulators || [];
  const L = g.launch || {};
  const ov = Object.assign({ emulatorId: '', core: '', args: '' }, g.emuOverride || {});
  const base = emus.find((e) => e.id === L.emulatorId);
  const plat = (g.extra && g.extra.platformId) || '';
  const fits = (e) => !plat || !(e.platforms || []).length || (e.platforms || []).includes(plat);
  const m = modal({ cls: 'dialog-layer' });
  const coreBox = h('div');

  const drawCore = async () => {
    const emu = emus.find((e) => e.id === (ov.emulatorId || L.emulatorId));
    if (!emu || emu.presetId !== 'retroarch') { coreBox.replaceChildren(); ov.core = ''; return; }
    const cores = await window.api.emulators.cores(emu.id);
    const def = (emu.cores && emu.cores[plat]) || '';
    coreBox.replaceChildren(cores.length
      ? choice('Core do RetroArch', [{ value: '', label: tr(def ? `Padrão (${def})` : 'Padrão') }, ...cores.map((c) => ({ value: c, label: c }))], ov.core, (v) => { ov.core = v; },
        'O core é o “emulador” dentro do RetroArch. Troque se o jogo roda melhor em outro (ex.: mupen64plus_next ou parallel_n64 no N64).')
      : textField('Core do RetroArch', ov.core, (v) => { ov.core = v.trim(); }, { placeholder: def || 'ex.: snes9x', help: 'Não achei a pasta “cores” do RetroArch. Escreva o nome do core sem o “_libretro.dll”.' }));
  };

  m.el.append(h('div', { class: 'dialog wide' },
    h('h2', null, 'Emulador e core — ', g.name),
    h('p', { class: 'muted' }, 'Vale só para este jogo. Os outros jogos da mesma pasta continuam com o emulador de sempre.'),
    choice('Emulador', [
      { value: '', label: tr(base ? `Padrão da pasta de ROMs (${base.name})` : 'Padrão da pasta de ROMs') },
      ...emus.filter(fits).map((e) => ({ value: e.id, label: e.name })),
      ...emus.filter((e) => !fits(e)).map((e) => ({ value: e.id, label: tr(`${e.name} (outro sistema)`) }))
    ], ov.emulatorId, (v) => { ov.emulatorId = v; ov.core = ''; drawCore(); }),
    coreBox,
    textField('Argumentos (opcional)', ov.args, (v) => { ov.args = v; }, { placeholder: (base && base.args) || '"{rom}"', help: 'Deixe vazio para usar os do emulador. Dá para usar {rom}, {romName}, {romDir}, {emuDir} e {core}.' }),
    h('div', { class: 'dialog-buttons' },
      h('button', { class: 'btn primary', onclick: async () => {
        const ng = await window.api.game.setEmu(g.id, ov);
        if (ng) app.replaceGame(ng);
        m.close();
        toast(ov.emulatorId || ov.core || ov.args ? 'Emulador deste jogo salvo' : 'Este jogo voltou ao emulador padrão', 'ok');
      } }, icon('check'), 'Salvar'),
      ov.emulatorId || ov.core || ov.args ? h('button', { class: 'btn', onclick: async () => {
        const ng = await window.api.game.setEmu(g.id, null);
        if (ng) app.replaceGame(ng);
        m.close(); toast('Este jogo voltou ao emulador padrão', 'ok');
      } }, 'Voltar ao padrão') : null,
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'))));
  await drawCore();
  requestAnimationFrame(() => focusFirst(m.el));
}
