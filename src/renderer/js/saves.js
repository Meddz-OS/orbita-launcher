// Backup de saves: tela de saves de um jogo e seção nas configurações
import { h, icon, modal, toast, confirmDialog, actionMenu, choice, toggle, textField, fmtDate, section } from './ui.js';
import { focus, focusFirst } from './nav.js';
import { state } from './state.js';
import { tr } from './i18n.js';

export function fmtBytes(b) {
  if (!b) return '0 KB';
  if (b < 1048576) return Math.max(1, Math.round(b / 1024)) + ' KB';
  const mb = b / 1048576;
  return mb >= 1024 ? (mb / 1024).toFixed(1).replace('.', ',') + ' GB' : mb.toFixed(mb < 10 ? 1 : 0).replace('.', ',') + ' MB';
}
const files = (n) => (n === 1 ? '1 arquivo' : `${n} arquivos`);
function when(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${fmtDate(ts)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const NOTES = { 'Manual': 'Feito por você', 'Antes de restaurar': 'Saves de antes de restaurar' };

/** Tela "Saves e backups" de um jogo. */
export async function openSaves(g) {
  const m = modal({ cls: 'dialog-layer' });
  const box = h('div', { class: 'dialog wide saves-dialog' });
  m.el.append(box);
  let busy = false;

  const build = async (focusSel) => {
    const info = await window.api.saves.info(g.id);
    if (!info) { m.close(); return; }
    const isRunning = state.running.has(g.id);
    const roots = info.roots.length
      ? info.roots.map((r) => h('div', { class: 'sv-root' },
        icon('folder'),
        h('div', null, h('b', null, r.label), h('small', { class: 'sv-path' }, r.dir)),
        h('small', { class: 'sv-size' }, r.files ? tr(files(r.files)) + ' · ' + fmtBytes(r.size) : 'Vazia'),
        r.custom ? h('button', { class: 'btn small', title: 'Tirar esta pasta', onclick: async () => {
          await window.api.saves.setDirs(g.id, (g.saveDirs || []).filter((d) => d !== r.dir));
          g.saveDirs = (g.saveDirs || []).filter((d) => d !== r.dir);
          build();
        } }, icon('x')) : null))
      : [h('p', { class: 'rc-warn' }, 'Não encontrei a pasta de saves deste jogo. Escolha a pasta onde ele guarda os saves para o Orbita fazer o backup.')];

    const backups = info.backups.length
      ? info.backups.map((b, i) => h('button', { class: 'menu-item', 'data-bk': b.file, onclick: () => backupActions(b, i) },
        icon(b.note === 'Antes de restaurar' ? 'back' : 'save'),
        h('span', null, when(b.date)),
        h('small', null, [fmtBytes(b.size), files(b.count), NOTES[b.note] || (i === 0 ? 'Mais recente' : null)].filter(Boolean).map((x) => tr(x)).join(' · '))))
      : [h('p', { class: 'muted' }, info.roots.length ? 'Nenhum backup ainda. O Orbita guarda os saves sozinho quando você fecha o jogo, ou faça um agora.' : 'Nenhum backup ainda.')];

    box.replaceChildren(
      h('h2', null, 'Saves — ', g.name),
      h('div', { class: 'f-title' }, 'Onde ficam os saves'),
      h('div', { class: 'sv-roots' }, roots),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn small', onclick: async () => {
          const d = await window.api.dialog.openFolder({ defaultPath: (info.roots[0] && info.roots[0].dir) || g.installDir || undefined });
          if (!d) return;
          g.saveDirs = [...new Set([...(g.saveDirs || []), d])];
          await window.api.saves.setDirs(g.id, g.saveDirs);
          build();
        } }, icon('plus'), 'Adicionar pasta de saves')),
      h('div', { class: 'f-title' }, 'Backups'),
      h('div', { class: 'menu-list sv-list', 'data-nav-group': 'y', 'data-rscroll': true }, backups),
      h('p', { class: 'muted small' }, state.settings.saveBackup && state.settings.saveBackup.enabled === false
        ? 'O backup automático está desligado (Configurações › Saves).'
        : `Backup automático ao fechar o jogo, quando algo mudou. Ficam os ${(state.settings.saveBackup && state.settings.saveBackup.keep) || 10} mais recentes.`),
      h('div', { class: 'dialog-buttons' },
        info.roots.length ? h('button', { class: 'btn primary', 'data-autofocus': true, onclick: async () => {
          if (busy) return; busy = true;
          toast('Fazendo backup dos saves…');
          const r = await window.api.saves.backup(g.id);
          busy = false;
          if (r.ok) toast(`Backup feito (${fmtBytes(r.size)})`, 'ok'); else toast(r.reason || 'Não foi possível fazer o backup', 'error');
          build();
        } }, icon('save'), 'Fazer backup agora') : null,
        h('button', { class: 'btn', onclick: () => window.api.saves.openFolder(g.id) }, icon('folder'), 'Abrir pasta dos backups'),
        h('button', { class: 'btn', onclick: () => m.close() }, 'Fechar')));
    requestAnimationFrame(() => { const t = focusSel && box.querySelector(focusSel); t ? focus(t) : focusFirst(box); });

    function backupActions(b, i) {
      actionMenu(when(b.date), [
        { icon: 'back', label: 'Restaurar este backup', hint: 'Os saves atuais são guardados antes', action: async () => {
          if (isRunning || state.running.has(g.id)) { toast('Feche o jogo antes de restaurar os saves', 'error'); return; }
          const ok = await confirmDialog('Restaurar saves?', `Os saves de ${g.name} voltam para como estavam em ${when(b.date)}. Antes disso, o Orbita guarda os saves de agora num backup, então dá para desfazer.`,
            [{ label: 'Restaurar', value: true, danger: true }, { label: 'Cancelar', value: false }]);
          if (!ok) return;
          const r = await window.api.saves.restore(g.id, b.file);
          if (r.ok) toast(`Saves restaurados: ${r.count}`, 'ok'); else toast(r.reason || 'Não foi possível restaurar', 'error');
          build();
        } },
        { icon: 'trash', label: 'Apagar este backup', danger: true, action: async () => {
          const ok = await confirmDialog('Apagar backup?', `O backup de ${when(b.date)} será apagado. Isso não mexe nos saves do jogo.`, [{ label: 'Apagar', value: true, danger: true }, { label: 'Cancelar', value: false }]);
          if (!ok) return;
          await window.api.saves.remove(g.id, b.file);
          build(i ? '[data-bk]' : null);
        } }
      ]);
    }
  };
  await build();
}

