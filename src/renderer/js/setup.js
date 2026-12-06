// Configuração rápida: assistente da primeira abertura (também abre pelas Configurações)
import { h, icon, modal, toast, textField, toggle, choice, section, tr } from './ui.js';
import { focus, focusFirst } from './nav.js';
import { state } from './state.js';
import { THEMES, ACCENTS } from './themes.js';
import { hotkeySection } from './settings.js';
import { LANGUAGES, getLang } from './i18n.js';

let app = null;
export function bindSetupApp(a) { app = a; }

const STEPS = [
  { id: 'welcome', label: 'Boas-vindas' },
  { id: 'stores', label: 'Lojas' },
  { id: 'art', label: 'Capas e artes' },
  { id: 'emu', label: 'Emuladores e ROMs' },
  { id: 'pad', label: 'Controle' },
  { id: 'look', label: 'Visual' },
  { id: 'done', label: 'Pronto' }
];

const STORES = [
  { key: 'steam', name: 'Steam', abbr: 'ST' },
  { key: 'epic', name: 'Epic Games', abbr: 'EG' },
  { key: 'gog', name: 'GOG Galaxy', abbr: 'GOG' },
  { key: 'xbox', name: 'Xbox / Game Pass', abbr: 'XB' },
  { key: 'ubisoft', name: 'Ubisoft Connect', abbr: 'UB' },
  { key: 'ea', name: 'EA app', abbr: 'EA' },
  { key: 'battlenet', name: 'Battle.net', abbr: 'BN' },
  { key: 'amazon', name: 'Amazon Games', abbr: 'AM' },
  { key: 'itch', name: 'itch.io', abbr: 'IT' },
  { key: 'rockstar', name: 'Rockstar Games Launcher', abbr: 'R*' },
  { key: 'hydra', name: 'Hydra Launcher', abbr: 'HY' },
  { key: 'recompLauncher', detect: 'recomplauncher', name: 'RecompLauncher', abbr: 'RL' }
];

async function save(patch) { state.settings = await window.api.settings.set(patch); return state.settings; }
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const newId = (p) => p + Math.random().toString(36).slice(2, 9);

/**
 * Abre o assistente. firstRun = aberto sozinho na primeira vez (liga as lojas encontradas
 * e marca a configuração como concluída ao sair).
 */
