// Tela de configurações
import { h, icon, modal, toast, confirmDialog, textField, toggle, choice, slider, section, actionMenu, topModal } from './ui.js';
import { LANGUAGES } from './i18n.js';
import { focus, padState } from './nav.js';
import { STYLE_LIST } from './music.js';
import { state } from './state.js';
import { THEMES, ACCENTS } from './themes.js';

let app = null;
import { savesSection } from './saves.js';
import { achievementsSection } from './achievements.js';

export function bindSettingsApp(a) { app = a; }

const SECTIONS = [
  { id: 'setup', label: 'Configuração rápida', icon: 'sparkle' },
  { id: 'appearance', label: 'Aparência e temas', icon: 'palette' },
  { id: 'libraries', label: 'Lojas e bibliotecas', icon: 'store' },
  { id: 'emulators', label: 'Emuladores', icon: 'gamepad' },
  { id: 'recomp', label: 'Recomps', icon: 'sparkle' },
  { id: 'music', label: 'Música', icon: 'play' },
  { id: 'controller', label: 'Controle', icon: 'gamepad' },
  { id: 'saves', label: 'Saves', icon: 'save' },
  { id: 'achievements', label: 'Conquistas', icon: 'trophy' },
  { id: 'metadata', label: 'Artes e metadados', icon: 'image' },
  { id: 'general', label: 'Geral', icon: 'settings' },
  { id: 'about', label: 'Sobre e atalhos', icon: 'info' }
];

async function save(patch) {
  state.settings = await window.api.settings.set(patch);
  return state.settings;
}

export async function openSettings(startAt = 'appearance') {
  const m = modal({ cls: 'settings-layer', onClose: () => { app.applyAppearance(); app.render(); } });
  let cur = startAt;
  const pane = h('div', { class: 'set-pane', 'data-rscroll': true });
  const nav = h('nav', { class: 'set-nav', 'data-nav-group': 'y' });
  const renderNav = () => nav.replaceChildren(h('h2', null, 'Configurações'), ...SECTIONS.map((s) => h('button', {
    class: 'set-nav-item' + (s.id === cur ? ' active' : ''), 'data-sec': s.id,
    onclick: () => { cur = s.id; renderNav(); renderPane(); }
  }, icon(s.icon), s.label)), h('button', { class: 'set-nav-item close', onclick: () => m.close() }, icon('back'), 'Voltar'));
  const renderPane = async () => {
    const builder = { setup: setupSection, appearance, libraries, emulators, recomp, music: musicSection, controller, saves: () => savesSection(save), achievements: () => achievementsSection(save), metadata, general, about }[cur];
    pane.replaceChildren(...[].concat(await builder(rerender)));
    pane.scrollTop = 0;
  };
  const rerender = () => renderPane();
  renderNav();
  await renderPane();
  m.el.append(h('div', { class: 'settings' }, nav, pane));
  requestAnimationFrame(() => focus(nav.querySelector(`[data-sec="${cur}"]`)));
  return m;
}