/** Seção "Saves" das configurações. */
export async function savesSection(save) {
  const s = Object.assign({ enabled: true, keep: 10, dir: '', maxMB: 1024, notify: true }, state.settings.saveBackup || {});
  const set = (patch) => { Object.assign(s, patch); return save({ saveBackup: Object.assign({}, s) }); };
  const progress = h('p', { class: 'muted' });
  return [
    section('Backup de saves',
      h('p', { class: 'muted' }, 'Quando você fecha um jogo de emulador ou recomp, o Orbita guarda uma cópia dos saves e save states (só quando algo mudou). Funciona com RetroArch, DuckStation, PCSX2, RPCS3, PPSSPP, Dolphin, Cemu, Ryujinx, Eden/Citron/Sudachi, Azahar/Citra, melonDS, mGBA, Snes9x, Mesen, Project64, Xenia e outros. Para qualquer outro jogo, escolha a pasta de saves no menu dele (Y › Saves e backups).'),
      toggle('Fazer backup ao fechar o jogo', s.enabled, (v) => set({ enabled: v })),
      toggle('Avisar quando o backup terminar', s.notify, (v) => set({ notify: v })),
      choice('Quantos backups guardar por jogo', [3, 5, 10, 20, 50].map((v) => ({ value: v, label: String(v) })), +s.keep || 10, (v) => set({ keep: v }), 'Os mais antigos são apagados quando passa desse número.'),
      choice('Tamanho máximo dos saves de um jogo', [100, 512, 1024, 4096].map((v) => ({ value: v, label: v >= 1024 ? `${v / 1024} GB` : `${v} MB` })), +s.maxMB || 1024, (v) => set({ maxMB: v }), 'Jogos com saves maiores que isso são pulados (alguns emuladores guardam muitos save states).'),
      textField('Pasta dos backups', s.dir, (v) => set({ dir: v }), { browse: 'folder', placeholder: 'Orbita Data\\backups-de-saves', help: 'Deixe vazio para usar a pasta do Orbita. Uma pasta no OneDrive, Google Drive ou Dropbox leva os backups para a nuvem.' }),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: async (e) => {
          const btn = e.currentTarget; btn.disabled = true;
          const off = window.api.on.savesProgress((p) => { progress.textContent = tr(`Guardando saves: ${p.done}/${p.total} — ${p.name}`); });
          const r = await window.api.saves.backupAll();
          off(); btn.disabled = false;
          progress.textContent = tr(r.made === 1 ? '1 backup novo' : `${r.made} backups novos`) + ' · ' + tr(r.total === 1 ? '1 jogo conferido' : `${r.total} jogos conferidos`);
        } }, icon('save'), 'Fazer backup de todos agora'),
        h('button', { class: 'btn', onclick: () => window.api.saves.openFolder(null) }, icon('folder'), 'Abrir pasta dos backups'),
        h('button', { class: 'btn', onclick: () => window.api.saves.openLog() }, icon('info'), 'Ver registro')),
      progress)
  ];
}