export async function openSetup({ firstRun = false } = {}) {
  let step = 0;
  const cache = { detect: null, dirs: null, emus: null, roms: null, picked: {}, romPicked: {}, extraEmuDirs: [], extraRomDirs: [] };
  const body = h('div', { class: 'su-body', 'data-rscroll': true });
  const rail = h('ol', { class: 'su-rail' });
  const foot = h('div', { class: 'su-foot', 'data-nav-group': 'x' });
  const finish = async (sync) => {
    await applyPending();
    await save({ general: { setupDone: true } });
    m.close();
    app.applyAppearance(); app.render();
    if (sync) { toast('Procurando seus jogos…'); await app.sync(); }
  };
  const go = async (i) => {
    if (i < 0) return;
    if (STEPS[step].id === 'emu') await applyPending();
    step = Math.min(i, STEPS.length - 1);
    await render();
  };
  const m = modal({ cls: 'setup-layer', closeOnBack: false, onBack: () => { if (step > 0) go(step - 1); else finish(false); } });

  /** Adiciona emuladores e pastas de ROMs marcados na etapa de emuladores. */
  async function applyPending() {
    const s = state.settings;
    const emus = [...(s.emulators || [])];
    let changed = false;
    for (const f of cache.emus || []) {
      if (!cache.picked[f.exe] || emus.some((e) => (e.exe || '').toLowerCase() === f.exe.toLowerCase())) continue;
      emus.push({ id: newId('emu_'), name: f.preset.name, exe: f.exe, args: f.preset.args, presetId: f.preset.id, platforms: f.preset.platforms, cores: f.preset.cores || undefined });
      changed = true;
    }
    const folders = [...(s.romFolders || [])];
    for (const r of cache.roms || []) {
      if (!cache.romPicked[r.path] || folders.some((f) => (f.path || '').toLowerCase() === r.path.toLowerCase())) continue;
      const emu = emus.find((e) => (e.platforms || []).includes(r.platform)) || null;
      folders.push({ id: newId('rf_'), path: r.path, platform: r.platform, emulatorId: emu ? emu.id : '', extensions: '', recursive: true });
      changed = true;
    }
    if (changed) await save({ emulators: emus, romFolders: folders });
  }

  async function render() {
    const cur = STEPS[step];
    rail.replaceChildren(...STEPS.map((s, i) => h('li', { class: (i === step ? 'on' : '') + (i < step ? ' done' : '') }, h('span', { class: 'su-num' }, i < step ? '✓' : String(i + 1)), s.label)));
    body.replaceChildren(h('div', { class: 'su-loading' }, 'Carregando…'));
    const content = await STEP_BUILDERS[cur.id]();
    body.replaceChildren(...[].concat(content).filter(Boolean));
    body.scrollTop = 0;
    const last = step === STEPS.length - 1;
    foot.replaceChildren(
      step > 0 ? h('button', { class: 'btn', onclick: () => go(step - 1) }, icon('chevronLeft'), 'Voltar') : h('button', { class: 'btn ghost', onclick: () => finish(false) }, 'Pular configuração'),
      h('div', { class: 'su-foot-space' }),
      h('span', { class: 'su-count' }, `${step + 1} de ${STEPS.length}`),
      last
        ? h('button', { class: 'btn primary', 'data-next': true, onclick: () => finish(true) }, icon('refresh'), 'Concluir e procurar jogos')
        : h('button', { class: 'btn primary', 'data-next': true, onclick: () => go(step + 1) }, step === 0 ? 'Começar' : 'Próximo', icon('chevronRight')));
    requestAnimationFrame(() => {
      const t = body.querySelector('[data-autofocus]') || (step === 0 ? foot.querySelector('[data-next]') : null);
      if (t) return focus(t);
      const first = body.querySelector('button, input, textarea, .toggle, .choice');
      focus(first || foot.querySelector('[data-next]'));
    });
  }

  const STEP_BUILDERS = {
    async welcome() {
      const g = state.settings.general;
      return [
        h('div', { class: 'su-hero' },
          h('img', { class: 'su-mark', src: 'img/orbita-mark.svg', alt: '' }),
          h('div', null,
            h('h1', null, firstRun ? 'Bem-vindo ao Orbita' : 'Configuração rápida'),
            h('p', { class: 'su-lead' }, 'Em poucos passos o Orbita encontra seus jogos nas lojas e nos emuladores e baixa capas, logos e fundos sozinho.'))),
        section(null,
          choice('Idioma / Language', [{ value: 'auto', label: 'Automático / Automatic' }, ...LANGUAGES.map((l) => ({ value: l.id, label: l.label }))], g.language || 'auto', async (v) => {
            await app.setLanguage(v);
            // Descrições da Steam no mesmo idioma
            await save({ metadata: { language: getLang() === 'en' ? 'english' : 'brazilian' } });
            await render();
          }),
          textField('Como devemos te chamar?', g.userName === 'Jogador' ? '' : g.userName, (v) => save({ general: { userName: v.trim() || 'Jogador' } }), { placeholder: 'Seu nome ou apelido' })),
        h('ul', { class: 'su-bullets' },
          h('li', null, icon('store'), 'Lojas instaladas são detectadas automaticamente.'),
          h('li', null, icon('image'), 'Com a chave da SteamGridDB as artes ficam muito melhores.'),
          h('li', null, icon('gamepad'), 'Tudo funciona com controle: A confirma, B volta.'),
          h('li', null, icon('settings'), 'Dá para refazer este passo a passo depois em Configurações › Configuração rápida.'))
      ];
    },

    async stores() {
      if (!cache.detect) {
        cache.detect = await window.api.setup.detect();
        if (firstRun && !cache.storesApplied) {
          cache.storesApplied = true;
          const patch = {};
          STORES.forEach((s) => { if (state.settings.integrations[s.key]) patch[s.key] = { enabled: !!(cache.detect[s.detect || s.key] || {}).found }; });
          await save({ integrations: patch });
        }
      }
      const i = state.settings.integrations;
      const found = STORES.filter((s) => (cache.detect[s.detect || s.key] || {}).found).length;
      return [
        h('h2', null, 'Quais lojas você usa?'),
        h('p', { class: 'su-lead' }, found ? `Encontrei ${found} ${found === 1 ? 'loja instalada' : 'lojas instaladas'} neste PC. As encontradas já vêm ligadas.` : 'Não encontrei lojas instaladas, mas você pode ligar as que usa.'),
        h('div', { class: 'su-stores' }, STORES.filter((s) => i[s.key]).map((s) => {
          const d = cache.detect[s.detect || s.key] || {};
          let on = !!(i[s.key] && i[s.key].enabled);
          const btn = h('button', { class: 'su-store' + (on ? ' on' : '') + (d.found ? ' found' : ''), onclick: async () => {
            on = !on; btn.classList.toggle('on', on);
            await save({ integrations: { [s.key]: { enabled: on } } });
          } },
          h('span', { class: 'su-abbr' }, s.abbr),
          h('span', { class: 'su-store-txt' }, h('b', null, s.name), h('small', null, d.found ? 'Encontrada neste PC' : 'Não encontrada')),
          h('span', { class: 'su-check' }, icon('check')));
          return btn;
        })),
        i.steam ? section('Steam (opcional)',
          toggle('Mostrar também os jogos da Steam que não estão instalados', i.steam.importUninstalled, (v) => save({ integrations: { steam: { importUninstalled: v } } }), 'Precisa de uma chave da Steam Web API e do perfil com “Detalhes de jogos” público.'),
          textField('Chave da Steam Web API', i.steam.apiKey, (v) => save({ integrations: { steam: { apiKey: v.trim() } } }), { password: true, link: { label: 'Obter chave', url: 'https://steamcommunity.com/dev/apikey' } })) : null
      ];
    },

    async art() {
      const md = state.settings.metadata;
      const status = h('p', { class: 'su-status' + (md.sgdbKey ? ' ok' : '') }, md.sgdbKey ? '✓ Chave configurada' : '');
      let key = md.sgdbKey || '';
      return [
        h('h2', null, 'Capas, logos e fundos'),
        h('p', { class: 'su-lead' }, 'O Orbita baixa as artes de várias fontes. A SteamGridDB é a melhor delas e é grátis, só precisa de uma chave.'),
        h('ol', { class: 'su-howto' },
          h('li', null, 'Abra a página da chave e entre com sua conta Steam.'),
          h('li', null, 'Clique em “Generate API Key” e copie a chave.'),
          h('li', null, 'Cole abaixo e teste.')),
        section(null,
          textField('Chave da SteamGridDB', key, async (v) => { key = v.trim(); await save({ metadata: { sgdbKey: key } }); status.textContent = ''; status.className = 'su-status'; },
            { password: true, link: { label: 'Abrir página da chave', url: 'https://www.steamgriddb.com/profile/preferences/api' }, placeholder: 'Cole a chave aqui' }),
          h('div', { class: 'row-buttons' },
            h('button', { class: 'btn', onclick: async () => {
              status.textContent = tr('Testando…'); status.className = 'su-status';
              const r = await window.api.setup.testSgdb(key);
              status.textContent = r.ok ? '✓ ' + tr('Chave funcionando') : '✕ ' + tr(r.error);
              status.className = 'su-status ' + (r.ok ? 'ok' : 'err');
            } }, icon('check'), 'Testar chave')),
          status,
          h('p', { class: 'muted' }, 'Sem a chave, o Orbita usa as artes da Steam, da Epic, do libretro e da Wikipédia.')),
        section('Extras',
          toggle('Baixar trailers para usar como fundo (Steam)', md.downloadVideos, (v) => save({ metadata: { downloadVideos: v } }), 'Ocupa de 10 a 40 MB por jogo.'),
          choice('Idioma das descrições', [{ value: 'brazilian', label: 'Português (Brasil)' }, { value: 'portuguese', label: 'Português (Portugal)' }, { value: 'english', label: 'Inglês' }, { value: 'spanish', label: 'Espanhol' }], md.language, (v) => save({ metadata: { language: v } })))
      ];
    },

    async emu() {
      if (!cache.dirs) cache.dirs = await window.api.setup.dirs();
      const scan = async () => {
        cache.emus = await window.api.setup.scanEmulators([cache.dirs.emulators, ...cache.extraEmuDirs]);
        cache.roms = await window.api.setup.romFolders([cache.dirs.roms, ...cache.extraRomDirs]);
        const have = (state.settings.emulators || []).map((e) => (e.exe || '').toLowerCase());
        const haveRoms = (state.settings.romFolders || []).map((f) => (f.path || '').toLowerCase());
        cache.emus.forEach((f) => { if (!(f.exe in cache.picked)) cache.picked[f.exe] = !have.includes(f.exe.toLowerCase()); });
        cache.roms.forEach((r) => { if (!(r.path in cache.romPicked)) cache.romPicked[r.path] = !haveRoms.includes(r.path.toLowerCase()) && r.platform !== 'other'; });
      };
      if (!cache.emus) await scan();
      const plats = await window.api.emulators.platforms();
      const s = state.settings;
      const configured = s.emulators || [];
      const haveEmu = (exe) => configured.some((e) => (e.exe || '').toLowerCase() === exe.toLowerCase());
      const haveRom = (p) => (s.romFolders || []).some((f) => (f.path || '').toLowerCase() === p.toLowerCase());
      const pickRow = (on, title, sub, onToggle, done) => {
        let v = on;
        const b = h('button', { class: 'su-pick' + (v ? ' on' : '') + (done ? ' done' : ''), onclick: () => { if (done) return; v = !v; b.classList.toggle('on', v); onToggle(v); } },
          h('span', { class: 'su-box' }, icon('check')), h('span', { class: 'su-pick-txt' }, h('b', null, title), h('small', null, sub)));
        return b;
      };
      const rerender = async () => { await scan(); await render(); };
      return [
        h('h2', null, 'Emuladores e ROMs'),
        h('p', { class: 'su-lead' }, cache.dirs.portable
          ? 'Dica: deixe os emuladores na pasta “Emuladores” e as ROMs em “ROMs” (uma subpasta por sistema, ex.: ROMs\\SNES). Assim tudo viaja junto com o Orbita.'
          : 'Escolha onde ficam seus emuladores e suas ROMs. Uma subpasta por sistema funciona melhor (ex.: ROMs\\SNES).'),
        section('Emuladores encontrados',
          (cache.emus || []).length ? h('div', { class: 'su-picks' }, cache.emus.map((f) => pickRow(cache.picked[f.exe], f.preset.name, f.exe, (v) => { cache.picked[f.exe] = v; }, haveEmu(f.exe))))
            : h('p', { class: 'muted' }, 'Nenhum emulador conhecido encontrado ainda.'),
          configured.length ? h('p', { class: 'muted' }, `Já configurados: ${configured.map((e) => e.name).join(', ')}.`) : null,
          h('div', { class: 'row-buttons' },
            h('button', { class: 'btn', onclick: async () => { const d = await window.api.dialog.openFolder({}); if (d) { cache.extraEmuDirs.push(d); await rerender(); } } }, icon('folder'), 'Procurar em outra pasta'))),
        section('Pastas de ROMs',
          (cache.roms || []).length ? h('div', { class: 'su-picks' }, cache.roms.map((r) => h('div', { class: 'su-romrow' },
            pickRow(cache.romPicked[r.path], r.name, r.path, (v) => { cache.romPicked[r.path] = v; }, haveRom(r.path)),
            haveRom(r.path) ? null : choice('Sistema', plats.map((p) => ({ value: p.id, label: p.name })), r.platform, (v) => { r.platform = v; if (v !== 'other') cache.romPicked[r.path] = true; }))))
            : h('p', { class: 'muted' }, 'Nenhuma pasta de ROMs encontrada.'),
          h('div', { class: 'row-buttons' },
            h('button', { class: 'btn', onclick: async () => {
              const d = await window.api.dialog.openFolder({});
              if (!d) return;
              // Pasta com subpastas por sistema, ou a pasta de um sistema só
              const subs = await window.api.setup.romFolders([d]);
              if (subs.some((x) => x.platform !== 'other')) cache.extraRomDirs.push(d);
              else {
                const name = d.split(/[\\/]/).pop();
                cache.roms = cache.roms || [];
                const guess = (await window.api.setup.romFolders([d.replace(/[\\/][^\\/]+$/, '')])).find((x) => x.path === d);
                const p = { path: d, name, platform: guess ? guess.platform : 'other' };
                cache.extraSingle = (cache.extraSingle || []).concat(p);
              }
              await scan();
              (cache.extraSingle || []).forEach((p) => { if (!cache.roms.some((r) => r.path === p.path)) { cache.roms.push(p); cache.romPicked[p.path] = true; } });
              await render();
            } }, icon('plus'), 'Adicionar pasta de ROMs'))),
        h('p', { class: 'muted' }, 'Os jogos de emulador aparecem separados por sistema nos filtros. Capas vêm da SteamGridDB e do libretro-thumbnails.')
      ];
    },

    async pad() {
      const hk = await window.api.setup.hotkeyAvailable();
      return [
        h('h2', null, 'Controle'),
        h('p', { class: 'su-lead' }, 'O Orbita funciona com controles de Xbox, PlayStation e genéricos. Configure o atalho que fecha o jogo e volta para o launcher.'),
        hotkeySection(),
        hk ? null : h('p', { class: 'muted' }, 'O atalho só funciona no Windows.'),
        section('Botões',
          toggle('Inverter A e B (layout Nintendo / japonês)', state.settings.general.swapAB, async (v) => { await save({ general: { swapAB: v } }); app.applyAppearance(); }))
      ];
    },

    async look() {
      const a = state.settings.appearance;
      const cards = h('div', { class: 'theme-cards su-themes' }, THEMES.map((t) => h('button', {
        class: 'theme-card' + (a.theme === t.id ? ' active' : ''), 'data-autofocus': a.theme === t.id ? true : null,
        onclick: async (e) => {
          await save({ appearance: { theme: t.id } });
          cards.querySelectorAll('.theme-card').forEach((c) => c.classList.toggle('active', c === e.currentTarget));
          app.applyAppearance();
        }
      }, h('div', { class: `theme-thumb tt-${t.id}` }, h('i'), h('i'), h('i'), h('i'), h('i')), h('b', null, t.name), h('small', null, t.desc))));
      const sw = h('div', { class: 'swatches' }, ACCENTS.map((c) => h('button', {
        class: 'swatch' + (a.accent === c.value ? ' active' : ''), title: c.label, style: { '--c': c.value },
        onclick: async (e) => { await save({ appearance: { accent: c.value } }); sw.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', x === e.currentTarget)); app.applyAppearance(); }
      })));
      return [
        h('h2', null, 'Escolha o visual'),
        h('p', { class: 'su-lead' }, 'Dá para trocar a qualquer hora em Configurações › Aparência e temas.'),
        section('Tema', cards),
        section('Cor de destaque', sw)
      ];
    },

    async done() {
      const s = state.settings;
      const i = s.integrations;
      const stores = STORES.filter((x) => i[x.key] && i[x.key].enabled).map((x) => x.name);
      const hk = s.general.closeHotkey || {};
      const row = (ok, txt) => h('li', { class: ok ? 'ok' : 'warn' }, h('span', null, ok ? '✓' : '•'), txt);
      return [
        h('div', { class: 'su-hero' }, h('img', { class: 'su-mark', src: 'img/orbita-mark.svg', alt: '' }),
          h('div', null, h('h1', null, 'Tudo pronto!'), h('p', { class: 'su-lead' }, 'Ao concluir, o Orbita procura seus jogos e começa a baixar as artes em segundo plano.'))),
        h('ul', { class: 'su-summary' },
          row(stores.length > 0, stores.length ? `Lojas: ${stores.join(', ')}` : 'Nenhuma loja ligada'),
          row(!!s.metadata.sgdbKey, s.metadata.sgdbKey ? 'Chave da SteamGridDB configurada' : 'Sem chave da SteamGridDB (as artes virão de outras fontes)'),
          row((s.emulators || []).length > 0, `${plural((s.emulators || []).length, 'emulador', 'emuladores')} e ${plural((s.romFolders || []).length, 'pasta de ROMs', 'pastas de ROMs')}`),
          row(hk.enabled !== false, hk.enabled !== false ? 'Atalho para fechar o jogo ligado' : 'Atalho para fechar o jogo desligado'),
          row(true, `Tema: ${(THEMES.find((t) => t.id === s.appearance.theme) || { name: s.appearance.theme }).name}`))
      ];
    }
  };

  m.el.append(h('div', { class: 'setup' },
    h('aside', { class: 'su-side' }, h('img', { class: 'su-logo', src: 'img/orbita-logo-on-dark.svg', alt: 'Orbita' }), rail),
    h('div', { class: 'su-main' }, body, foot)));
  await render();
  return m;
}
