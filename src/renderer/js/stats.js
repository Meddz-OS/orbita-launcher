// Estatísticas: números da biblioteca, horas por mês, por loja/sistema, mais jogados, status e conquistas
import { h, icon, modal, fmtPlaytime, groupLabel } from './ui.js';
import { focusFirst } from './nav.js';
import { state, groupOf, STATUSES } from './state.js';
import { locale, tr } from './i18n.js';
import { art } from './themes.js';

const hrs = (sec) => sec / 3600;
const fmtH = (sec) => {
  const v = hrs(sec);
  return `${v.toLocaleString(locale(), { maximumFractionDigits: v < 10 ? 1 : 0 })} h`;
};

function tile(label, value, sub) {
  return h('div', { class: 'st-tile' }, h('span', null, label), h('b', null, value), sub ? h('small', null, sub) : null);
}

/** Barras verticais (uma série): rótulo embaixo, valor no topo da maior e no hover de todas. */
function columns(items, fmt) {
  const max = Math.max(1, ...items.map((x) => x.value));
  return h('div', { class: 'st-cols' }, items.map((x) => h('div', { class: 'st-col', title: `${x.label}: ${fmt(x.value)}` },
    h('div', { class: 'st-col-track' },
      h('i', { style: { height: (x.value / max) * 100 + '%' } }),
      x.value === max && x.value > 0 ? h('em', null, fmt(x.value)) : null),
    h('small', null, x.label))));
}

/** Barras horizontais com rótulo e valor em texto. */
function rows(items, fmt) {
  const max = Math.max(1, ...items.map((x) => x.value));
  return h('div', { class: 'st-rows' }, items.map((x) => h('div', { class: 'st-row', title: `${x.label}: ${fmt(x.value)}` },
    h('span', { class: 'st-row-label' }, x.label),
    h('div', { class: 'st-row-track' }, h('i', { style: { width: Math.max(1, (x.value / max) * 100) + '%' } })),
    h('b', null, fmt(x.value)))));
}

export async function openStats() {
  const m = modal({ cls: 'stats-layer' });
  const hist = await window.api.stats.history();
  const games = state.games.filter((g) => !g.hidden);
  const total = games.reduce((s, g) => s + (g.playtime || 0), 0);
  const sessions = games.reduce((s, g) => s + (g.playCount || 0), 0);
  const done = games.filter((g) => g.status === 'beaten' || g.status === 'completed').length;
  const played = games.filter((g) => (g.playtime || 0) > 0).length;
  const ach = games.reduce((s, g) => { const a = g.achievements; if (a && a.total) { s.u += a.unlocked; s.t += a.total; s.p += a.points || 0; } return s; }, { u: 0, t: 0, p: 0 });

  // Horas por mês (últimos 12 meses), do histórico de sessões
  const now = new Date();
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(locale(), { month: 'short' }).replace('.', ''), value: 0 });
  }
  const mIdx = new Map(months.map((x, i) => [x.key, i]));
  const thisMonth = { secs: 0, ids: new Set() };
  for (const s of hist) {
    const d = new Date(s.end);
    const i = mIdx.get(`${d.getFullYear()}-${d.getMonth()}`);
    if (i !== undefined) months[i].value += s.secs;
    if (i === 11) { thisMonth.secs += s.secs; thisMonth.ids.add(s.id); }
  }
  // Dias da semana
  const wd = [0, 1, 2, 3, 4, 5, 6].map((i) => ({ label: new Date(2024, 0, 7 + i).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''), value: 0 }));
  for (const s of hist) wd[new Date(s.end).getDay()].value += s.secs;

  // Por loja/sistema
  const bySrc = new Map();
  for (const g of games) { if (!g.playtime) continue; const k = groupOf(g); bySrc.set(k, (bySrc.get(k) || 0) + g.playtime); }
  const srcItems = [...bySrc].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ label: groupLabel(k), value: v }));

  // Gêneros
  const byGenre = new Map();
  for (const g of games) for (const ge of (g.meta.genres || []).slice(0, 3)) if (g.playtime) byGenre.set(ge, (byGenre.get(ge) || 0) + g.playtime);
  const genreItems = [...byGenre].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => ({ label: k, value: v }));

  const top = [...games].filter((g) => g.playtime > 0).sort((a, b) => b.playtime - a.playtime).slice(0, 10);
  const statusItems = STATUSES.map((s) => ({ label: s.label, value: games.filter((g) => g.status === s.id).length }));
  const recentAch = games.flatMap((g) => ((g.achievements && g.achievements.list) || []).filter((a) => a.unlocked && a.date).map((a) => ({ a, g })))
    .sort((x, y) => y.a.date - x.a.date).slice(0, 8);

  const card = (title, ...kids) => h('section', { class: 'st-card' }, h('h3', null, title), ...kids);
  const content = h('div', { class: 'stats-page', 'data-rscroll': true },
    h('div', { class: 'st-head' }, h('button', { class: 'icon-btn', onclick: () => m.close() }, icon('back')), h('h2', null, 'Estatísticas')),
    h('div', { class: 'st-tiles' },
      tile('Horas jogadas', fmtPlaytime(total), tr(`${sessions} sessões`)),
      tile('Jogos na biblioteca', String(games.length), tr(`${games.filter((g) => g.installed).length} instalados`)),
      tile('Jogos já jogados', String(played), games.length ? `${Math.round((played / games.length) * 100)}%` : null),
      tile('Zerados', String(done), tr(`${games.filter((g) => g.status === 'queue').length} na fila`)),
      tile('Este mês', fmtH(thisMonth.secs), tr(thisMonth.ids.size === 1 ? '1 jogo' : `${thisMonth.ids.size} jogos`)),
      ach.t ? tile('Conquistas', `${ach.u}/${ach.t}`, ach.p ? tr(`${ach.p} pontos no RetroAchievements`) : `${Math.round((ach.u / ach.t) * 100)}%`) : null),
    h('div', { class: 'st-grid' },
      card('Horas por mês', hist.length ? columns(months, fmtH) : h('p', { class: 'muted' }, 'O histórico mês a mês começa a contar a partir desta versão. Jogue um pouco e volte aqui!')),
      card('Mais jogados', top.length ? h('div', { class: 'st-top' }, top.map((g, i) => h('div', { class: 'st-top-item' },
        h('span', { class: 'st-rank' }, String(i + 1)), h('div', { class: 'st-mini' }, art(g, 'cover')),
        h('span', { class: 'st-top-name' }, g.name), h('b', null, fmtPlaytime(g.playtime))))) : h('p', { class: 'muted' }, 'Nenhum jogo com tempo registrado ainda.')),
      card('Por loja e sistema', srcItems.length ? rows(srcItems, fmtH) : h('p', { class: 'muted' }, 'Sem tempo de jogo ainda.')),
      genreItems.length ? card('Gêneros mais jogados', rows(genreItems, fmtH)) : null,
      hist.length ? card('Dias da semana', columns(wd, fmtH)) : null,
      card('Status', statusItems.some((x) => x.value) ? rows(statusItems, (v) => String(v)) : h('p', { class: 'muted' }, 'Marque os jogos como Jogando, Na fila, Zerado… (botão Status nos detalhes).')),
      recentAch.length ? card('Conquistas recentes', h('div', { class: 'st-ach' }, recentAch.map(({ a, g }) => h('div', { class: 'st-ach-item', title: a.desc },
        h('img', { src: a.icon, alt: '', loading: 'lazy' }), h('div', null, h('b', null, a.name), h('small', null, g.name)))))) : null));
  m.el.append(content);
  requestAnimationFrame(() => focusFirst(m.el));
}