/* -------------------------- Configuração rápida -------------------------- */
async function setupSection() {
  return [
    section('Configuração rápida',
      h('p', null, 'Um passo a passo curto para configurar o essencial: lojas, chave da SteamGridDB, emuladores e ROMs, atalho do controle e tema.'),
      h('p', { class: 'muted' }, 'Ele mostra o que já está configurado e só muda o que você mexer. Dá para pular qualquer etapa.'),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn primary', 'data-autofocus': true, onclick: () => app.openSetup() }, icon('sparkle'), 'Abrir configuração rápida')))
  ];
}

/* ------------------------------ Aparência ------------------------------ */
async function appearance(rerender) {
  const a = state.settings.appearance;
  const custom = await window.api.themes.custom();
  state.customThemes = custom;
  const themeOpts = [...THEMES.map((t) => ({ value: t.id, label: t.name })), ...custom.map((c) => ({ value: c.id, label: `${c.name} (personalizado)` }))];
  const cards = h('div', { class: 'theme-cards', 'data-nav-group': 'x' }, themeOpts.map((t) => {
    const th = THEMES.find((x) => x.id === t.value);
    return h('button', {
      class: 'theme-card' + (a.theme === t.value ? ' active' : ''),
      onclick: async () => { await save({ appearance: { theme: t.value } }); app.applyAppearance(); app.render(); rerender(); }
    }, h('div', { class: `theme-thumb tt-${th ? th.id : 'custom'}` }, h('i'), h('i'), h('i'), h('i'), h('i')), h('b', null, t.label), h('small', null, th ? th.desc : 'Tema CSS da sua pasta de temas'));
  }));
  return [
    section('Tema', cards,
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: () => window.api.themes.openFolder() }, icon('folder'), 'Abrir pasta de temas personalizados'),
        h('button', { class: 'btn', onclick: () => rerender() }, icon('refresh'), 'Recarregar temas'))),
    section('Cores',
      h('div', { class: 'swatches', 'data-nav-group': 'x' }, ACCENTS.map((c) => h('button', {
        class: 'swatch' + (a.accent === c.value ? ' active' : ''), title: c.label, style: { '--c': c.value },
        onclick: async () => { await save({ appearance: { accent: c.value } }); app.applyAppearance(); rerender(); }
      }))),
      textField('Cor personalizada (hex)', a.accent, async (v) => { if (/^#[0-9a-f]{3,8}$/i.test(v)) { await save({ appearance: { accent: v } }); app.applyAppearance(); } })),
    section('Fundo',
      slider('Escurecer fundo', 0, 0.95, 0.05, a.bgDim, async (v) => { await save({ appearance: { bgDim: v } }); app.applyAppearance(); }, (v) => Math.round(v * 100) + '%'),
      slider('Desfoque do fundo', 0, 40, 2, a.bgBlur, async (v) => { await save({ appearance: { bgBlur: v } }); app.applyAppearance(); }, (v) => v + 'px'),
      slider('Tamanho dos cards', 0.7, 1.4, 0.05, a.cardScale, async (v) => { await save({ appearance: { cardScale: v } }); app.applyAppearance(); }, (v) => Math.round(v * 100) + '%')),
    section('Interface',
      choice('Aba inicial', [{ value: 'recent', label: 'Jogados recentemente' }, { value: 'favorites', label: 'Favoritos' }, { value: 'most', label: 'Mais jogados' }, { value: 'new', label: 'Adicionados recentemente' }, { value: 'all', label: 'Todos' }, ...(state.settings.collections || []).filter((c) => c.tab).map((c) => ({ value: 'col:' + c.id, label: c.name }))], a.homeTab, (v) => save({ appearance: { homeTab: v } })),
      toggle('Animações', a.animations, async (v) => { await save({ appearance: { animations: v } }); app.applyAppearance(); }),
      toggle('Vídeos de fundo', a.videoBackgrounds, (v) => save({ appearance: { videoBackgrounds: v } }), 'Toca o vídeo do jogo em foco (trailer ou um vídeo seu) atrás da tela.'),
      toggle('Som dos vídeos', a.videoSound, (v) => save({ appearance: { videoSound: v } }), 'A música de fundo pausa enquanto o vídeo toca com som.'),
      slider('Espera antes do vídeo começar', 0, 5, 0.5, a.videoDelay ?? 1.5, (v) => save({ appearance: { videoDelay: v } }), (v) => String(v).replace('.', ',') + ' s'),
      toggle('Mostrar relógio', a.showClock, async (v) => { await save({ appearance: { showClock: v } }); app.render(); }),
      textField('CSS extra (avançado)', a.customCss, async (v) => { await save({ appearance: { customCss: v } }); app.applyAppearance(); }, { multiline: true, rows: 4, placeholder: '.card { border-radius: 0 }' }))
  ];
}

/* ------------------------------ Bibliotecas ------------------------------ */
async function libraries(rerender) {
  const i = state.settings.integrations;
  const set = (key, patch) => save({ integrations: { [key]: patch } });
  const folders = i.folders || [];
  return [
    h('div', { class: 'row-buttons' }, h('button', { class: 'btn primary', onclick: () => app.sync() }, icon('refresh'), 'Sincronizar agora')),
    section('Steam',
      toggle('Importar jogos da Steam', i.steam.enabled, (v) => set('steam', { enabled: v }), 'Lê os jogos instalados em todas as bibliotecas e o tempo de jogo local.'),
      textField('Pasta da Steam (opcional)', i.steam.path, (v) => set('steam', { path: v }), { browse: 'folder', placeholder: 'Detectada automaticamente' }),
      toggle('Importar também jogos não instalados', i.steam.importUninstalled, (v) => set('steam', { importUninstalled: v }), 'Requer chave da Steam Web API e perfil com “Detalhes de jogos” público.'),
      textField('Chave da Steam Web API', i.steam.apiKey, (v) => set('steam', { apiKey: v.trim() }), { password: true, link: { label: 'Obter chave', url: 'https://steamcommunity.com/dev/apikey' } }),
      textField('SteamID64 (opcional)', i.steam.steamId, (v) => set('steam', { steamId: v.trim() }), { placeholder: 'Detectado do último login' })),
    section('Epic Games',
      toggle('Importar jogos da Epic', i.epic.enabled, (v) => set('epic', { enabled: v })),
      toggle('Importar também jogos não instalados', i.epic.importUninstalled, (v) => set('epic', { importUninstalled: v }), 'Usa o cache de catálogo do Epic Games Launcher (abra o launcher da Epic ao menos uma vez).')),
    section('GOG', toggle('Importar jogos do GOG', i.gog.enabled, (v) => set('gog', { enabled: v })),
      toggle('Abrir pelo GOG Galaxy', i.gog.launchViaGalaxy, (v) => set('gog', { launchViaGalaxy: v }), 'Desligado = abre o executável direto (mais rápido).')),
    section('Hydra Launcher',
      toggle('Importar a biblioteca do Hydra', i.hydra.enabled, (v) => set('hydra', { enabled: v }), 'Jogos com executável configurado no Hydra e os recomps instalados por ele.'),
      choice('Como abrir os jogos', [
        { value: 'hydra', label: 'Pelo Hydra (conta tempo e conquistas)' },
        { value: 'direct', label: 'Executável direto' }
      ], i.hydra.launchMode, (v) => set('hydra', { launchMode: v })),
      toggle('Incluir jogos sem executável', i.hydra.importUninstalled, (v) => set('hydra', { importUninstalled: v })),
      textField('Pasta de dados do Hydra (opcional)', i.hydra.dataDir, (v) => set('hydra', { dataDir: v }), { browse: 'folder', placeholder: '%APPDATA%\\hydralauncher' })),
    section('Outras lojas',
      toggle('Xbox / Game Pass (Microsoft Store)', i.xbox.enabled, (v) => set('xbox', { enabled: v })),
      toggle('Ubisoft Connect', i.ubisoft.enabled, (v) => set('ubisoft', { enabled: v })),
      toggle('EA app', i.ea.enabled, (v) => set('ea', { enabled: v })),
      toggle('Battle.net', i.battlenet.enabled, (v) => set('battlenet', { enabled: v })),
      toggle('Amazon Games', (i.amazon || {}).enabled !== false, (v) => set('amazon', { enabled: v })),
      toggle('Rockstar Games Launcher', (i.rockstar || {}).enabled !== false, (v) => set('rockstar', { enabled: v }), 'Abre pelo executável do jogo, que chama o launcher da Rockstar sozinho.')),
    section('itch.io',
      toggle('Importar jogos do app do itch', (i.itch || {}).enabled !== false, (v) => set('itch', { enabled: v }), 'Lê os jogos instalados pelo app do itch.io (com título, capa e descrição).'),
      ...((i.itch && i.itch.dirs) || []).map((d) => h('div', { class: 'list-row' }, icon('folder'), h('span', null, d),
        h('button', { class: 'btn small', onclick: async () => { await set('itch', { dirs: i.itch.dirs.filter((x) => x !== d) }); rerender(); } }, icon('trash'), 'Remover'))),
      h('button', { class: 'btn small', onclick: async () => {
        const d = await window.api.dialog.openFolder({});
        if (d) { await set('itch', { dirs: [...((i.itch && i.itch.dirs) || []), d] }); rerender(); }
      } }, icon('plus'), 'Outra pasta de instalação do itch')),
    section('Jogos repetidos',
      toggle('Juntar o mesmo jogo de lojas diferentes', state.settings.general.mergeDuplicates !== false, async (v) => { await save({ general: { mergeDuplicates: v } }); app.render(); },
        'Um jogo que você tem na Steam e na Epic, por exemplo, aparece uma vez só. Ele abre pela cópia instalada (ou a mais jogada) e as outras ficam em “Também em” nos detalhes. O tempo jogado é somado.')),
    section('Pastas de jogos monitoradas',
      h('p', { class: 'muted' }, 'Cada subpasta vira um jogo (ótimo para jogos portáteis, ports nativos e instaladores avulsos).'),
      ...folders.map((f, idx) => h('div', { class: 'list-row' }, icon('folder'), h('span', null, f.path),
        h('button', { class: 'btn small', onclick: async () => { const nf = folders.filter((_, j) => j !== idx); await save({ integrations: { folders: nf } }); rerender(); } }, icon('trash'), 'Remover'))),
      h('button', { class: 'btn', onclick: async () => {
        const d = await window.api.dialog.openFolder({});
        if (d) { await save({ integrations: { folders: [...folders, { path: d }] } }); rerender(); }
      } }, icon('plus'), 'Adicionar pasta'))
  ];
}

/* ------------------------------ Emuladores ------------------------------ */
async function emulators(rerender) {
  const s = state.settings;
  const presets = await window.api.emulators.presets();
  const plats = await window.api.emulators.platforms();
  const emus = s.emulators || [];
  const folders = s.romFolders || [];
  const saveEmus = (list) => save({ emulators: list });
  const saveFolders = (list) => save({ romFolders: list });

  const emuRows = emus.map((e, idx) => {
    const upd = (patch) => { emus[idx] = Object.assign({}, emus[idx], patch); return saveEmus(emus); };
    const preset = presets.find((p) => p.id === e.presetId);
    return h('div', { class: 'card-box' },
      h('div', { class: 'card-box-head' }, icon('gamepad'), h('b', null, e.name), h('small', null, preset ? preset.name : 'Personalizado'),
        h('button', { class: 'btn small', onclick: async () => {
          if (await confirmDialog('Remover emulador?', e.name)) { emus.splice(idx, 1); await saveEmus(emus); rerender(); }
        } }, icon('trash'))),
      textField('Nome', e.name, (v) => upd({ name: v })),
      textField('Executável', e.exe, (v) => upd({ exe: v }), { browse: 'file', filters: [{ name: 'Programas', extensions: ['exe'] }] }),
      textField('Argumentos', e.args, (v) => upd({ args: v }), { help: '{rom} caminho completo · {romName} nome sem extensão · {romDir} pasta da ROM · {emuDir} pasta do emulador · {core} core do RetroArch' }),
      preset && preset.cores ? h('details', { class: 'cores' }, h('summary', { class: 'focusable', tabindex: '-1' }, 'Cores do RetroArch por sistema'),
        ...Object.keys(preset.cores).map((pid) => textField((plats.find((p) => p.id === pid) || {}).name || pid, (e.cores || {})[pid] || preset.cores[pid], (v) => upd({ cores: Object.assign({}, e.cores || preset.cores, { [pid]: v.trim() }) })))) : null);
  });

  const folderRows = folders.map((f, idx) => {
    const upd = (patch) => { folders[idx] = Object.assign({}, folders[idx], patch); return saveFolders(folders); };
    return h('div', { class: 'card-box' },
      h('div', { class: 'card-box-head' }, icon('folder'), h('b', null, f.path || 'Pasta de ROMs'),
        h('button', { class: 'btn small', onclick: async () => { folders.splice(idx, 1); await saveFolders(folders); rerender(); } }, icon('trash'))),
      textField('Pasta', f.path, (v) => upd({ path: v }), { browse: 'folder' }),
      choice('Sistema', plats.map((p) => ({ value: p.id, label: p.name })), f.platform, (v) => upd({ platform: v })),
      choice('Emulador', emus.length ? emus.map((e) => ({ value: e.id, label: e.name })) : [{ value: '', label: '— adicione um emulador —' }], f.emulatorId, (v) => upd({ emulatorId: v })),
      textField('Extensões (opcional)', f.extensions, (v) => upd({ extensions: v }), { placeholder: (plats.find((p) => p.id === f.platform) || { exts: [] }).exts.join(', ') }),
      textField('Argumentos só desta pasta (opcional)', f.args, (v) => upd({ args: v })),
      toggle('Incluir subpastas', f.recursive !== false, (v) => upd({ recursive: v })));
  });

  return [
    section('Emuladores',
      h('p', { class: 'muted' }, 'Escolha o executável do emulador; o preset com os argumentos certos é detectado automaticamente.'),
      ...emuRows,
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn primary', onclick: async () => {
          const exe = await window.api.dialog.openFile({ filters: [{ name: 'Programas', extensions: ['exe'] }, { name: 'Todos', extensions: ['*'] }] });
          if (!exe) return;
          const p = await window.api.emulators.detect(exe);
          emus.push({ id: 'emu_' + Math.random().toString(36).slice(2, 9), name: p.name, exe, args: p.args, presetId: p.id, platforms: p.platforms, cores: p.cores || undefined });
          await saveEmus(emus); toast(`${p.name} adicionado`, 'ok'); rerender();
        } }, icon('plus'), 'Adicionar emulador'),
        h('button', { class: 'btn', onclick: () => actionMenu('Presets disponíveis', presets.map((p) => ({ label: p.name, hint: p.args, action: () => {} }))) }, icon('list'), 'Ver presets'))),
    section('Pastas de ROMs',
      h('p', { class: 'muted' }, 'Cada arquivo encontrado vira um jogo com capa, fundo e logo baixados automaticamente.'),
      ...folderRows,
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: async () => {
          const d = await window.api.dialog.openFolder({});
          if (!d) return;
          const guess = guessPlatform(d, plats);
          const emu = emus.find((e) => (e.platforms || []).includes(guess)) || emus[0];
          folders.push({ id: 'rf_' + Math.random().toString(36).slice(2, 9), path: d, platform: guess, emulatorId: emu ? emu.id : '', extensions: '', recursive: true });
          await saveFolders(folders); rerender();
        } }, icon('plus'), 'Adicionar pasta de ROMs'),
        h('button', { class: 'btn primary', onclick: async () => {
          toast('Escaneando ROMs…');
          const r = await window.api.emulators.scanRoms();
          toast(`ROMs: ${r.added} novos, ${r.updated} atualizados`, 'ok');
          app.reload();
        } }, icon('refresh'), 'Escanear ROMs agora'))),
    section('Jogos de vários discos',
      h('p', { class: 'muted' }, 'Quando um jogo tem vários discos (ex.: “Disc 1”, “Disc 2”) e não tem arquivo .m3u, o Orbita cria a lista de discos e abre o jogo por ela. Assim o emulador sabe que existem os outros discos: no DuckStation e no RetroArch você troca pelo menu rápido (“Trocar disco”), e o Dolphin troca sozinho quando o jogo pede. Vale para PS1, Sega CD, Saturn, Dreamcast, GameCube, Wii e PC Engine CD. O PCSX2 não usa listas: lá a troca é pelo menu Sistema › Trocar disco.'),
      toggle('Criar a lista ao lado dos discos', (s.multiDisc || {}).beside, async (v) => { await save({ multiDisc: { beside: v } }); toast('Vale na próxima vez que as ROMs forem escaneadas.', 'info'); },
        'Desligado: a lista fica na pasta do Orbita e suas ROMs não são alteradas. Ligado: cria “Nome do jogo.m3u” na pasta das ROMs, e a troca de disco funciona também abrindo o emulador direto.'))
  ];
}

