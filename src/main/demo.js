'use strict';
// Modo demonstração (--demo): cria uma biblioteca fictícia para testar temas sem lojas instaladas.
const fs = require('fs');
const path = require('path');

const GAMES = [
  ['Neon Drift', 'steam', 'Corrida arcade em uma metrópole neon, com drifts impossíveis e trilha synthwave.', ['Corrida', 'Arcade'], 2023, 3600 * 41],
  ['Ashen Crown', 'epic', 'Um RPG de ação sombrio onde você reconstrói um reino consumido pelas cinzas.', ['RPG', 'Ação'], 2022, 3600 * 88],
  ['Starfall Odyssey', 'gog', 'Explore galáxias geradas proceduralmente e negocie com civilizações alienígenas.', ['Exploração', 'Simulação'], 2021, 3600 * 12],
  ['Pixel Knights', 'emulator', 'Clássico de plataforma 16-bit com cavaleiros, dragões e segredos escondidos.', ['Plataforma'], 1994, 3600 * 5],
  ['Deep Abyss', 'xbox', 'Sobrevivência subaquática em um oceano alienígena repleto de criaturas bioluminescentes.', ['Sobrevivência', 'Aventura'], 2024, 3600 * 23],
  ['Frostbound', 'ubisoft', 'Mundo aberto congelado; escale montanhas, cace e sobreviva ao inverno eterno.', ['Mundo aberto', 'Aventura'], 2020, 3600 * 7],
  ['Circuit Breaker', 'steam', 'Roguelike de hacking em ritmo frenético. Cada run é uma rede diferente.', ['Roguelike', 'Indie'], 2023, 3600 * 15],
  ['Wild Frontier', 'ea', 'Faroeste tático com duelos em tempo real e uma cidade para proteger.', ['Estratégia', 'Faroeste'], 2019, 3600 * 3],
  ['Mecha Tactics', 'recomp', 'Estratégia por turnos com mechas customizáveis — port nativo recompilado.', ['Estratégia'], 1999, 3600 * 9],
  ['Lunar Garden', 'manual', 'Jogo relaxante de jardinagem em uma estufa na Lua.', ['Casual', 'Simulação'], 2024, 3600 * 2],
  ['Shadow Protocol', 'battlenet', 'Stealth em terceira pessoa com espionagem e gadgets.', ['Stealth', 'Ação'], 2018, 3600 * 30],
  ['Turbo Kart 64', 'emulator', 'Kart caótico de 4 jogadores com power-ups e pistas malucas.', ['Corrida', 'Multijogador'], 1997, 3600 * 19]
];

async function seed(store) {
  if (store.listGames().length) return;
  const artDir = path.join(__dirname, '..', '..', 'tools', 'demo-art');
  const now = Date.now();
  GAMES.forEach(([name, source, desc, genres, year, pt], i) => {
    const id = `${source}:demo${i}`;
    const g = store.newGame({
      id, name, source, sourceId: 'demo' + i,
      platform: source === 'emulator' ? (i === 3 ? 'SNES' : 'Nintendo 64') : source === 'recomp' ? 'Nintendo 64' : 'PC',
      installed: i !== 7,
      launch: { type: 'exe', target: '' },
      meta: { description: desc, genres, developer: 'Estúdio Fictício', publisher: 'Orbita Demo', releaseYear: String(year), rating: 70 + (i * 7) % 25 },
      playtime: pt, lastPlayed: now - i * 86400000 * 1.7, playCount: 10 + i, favorite: i % 3 === 0, added: now - i * 3600000
    });
    g.sortName = store.sortName(name);
    const slug = name.toLowerCase().replace(/ /g, '-');
    const dir = path.join(store.mediaDir(), store.safeId(id));
    fs.mkdirSync(dir, { recursive: true });
    for (const [kind, ext] of [['cover', 'jpg'], ['hero', 'jpg'], ['logo', 'png'], ['icon', 'png'], ['wide', 'jpg']]) {
      const src = path.join(artDir, `${slug}-${kind}.${ext}`);
      if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(dir, `${kind}.${ext}`)); g.media[kind] = `${store.safeId(id)}/${kind}.${ext}`; }
    }
    g.metaFetched = now;
    store.putGame(g);
  });
  store.flush();
}

module.exports = { seed };
