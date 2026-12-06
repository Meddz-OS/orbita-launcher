// Conquistas: resumo nos detalhes do jogo, tela com a lista e seção nas configurações
import { h, icon, modal, toast, textField, toggle, section, fmtDate } from './ui.js';
import { focusFirst } from './nav.js';
import { state, gameById } from './state.js';
import { tr } from './i18n.js';

/** O jogo pode ter conquistas com a configuração atual? */
export function achSupported(g) {
  const s = state.settings;
  if (!g || (s.achievements && s.achievements.enabled === false)) return false;
  if (g.source === 'steam') return true; // lê os arquivos da Steam; a chave da Web API é só reserva
  const ra = (s.achievements && s.achievements.ra) || {};
  return g.source === 'emulator' && !!(ra.user && ra.apiKey);
}

const pct = (a) => (a.total ? Math.round((a.unlocked / a.total) * 100) : 0);

function summary(g, onOpen) {
  const a = g.achievements;
  if (!a || !a.checked) return achSupported(g) ? h('span', { class: 'muted' }, 'Buscando conquistas…') : null;
  if (a.error && !a.total) return h('div', { class: 'd-ach-msg' }, h('span', { class: 'd-hltb-title' }, 'Conquistas'), h('small', { class: 'muted' }, a.error));
  if (a.none || !a.total) return null;
  const recent = a.list.filter((x) => x.unlocked).sort((x, y) => (y.date || 0) - (x.date || 0)).slice(0, 6);
  return h('button', { class: 'd-ach focusable', onclick: onOpen },
    h('div', { class: 'd-ach-top' },
      h('span', { class: 'd-hltb-title' }, 'Conquistas', h('small', null, a.source === 'ra' ? ' · RetroAchievements' : ' · Steam')),
      h('b', null, `${a.unlocked}/${a.total}`), h('small', null, `${pct(a)}%`),
      a.source === 'ra' && a.pointsTotal ? h('small', null, tr(`${a.points} de ${a.pointsTotal} pontos`)) : null),
    h('div', { class: 'ach-bar' }, h('i', { style: { width: pct(a) + '%' } })),
    recent.length ? h('div', { class: 'd-ach-icons' }, recent.map((x) => h('img', { src: x.icon, alt: x.name, title: x.name, loading: 'lazy' }))) : null);
}

/** Caixa de conquistas nos detalhes: busca se ainda não tem e se atualiza sozinha. */
export function achBox(g) {
  const box = h('div', { class: 'd-ach-box' });
  const draw = (game) => box.replaceChildren(...[].concat(summary(game, () => openAchievements(gameById(game.id) || game)) || []));
  draw(g);
  const a = g.achievements;
  if (achSupported(g) && (!a || !a.checked || Date.now() - a.checked > 6 * 3600e3)) {
    window.api.achievements.fetch([g.id]);
    const off = window.api.on.gameUpdated((u) => {
      if (!box.isConnected) { off(); return; }
      if (u && u.id === g.id && u.achievements && u.achievements.checked) { draw(u); off(); }
    });
    // Sem resposta em 1 minuto: some com o "buscando" (o resultado aparece da próxima vez)
    setTimeout(() => { off(); const cur = gameById(g.id); if (box.isConnected && cur && cur.achievements && cur.achievements.checked) draw(cur); else if (box.isConnected) box.replaceChildren(); }, 60000);
  }
  return box;
}