function guessPlatform(dir, plats) {
  const n = dir.toLowerCase().split(/[\\/]/).pop();
  const map = { snes: 'snes', 'super nintendo': 'snes', nes: 'nes', n64: 'n64', 'nintendo 64': 'n64', gamecube: 'gc', gc: 'gc', wii: 'wii', 'wii u': 'wiiu', wiiu: 'wiiu', switch: 'switch', gba: 'gba', gbc: 'gbc', gb: 'gb', nds: 'nds', ds: 'nds', '3ds': '3ds', psx: 'psx', ps1: 'psx', playstation: 'psx', ps2: 'ps2', ps3: 'ps3', ps4: 'ps4', psp: 'psp', vita: 'vita', genesis: 'genesis', megadrive: 'genesis', 'mega drive': 'genesis', saturn: 'saturn', dreamcast: 'dreamcast', xbox: 'xbox', xbox360: 'x360', 'xbox 360': 'x360', arcade: 'arcade', mame: 'arcade', fbneo: 'arcade', neogeo: 'neogeo', dos: 'dos' };
  return map[n] || (plats.find((p) => n.includes(p.id)) || {}).id || 'other';
}

/* -------------------------------- Recomp -------------------------------- */
async function recomp() {
  const i = state.settings.integrations;
  const rl = i.recompLauncher; const old = i.recomp; const rs = state.settings.recompStore || {};
  const setRL = (patch) => save({ integrations: { recompLauncher: patch } });
  const setOld = (patch) => save({ integrations: { recomp: patch } });
  const setStore = (patch) => save({ recompStore: patch });
  return [
    section('Loja de recomps do Orbita',
      h('p', { class: 'muted' }, 'Instale e atualize recomps (ports nativos de jogos de console) direto daqui, com o mesmo catálogo do RecompLauncher. O Orbita baixa do GitHub de cada projeto, confere o checksum, extrai e configura a sua cópia do jogo quando o projeto permite.'),
      h('div', { class: 'row-buttons' }, h('button', { class: 'btn primary', onclick: () => app.openRecomp() }, icon('sparkle'), 'Abrir loja de recomps')),
      textField('Pasta de instalação', rs.installDir, (v) => setStore({ installDir: v }), { browse: 'folder', placeholder: 'Pasta “Recomps” ao lado do launcher', help: 'Use um caminho curto, fora do OneDrive: alguns ports quebram em caminhos longos.' }),
      textField('Token do GitHub (opcional)', rs.githubToken, (v) => setStore({ githubToken: v.trim() }), { password: true, help: 'Só se aparecer “limite de consultas”. Um token sem permissões basta.', link: { label: 'Criar token', url: 'https://github.com/settings/tokens?type=beta' } })),
    section('RecompLauncher',
      h('p', { class: 'muted' }, 'Os jogos que você instalou no RecompLauncher entram na biblioteca sozinhos, com capa, fundo e logo do catálogo dele e o tempo de jogo.'),
      toggle('Importar jogos do RecompLauncher', rl.enabled, (v) => setRL({ enabled: v })),
      choice('Como abrir os jogos', [
        { value: 'launcher', label: 'Pelo RecompLauncher (saves na nuvem e configurações dele)' },
        { value: 'direct', label: 'Executável do jogo direto (mais rápido)' }
      ], rl.launchMode, (v) => setRL({ launchMode: v })),
      textField('RecompLauncher.exe (opcional)', rl.exePath, (v) => setRL({ exePath: v }), { browse: 'file', filters: [{ name: 'Programas', extensions: ['exe'] }], placeholder: 'Detectado automaticamente' }),
      textField('Pasta de dados (só no modo portátil)', rl.dataDir, (v) => setRL({ dataDir: v }), { browse: 'folder', placeholder: '%APPDATA%\\com.recomplauncher.app' }),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn primary', onclick: () => app.sync() }, icon('refresh'), 'Importar agora'),
        h('button', { class: 'btn', onclick: () => window.api.app.openExternal('https://github.com/elripalda/RecompLauncher') }, icon('link'), 'Página do RecompLauncher'))),
    section('N64Recomp Launcher (SirDiabo)',
      toggle('Importar jogos do N64Recomp Launcher', old.enabled, (v) => setOld({ enabled: v })),
      textField('Pasta do N64Recomp Launcher', old.launcherDir, (v) => setOld({ launcherDir: v }), { browse: 'folder' }),
      choice('Como abrir os jogos', [
        { value: 'direct', label: 'Executável do jogo direto' },
        { value: 'launcher', label: 'Pelo launcher (--run, atualiza antes)' }
      ], old.launchMode, (v) => setOld({ launchMode: v })))
  ];
}

/* --------------------------------- Música --------------------------------- */
async function musicSection(rerender) {
  const mu = state.settings.music;
  const set = async (patch) => { await save({ music: patch }); app.applyMusic(); };
  const styles = [{ value: 'random', label: 'Variar entre todos' }, ...STYLE_LIST.map((s) => ({ value: s.id, label: s.name }))];
  return [
    section('Música de fundo',
      toggle('Tocar música no launcher', mu.enabled, (v) => set({ enabled: v })),
      slider('Volume', 0, 1, 0.05, mu.volume, (v) => set({ volume: v }), (v) => Math.round(v * 100) + '%'),
      choice('O que tocar', [
        { value: 'generative', label: 'Trilhas generativas do Orbita' },
        { value: 'files', label: 'Minhas músicas' },
        { value: 'both', label: 'Misturar as duas' }
      ], mu.source, (v) => set({ source: v })),
      choice('Estilo das trilhas generativas', styles, mu.style, (v) => set({ style: v }), 'Compostas ao vivo pelo Orbita: nunca repetem igual e não têm direitos autorais.'),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: () => app.music.next() }, icon('chevronRight'), 'Próxima faixa'),
        h('button', { class: 'btn', onclick: () => app.music.toggleUser() }, icon('stop'), 'Pausar / retomar'))),
    section('Minhas músicas',
      h('p', { class: 'muted' }, 'MP3, OGG, FLAC, WAV, M4A e OPUS. Tudo o que estiver na pasta “Musicas” ao lado do launcher toca sozinho; você também pode soltar arquivos lá direto.'),
      ...(mu.folders || []).map((f, idx) => h('div', { class: 'list-row' }, icon('folder'), h('span', null, f),
        h('button', { class: 'btn small', onclick: async () => { await set({ folders: mu.folders.filter((_, j) => j !== idx) }); rerender(); } }, icon('trash')))),
      ...(mu.files || []).map((f, idx) => h('div', { class: 'list-row' }, icon('play'), h('span', null, f),
        h('button', { class: 'btn small', onclick: async () => { await set({ files: mu.files.filter((_, j) => j !== idx) }); rerender(); } }, icon('trash')))),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn primary', onclick: async () => { const f = await window.api.dialog.openFile({ filters: [{ name: 'Áudio', extensions: ['mp3', 'ogg', 'flac', 'wav', 'm4a', 'opus', 'aac'] }] }); if (f) { await window.api.music.import(f); await set({ source: mu.source === 'generative' ? 'files' : mu.source }); toast('Música copiada para a pasta Musicas', 'ok'); rerender(); } } }, icon('plus'), 'Copiar música para o launcher'),
        h('button', { class: 'btn', onclick: async () => { const d = await window.api.dialog.openFolder({}); if (d) { toast('Copiando músicas…'); const n = await window.api.music.import(d); await set({ source: mu.source === 'generative' ? 'files' : mu.source }); toast(`${n} músicas copiadas para a pasta Musicas`, 'ok'); rerender(); } } }, icon('folder'), 'Copiar pasta de músicas'),
        h('button', { class: 'btn', onclick: async () => window.api.app.openPath(await window.api.music.folder()) }, icon('folder'), 'Abrir pasta Musicas'),
        h('button', { class: 'btn', onclick: async () => { const d = await window.api.dialog.openFolder({}); if (d) { await set({ folders: [...(mu.folders || []), d], source: mu.source === 'generative' ? 'files' : mu.source }); rerender(); } } }, icon('link'), 'Usar uma pasta sem copiar')),
      toggle('Ordem aleatória', mu.shuffle, (v) => set({ shuffle: v }))),
    section('Comportamento',
      toggle('Tocar o tema do jogo em foco', mu.gameMusic, (v) => set({ gameMusic: v }), 'Defina a música de um jogo em Editar jogo › Música do jogo.'),
      toggle('Pausar quando o launcher estiver minimizado', mu.pauseWhenHidden, (v) => set({ pauseWhenHidden: v })),
      toggle('Mostrar o nome da faixa', mu.showNowPlaying, (v) => set({ showNowPlaying: v })),
      h('p', { class: 'muted' }, 'A música pausa sozinha enquanto um jogo está aberto. No controle: RT troca de faixa, LT pausa. No teclado: N e K.'))
  ];
}