/** Tela com todas as conquistas do jogo. */
export function openAchievements(g) {
  const a = g.achievements;
  if (!a || !a.total) return;
  const m = modal({ cls: 'dialog-layer' });
  const list = [...a.list].sort((x, y) => (y.unlocked - x.unlocked) || (y.unlocked ? (y.date || 0) - (x.date || 0) : 0));
  m.el.append(h('div', { class: 'dialog wide ach-dialog' },
    h('h2', null, 'Conquistas — ', g.name),
    h('div', { class: 'd-ach-top' },
      h('b', null, `${a.unlocked}/${a.total}`), h('small', null, `${pct(a)}%`),
      a.source === 'ra' && a.pointsTotal ? h('small', null, tr(`${a.points} de ${a.pointsTotal} pontos`)) : null,
      h('small', { class: 'muted' }, tr(`Atualizado ${fmtDate(a.checked)}`))),
    h('div', { class: 'ach-bar' }, h('i', { style: { width: pct(a) + '%' } })),
    h('div', { class: 'ach-list', 'data-nav-group': 'y', 'data-rscroll': true }, list.map((x) => {
      const secret = x.hidden && !x.unlocked;
      return h('div', { class: 'ach-item focusable' + (x.unlocked ? ' on' : ''), tabindex: '-1' },
        h('img', { src: x.unlocked ? x.icon : x.iconLocked, alt: '', loading: 'lazy' }),
        h('div', null,
          h('b', null, secret ? 'Conquista secreta' : x.name),
          h('small', null, secret ? 'Desbloqueie para ver a descrição.' : x.desc)),
        h('small', { class: 'ach-date' }, x.unlocked ? (x.date ? fmtDate(x.date) : 'Desbloqueada') : (x.points ? tr(`${x.points} pontos`) : '')));
    })),
    h('div', { class: 'dialog-buttons' },
      a.url ? h('button', { class: 'btn', onclick: () => window.api.app.openExternal(a.url) }, icon('link'), a.source === 'ra' ? 'Ver no RetroAchievements' : 'Ver na Steam') : null,
      h('button', { class: 'btn', onclick: async () => { await window.api.achievements.fetch([g.id], true); toast('Atualizando as conquistas…'); } }, icon('refresh'), 'Atualizar'),
      h('button', { class: 'btn primary', onclick: () => m.close() }, 'Fechar'))));
  requestAnimationFrame(() => focusFirst(m.el));
}

/** Seção "Conquistas" das configurações. */
export function achievementsSection(save) {
  const s = state.settings.achievements || { enabled: true, ra: {} };
  const ra = Object.assign({ user: '', apiKey: '', hardcore: false }, s.ra || {});
  const setRa = (patch) => { Object.assign(ra, patch); return save({ achievements: { ra: Object.assign({}, ra) } }); };
  const result = h('p', { class: 'muted' });
  const steamOk = !!state.settings.integrations.steam.apiKey;
  return [
    section('Conquistas',
      toggle('Mostrar conquistas nos detalhes dos jogos', s.enabled !== false, (v) => save({ achievements: { enabled: v } }), 'Atualizadas ao abrir os detalhes e logo depois de fechar o jogo.'),
      h('p', { class: 'rc-ok' }, '✓ Steam: as conquistas são lidas dos arquivos da própria Steam no seu PC, sem precisar de perfil público. Aparecem depois que o jogo foi aberto pela Steam ao menos uma vez.'),
      h('p', { class: 'muted' }, steamOk ? 'Para jogos que nunca foram abertos neste PC, o Orbita usa a chave da Steam Web API (o perfil precisa ter “Detalhes de jogos” público).' : 'Opcional: com a chave da Steam Web API (Lojas e bibliotecas) e o perfil com “Detalhes de jogos” público, aparecem também as conquistas de jogos nunca abertos neste PC.')),
    section('RetroAchievements (jogos de emulador)',
      h('p', { class: 'muted' }, 'Mostra as conquistas que você ganhou jogando com o RetroAchievements ligado no emulador (RetroArch, DuckStation, PCSX2, PPSSPP, Dolphin…). O jogo é reconhecido pelo arquivo da ROM ou pelo nome.'),
      textField('Usuário do RetroAchievements', ra.user, (v) => setRa({ user: v.trim() })),
      textField('Chave da Web API', ra.apiKey, (v) => setRa({ apiKey: v.trim() }), { password: true, link: { label: 'Pegar a chave', url: 'https://retroachievements.org/settings' }, help: 'No site, entre na sua conta e copie a “Web API Key” em Configurações.' }),
      toggle('Contar só as conquistas do modo hardcore', ra.hardcore, (v) => setRa({ hardcore: v })),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: async () => {
          result.textContent = tr('Testando…');
          const r = await window.api.achievements.testRa(ra.user, ra.apiKey);
          result.className = r.ok ? 'rc-ok' : 'rc-warn';
          result.textContent = r.ok ? tr(`✓ Conectado como ${r.user} (${r.points} pontos)`) : tr(`✕ ${r.reason}`);
        } }, icon('check'), 'Testar conta'),
        h('button', { class: 'btn', onclick: async () => {
          const n = await window.api.achievements.fetch('all', true);
          toast(n ? tr(`Atualizando as conquistas de ${n} jogos…`) : 'Nenhum jogo com conquistas para atualizar', n ? 'info' : 'ok');
        } }, icon('refresh'), 'Atualizar as conquistas de todos')),
      result)
  ];
}