/* --------------------------------- Controle --------------------------------- */
async function controller() {
  const g = state.settings.general;
  const set = async (patch) => { await save({ general: patch }); app.applyAppearance(); };
  const live = h('div', { class: 'pad-live' });
  const BTNS = ['up', 'down', 'left', 'right', 'accept', 'back', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'select', 'start'];
  const LABEL = { up: '↑', down: '↓', left: '←', right: '→', accept: 'A', back: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', select: 'View', start: 'Menu' };
  const tick = () => {
    if (!live.isConnected) return;
    const pads = padState.pads;
    live.replaceChildren(
      pads.length ? h('div', null, ...pads.map((p) => h('div', { class: 'pad-name' }, icon('gamepad'), ` ${p.id}`, h('small', null, p.mapping === 'standard' ? '  mapeamento padrão' : '  controle genérico (DirectInput)')))) : h('p', { class: 'muted' }, 'Nenhum controle detectado. Aperte um botão do controle para ele aparecer.'),
      h('div', { class: 'pad-keys' }, BTNS.map((b) => h('span', { class: 'pad-key' + (padState.pressed.has(b) ? ' on' : '') }, LABEL[b]))));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return [
    section('Teste do controle', h('p', { class: 'muted' }, 'Aperte os botões e mova o analógico: o que acender é o que o Orbita está recebendo.'), live),
    section('Ajustes',
      toggle('Inverter A e B (layout Nintendo / japonês)', g.swapAB, (v) => set({ swapAB: v }), 'Confirmar com o botão da direita e voltar com o de baixo.'),
      toggle('Vibração ao navegar', g.rumble !== false, (v) => set({ rumble: v })),
      slider('Zona morta do analógico', 0.3, 0.8, 0.05, g.deadzone || 0.5, (v) => set({ deadzone: v }), (v) => Math.round(v * 100) + '%'),
      h('p', { class: 'muted' }, 'Se o analógico “anda sozinho”, aumente a zona morta. Se precisar empurrar demais, diminua.')),
    hotkeySection()
  ];
}

/** Atalho universal para fechar o jogo pelo controle (usado aqui e na configuração rápida). */
export function hotkeySection() {
  const hk = Object.assign({ enabled: true, combo: 'select+start', hold: 1, scope: 'emu', noConfirm: true }, state.settings.general.closeHotkey || {});
  const set = (patch) => save({ general: { closeHotkey: Object.assign({}, hk, patch) } }).then(() => Object.assign(hk, patch));
  return section('Menu do jogo e atalho para fechar',
    h('p', { class: 'muted' }, 'Com o jogo aberto, um toque rápido na combinação abre o menu do jogo (continuar, voltar ao Orbita, salvar e carregar estado, capturar tela, fechar). Segurar a combinação fecha o jogo direto: o emulador recebe um pedido para fechar (dá tempo de salvar) e só é forçado se não responder.'),
    toggle('Ativar atalho', hk.enabled, (v) => set({ enabled: v })),
    toggle('Toque rápido abre o menu do jogo', hk.menu !== false, (v) => set({ menu: v })),
    choice('Combinação', [
      { value: 'select+start', label: 'Select + Start (View + Menu / Share + Options)' },
      { value: 'lb+rb+select+start', label: 'LB + RB + Select + Start' },
      { value: 'l3+r3', label: 'L3 + R3 (apertar os dois analógicos)' },
      { value: 'select+down', label: 'Select + Direcional para baixo' }
    ], hk.combo, (v) => set({ combo: v })),
    choice('Segurar por', [{ value: 0.5, label: 'Meio segundo' }, { value: 1, label: '1 segundo' }, { value: 2, label: '2 segundos' }, { value: 3, label: '3 segundos' }], hk.hold, (v) => set({ hold: v })),
    choice('Vale para', [{ value: 'emu', label: 'Jogos de emulador e recomps' }, { value: 'all', label: 'Todos os jogos abertos pelo Orbita' }], hk.scope, (v) => set({ scope: v }),
      'Em jogos de loja, fechar à força pode perder o progresso que não foi salvo. Por isso o padrão vale só para emuladores. Emuladores abertos fora do Orbita também são fechados.'),
    toggle('Fechar sem a pergunta “tem certeza?” dos emuladores', hk.noConfirm !== false, (v) => set({ noConfirm: v }),
      'Desliga a confirmação de saída no Dolphin (só durante o jogo), PCSX2, DuckStation, RPCS3, Ryujinx, Eden/Citron/Sudachi e Azahar/Citra, para o atalho fechar na hora. Só essa opção é alterada, e o arquivo original fica salvo como .orbita-bak.'),
    hotkeyTest());
}

/** Mostra, ao vivo, o que o Windows está lendo do controle (o mesmo leitor que o atalho usa). */
function hotkeyTest() {
  const box = h('div', { class: 'hk-test' });
  const NICE = { BACK: 'Select/View', START: 'Start/Menu', LB: 'LB', RB: 'RB', L3: 'L3', R3: 'R3', A: 'A', B: 'B', X: 'X', Y: 'Y', UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' };
  let since = 0;
  const tick = async () => {
    if (!box.isConnected) return;
    let st;
    try { st = await window.api.setup.hotkeyStatus(); } catch (e) { st = { loaded: false, error: e.message, pads: [] }; }
    const any = st.pads.some((p) => p.match);
    since = any ? (since || Date.now()) : 0;
    const pct = any ? Math.min(100, ((Date.now() - since) / ((Number(st.hold) || 1) * 1000)) * 100) : 0;
    box.replaceChildren(...[
      h('p', { class: st.loaded ? 'rc-ok' : 'rc-warn' }, st.loaded
        ? `✓ Leitor do Windows ativo (${st.dll || 'DirectInput'})${st.running ? '' : ' · atalho desligado'}`
        : (st.platform && st.platform !== 'win32' ? 'O atalho só funciona no Windows.' : `✕ Leitor do controle não carregou: ${st.error || 'erro desconhecido'}`)),
      st.loaded ? (st.pads.length
        ? h('div', { class: 'hk-pads' }, st.pads.map((p) => h('div', { class: 'hk-pad' + (p.match ? ' match' : '') },
          h('b', null, `${p.kind} ${p.idx}`),
          h('span', null, p.buttons.length ? p.buttons.map((b) => NICE[b] || b).join('  +  ') : 'nenhum botão apertado'))))
        : h('p', { class: 'muted' }, 'O Windows não está vendo nenhum controle XInput. Se usa controle PlayStation, ligue o DSX, o DS4Windows ou o Steam Input, ou conecte o controle por cabo.')) : null,
      st.loaded ? h('div', { class: 'hk-bar' }, h('i', { style: { width: pct + '%' } })) : null,
      st.loaded ? h('p', { class: 'muted' }, any ? (pct >= 100 ? 'Combinação reconhecida! Com um jogo aberto, ele seria fechado agora.' : 'Combinação reconhecida, continue segurando…') : 'Segure a combinação escolhida para testar. A barra enche quando o atalho seria disparado.') : null,
      h('div', { class: 'row-buttons' }, h('button', { class: 'btn small', onclick: () => window.api.setup.openHotkeyLog() }, icon('folder'), 'Abrir registro do atalho'))].filter(Boolean));
    setTimeout(tick, 120);
  };
  setTimeout(tick, 50);
  return h('div', null, h('h4', { class: 'hk-title' }, 'Teste do atalho'), box);
}

/* ------------------------------- Metadados ------------------------------- */
async function metadata(rerender) {
  const md = state.settings.metadata;
  const set = (patch) => save({ metadata: patch });
  const size = await window.api.media.cacheSize();
  return [
    section('SteamGridDB (fonte principal de artes)',
      textField('Chave da API do SteamGridDB', md.sgdbKey, (v) => set({ sgdbKey: v.trim() }), { password: true, link: { label: 'Obter chave grátis', url: 'https://www.steamgriddb.com/profile/preferences/api' }, help: 'Faça login no SteamGridDB, gere a chave em Preferências › API e cole aqui.' }),
      choice('Estilo preferido de capa', [
        { value: 'any', label: 'Qualquer (mais votadas)' }, { value: 'alternate', label: 'Alternativa' }, { value: 'material', label: 'Material' },
        { value: 'white_logo', label: 'Logo branco' }, { value: 'blurred', label: 'Desfocada' }, { value: 'no_logo', label: 'Sem logo' }
      ], md.gridStyle, (v) => set({ gridStyle: v })),
      toggle('Permitir artes animadas', md.allowAnimated, (v) => set({ allowAnimated: v })),
      toggle('Permitir conteúdo humorístico', md.humor, (v) => set({ humor: v })),
      toggle('Permitir conteúdo adulto (NSFW)', md.nsfw, (v) => set({ nsfw: v }))),
    section('Fontes alternativas (usadas quando falta algo no SteamGridDB)',
      toggle('Steam (cache local, CDN e loja — descrições em português)', md.sources.steam, (v) => set({ sources: { steam: v } })),
      toggle('Epic Games (imagens do catálogo)', md.sources.epic, (v) => set({ sources: { epic: v } })),
      toggle('IGDB (capas, artes e descrições)', md.sources.igdb, (v) => set({ sources: { igdb: v } })),
      textField('IGDB Client ID', md.igdbClientId, (v) => set({ igdbClientId: v.trim() }), { link: { label: 'Criar app na Twitch', url: 'https://dev.twitch.tv/console/apps' } }),
      textField('IGDB Client Secret', md.igdbSecret, (v) => set({ igdbSecret: v.trim() }), { password: true }),
      toggle('libretro-thumbnails (capas de jogos de emulador)', md.sources.libretro, (v) => set({ sources: { libretro: v } })),
      toggle('Wikipédia (descrição quando não houver outra)', md.sources.wikipedia, (v) => set({ sources: { wikipedia: v } })),
      toggle('SteamGridDB', md.sources.sgdb, (v) => set({ sources: { sgdb: v } }))),
    section('Tempo para zerar (HowLongToBeat)',
      toggle('Mostrar o tempo para zerar nos detalhes', md.hltb !== false, (v) => set({ hltb: v }), 'Busca no HowLongToBeat quanto tempo leva para terminar a história, a história com extras e 100%. Também dá para ordenar a biblioteca por isso.'),
      h('div', { class: 'row-buttons' }, h('button', { class: 'btn', onclick: async (e) => {
        const btn = e.currentTarget; btn.disabled = true;
        const n = await window.api.hltb.fetch('all');
        if (!n) { toast('Todos os jogos já foram conferidos nos últimos dias', 'ok'); btn.disabled = false; return; }
        toast(`Buscando o tempo para zerar de ${n} jogos…`);
        const off = window.api.on.hltbProgress((p) => {
          if (p.error) { toast('O HowLongToBeat não respondeu. Tente de novo mais tarde.', 'error'); }
          if (p.finished) { off(); btn.disabled = false; if (!p.error) toast('Tempos para zerar atualizados', 'ok'); }
        });
      } }, icon('clock'), 'Buscar para todos os jogos'))),
    section('Automação',
      toggle('Baixar artes e informações automaticamente para jogos novos', md.autoDownload, (v) => set({ autoDownload: v })),
      toggle('Baixar descrições, gêneros e desenvolvedora', md.downloadDescriptions, (v) => set({ downloadDescriptions: v })),
      toggle('Baixar trailers como vídeo de fundo (Steam)', md.downloadVideos, (v) => set({ downloadVideos: v }), 'Ocupa espaço: cerca de 10 a 40 MB por jogo. Dá para escolher o vídeo de cada jogo em Opções › Escolher vídeo de fundo.'),
      choice('Qualidade dos trailers', [{ value: '480', label: '480p (menor)' }, { value: 'max', label: 'Máxima (até 1080p)' }], md.videoQuality || '480', (v) => set({ videoQuality: v })),
      choice('Idioma das descrições (Steam)', [{ value: 'brazilian', label: 'Português (Brasil)' }, { value: 'portuguese', label: 'Português (Portugal)' }, { value: 'english', label: 'Inglês' }, { value: 'spanish', label: 'Espanhol' }], md.language, (v) => set({ language: v })),
      h('div', { class: 'row-buttons' },
        h('button', { class: 'btn primary', onclick: async () => { const n = await window.api.metadata.fetchMissing(); toast(n ? `Baixando metadados de ${n} jogos…` : 'Nada faltando!', 'ok'); } }, icon('download'), 'Baixar o que falta'),
        h('button', { class: 'btn', onclick: async () => {
          if (await confirmDialog('Baixar tudo de novo?', 'Artes escolhidas manualmente são mantidas. Pode demorar em bibliotecas grandes.')) { const n = await window.api.metadata.refetchAll(); toast(`Atualizando ${n} jogos…`, 'ok'); }
        } }, icon('refresh'), 'Atualizar todos')),
      h('p', { class: 'muted' }, `Cache de imagens: ${(size / 1048576).toFixed(1)} MB`))
  ];
}

/* --------------------------------- Geral --------------------------------- */
async function general() {
  const g = state.settings.general;
  const set = (patch) => save({ general: patch });
  const pi = state.info.portable || {};
  return [
    section('Idioma',
      choice('Idioma da interface', [{ value: 'auto', label: 'Automático (idioma do Windows)' }, ...LANGUAGES.map((l) => ({ value: l.id, label: l.label }))], g.language || 'auto', async (v) => {
        await app.setLanguage(v);
        // Reabre as configurações já no idioma novo
        const top = topModal(); if (top) top.close();
        setTimeout(() => openSettings('general'), 200);
      }, 'As descrições dos jogos seguem o idioma escolhido em Artes e metadados.')),
    section('Modo portátil',
      h('p', { class: pi.portable ? 'rc-ok' : 'rc-warn' }, pi.portable ? '✓ Portátil: tudo fica na pasta do launcher.' : `⚠ Não portátil (${pi.reason}). Os dados estão em ${pi.data}.`),
      h('p', { class: 'muted' }, pi.portable ? `Pasta: ${pi.root}. Configurações, biblioteca, imagens e vídeos ficam em “Orbita Data”; músicas em “Musicas”; temas em “Temas”; recomps em “Recomps”. Deixe também seus emuladores em “Emuladores” e as ROMs em “ROMs” para que eles viajem junto. Copie a pasta inteira para levar tudo junto, inclusive para um pendrive.` : 'Para usar o modo portátil, coloque o Orbita numa pasta onde seu usuário pode gravar (ex.: D:\\Jogos\\Orbita) e apague o arquivo nao-portatil.txt, se existir.'),
      h('div', { class: 'row-buttons' }, h('button', { class: 'btn', onclick: () => window.api.app.openRoot() }, icon('folder'), 'Abrir pasta do launcher'))),
    section('Perfil',
      textField('Seu nome', g.userName === 'Jogador' ? '' : g.userName, (v) => set({ userName: v.trim() || 'Jogador' }), { placeholder: 'Seu nome ou apelido' }),
      textField('Avatar (imagem)', g.avatar, async (v) => set({ avatar: v ? await window.api.app.copyAvatar(v) : '' }), { browse: 'file', filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }], help: 'A imagem é copiada para a pasta do launcher.' })),
    await updatesSection(),
    section('Comportamento',
      toggle('Abrir jogos e emuladores no monitor principal', g.primaryMonitor !== false, (v) => save({ general: { primaryMonitor: v } }),
        'Com mais de um monitor, leva o cursor para o monitor principal antes de abrir o jogo e move para lá as janelas que abrirem em outro. Jogos em tela cheia exclusiva seguem o monitor do cursor.'),
      toggle('Iniciar em tela cheia', g.startFullscreen, (v) => set({ startFullscreen: v })),
      toggle('Iniciar com o Windows', g.startWithWindows, (v) => set({ startWithWindows: v })),
      toggle('Sincronizar lojas ao abrir', g.syncOnStartup, (v) => set({ syncOnStartup: v })),
      toggle('Minimizar o launcher ao abrir um jogo', g.minimizeOnLaunch, (v) => set({ minimizeOnLaunch: v })),
      toggle('Voltar ao launcher quando o jogo fechar', g.restoreOnExit, (v) => set({ restoreOnExit: v })),
      toggle('Sons da interface', g.uiSounds, async (v) => { await set({ uiSounds: v }); app.applyAppearance(); }),
      toggle('Relógio 24 horas', g.clock24, (v) => set({ clock24: v })))
  ];
}

/** Atualizações pelo GitHub */
async function updatesSection() {
  const box = h('div');
  const mode = (state.settings.general.updates || {}).mode || 'ask';
  const render = (st) => {
    if (!box.isConnected && box.childElementCount) return;
    const pct = Math.round((st.progress || 0) * 100);
    const line = {
      idle: 'Ainda não verifiquei.', checking: 'Procurando atualização…', uptodate: `✓ Você está na versão mais recente (${st.current}).`,
      available: `Versão ${st.latest} disponível.` + (st.canSelfUpdate ? '' : ` Atualização automática indisponível: ${st.reason || ''}`),
      waiting: `A versão ${st.latest} acabou de sair e o arquivo ainda está sendo gerado no GitHub. Confiro de novo em alguns minutos.`,
      downloading: `Baixando a versão ${st.latest}… ${pct}%`, extracting: `Preparando a versão ${st.latest}…`,
      ready: `✓ Versão ${st.latest} baixada e conferida, pronta para instalar.`,
      error: `✕ ${st.error}`
    }[st.status] || '';
    const notes = st.notes && ['available', 'ready', 'downloading'].includes(st.status) ? st.notes.replace(/\r/g, '').split('\n').filter((l) => l.trim()).slice(0, 12).join('\n') : '';
    box.replaceChildren(...[
      h('p', { class: st.status === 'error' ? 'rc-warn' : (st.status === 'ready' || st.status === 'uptodate' ? 'rc-ok' : '') }, line),
      st.status === 'downloading' ? h('div', { class: 'hk-bar' }, h('i', { style: { width: pct + '%' } })) : null,
      notes ? h('pre', { class: 'up-notes' }, notes) : null,
      h('div', { class: 'row-buttons' },
        ['ready', 'available'].includes(st.status) && st.canSelfUpdate ? h('button', { class: 'btn primary', onclick: () => window.api.update.install() }, icon('download'), 'Atualizar agora') : null,
        h('button', { class: 'btn', onclick: async () => { render(Object.assign({}, st, { status: 'checking' })); render(await window.api.update.check()); } }, icon('refresh'), 'Procurar atualização'),
        st.url ? h('button', { class: 'btn', onclick: () => window.api.app.openExternal(st.url) }, icon('link'), 'Ver novidades') : null,
        h('button', { class: 'btn small', onclick: () => window.api.update.openLog() }, icon('folder'), 'Registro'))].filter(Boolean));
  };
  const st = await window.api.update.status();
  render(st);
  const off = window.api.on.updateStatus((s) => { if (box.isConnected) render(s); });
  return section('Atualizações',
    h('p', { class: 'muted' }, `Versão instalada: ${state.info.version}. As novidades vêm das Releases do Orbita no GitHub e o arquivo é conferido (SHA-256) antes de instalar. Seus jogos, configurações e pastas de dados não são tocados.`),
    choice('Quando sair uma versão nova', [
      { value: 'ask', label: 'Perguntar se quero atualizar (recomendado)' },
      { value: 'auto', label: 'Atualizar sozinho (baixa e instala ao abrir)' },
      { value: 'off', label: 'Nunca procurar' }
    ], mode === 'notify' ? 'ask' : mode, (v) => save({ general: { updates: { mode: v } } })),
    box);
}

async function about() {
  const info = state.info;
  const row = (k, v) => h('div', { class: 'kbd-row' }, h('span', null, k), h('b', null, v));
  return [
    h('img', { src: 'img/orbita-logo-on-dark.svg', alt: 'Orbita', style: { height: '4.2rem', margin: '0 0 1.4rem' } }),
    section('Sobre',
      h('p', null, `Versão ${info.version}. Dados em: ${info.userData}`),
      h('div', { class: 'row-buttons' }, h('button', { class: 'btn', onclick: () => window.api.app.openPath(info.userData) }, icon('folder'), 'Abrir pasta de dados'))),
    section('Controle',
      row('A', 'Abrir detalhes / confirmar'), row('B', 'Voltar'), row('X', 'Jogar o jogo em foco'), row('Y', 'Opções do jogo'),
      row('LB / RB', 'Trocar aba'), row('≡ Menu', 'Menu principal'), row('⧉ View', 'Buscar'), row('Analógico direito', 'Rolar textos')),
    section('Teclado',
      row('Setas', 'Navegar'), row('Enter / Esc', 'Confirmar / voltar'), row('Espaço ou P', 'Jogar'), row('Y', 'Opções do jogo'),
      row('Q / E', 'Trocar aba'), row('M ou F1', 'Menu'), row('/ ou F3', 'Buscar'), row('F11', 'Tela cheia'))
  ];
}
