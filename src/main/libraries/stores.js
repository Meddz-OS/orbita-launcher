'use strict';
const fs = require('fs');
const path = require('path');
const w = require('../util/win');

let uninstallCache = null;
async function uninstallEntries() {
  if (uninstallCache) return uninstallCache;
  const script = `$ErrorActionPreference='SilentlyContinue';
$paths='HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';
Get-ItemProperty $paths | Where-Object { $_.DisplayName } | ForEach-Object { [pscustomobject]@{ key=$_.PSChildName; name=$_.DisplayName; loc=$_.InstallLocation; pub=$_.Publisher; icon=$_.DisplayIcon; uninst=$_.UninstallString } } | ConvertTo-Json -Compress`;
  uninstallCache = await w.psJson(script);
  setTimeout(() => { uninstallCache = null; }, 30000);
  return uninstallCache;
}

/* ------------------------------- GOG ---------------------------------- */
async function importGog(cfg) {
  const games = await w.regChildren('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games');
  let galaxy = null;
  if (cfg.launchViaGalaxy) {
    const p = await w.regValue('HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\GalaxyClient\\paths', 'client');
    if (p && w.exists(path.join(p, 'GalaxyClient.exe'))) galaxy = path.join(p, 'GalaxyClient.exe');
  }
  const items = [];
  for (const g of games) {
    const v = g.values;
    if (v.dependsOn) continue; // DLC
    const id = String(v.gameID || g.name);
    const exe = v.launchCommand && v.launchCommand.match(/^"?([^"]+\.exe)"?/i) ? v.launchCommand.match(/^"?([^"]+\.exe)"?/i)[1] : v.exe;
    const launch = galaxy
      ? { type: 'exe', target: galaxy, args: `/command=runGame /gameId=${id} /path="${v.path}"`, workingDir: path.dirname(galaxy) }
      : { type: 'exe', target: exe, args: v.launchParam || '', workingDir: v.workingDir || v.path };
    if (!galaxy && (!exe || !w.exists(exe))) continue;
    items.push({ sourceId: id, name: v.gameName || v.GAMENAME || g.name, installed: true, installDir: v.path, platform: 'PC', launch });
  }
  return { items, found: games.length > 0 };
}

/* ----------------------------- Ubisoft -------------------------------- */
async function importUbisoft() {
  const installs = await w.regChildren('HKLM\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs');
  const un = await uninstallEntries();
  const items = [];
  for (const g of installs) {
    const dir = (g.values.InstallDir || '').replace(/\//g, '\\');
    if (!dir || !w.exists(dir)) continue;
    const entry = un.find((u) => u.key === `Uplay Install ${g.name}`);
    const name = entry ? entry.name : path.basename(dir.replace(/\\+$/, ''));
    items.push({
      sourceId: g.name, name, installed: true, installDir: dir, platform: 'PC',
      launch: { type: 'url', url: `uplay://launch/${g.name}/0` }
    });
  }
  return { items, found: installs.length > 0 };
}

/* ------------------------------- EA ----------------------------------- */
async function importEa() {
  const un = await uninstallEntries();
  const items = [];
  for (const u of un) {
    if (!/electronic arts|ea swiss|^ea$/i.test(u.pub || '')) continue;
    if (/^ea app$|^origin$|ea desktop/i.test(u.name || '')) continue;
    const dir = (u.loc || '').replace(/"/g, '');
    if (!dir || !w.exists(dir)) continue;
    const xmlFile = path.join(dir, '__Installer', 'installerdata.xml');
    let contentIds = [];
    const xml = w.exists(xmlFile) ? w.readText(xmlFile) : null;
    if (xml) contentIds = [...xml.matchAll(/<contentID>([^<]+)<\/contentID>/gi)].map((m) => m[1].trim());
    if (!xml && !/electronic arts/i.test(u.pub || '')) continue;
    const exe = w.findMainExe(dir, u.name);
    if (!exe) continue;
    items.push({
      sourceId: contentIds[0] || u.key, name: u.name, installed: true, installDir: dir, platform: 'PC',
      launch: { type: 'exe', target: exe, workingDir: path.dirname(exe) },
      extra: { ea: { contentIds } }
    });
  }
  return { items, found: items.length > 0 };
}

/* ---------------------------- Battle.net ------------------------------ */
const BNET_CODES = [
  [/world of warcraft classic/i, 'WoWC'], [/world of warcraft/i, 'WoW'], [/overwatch/i, 'Pro'],
  [/diablo iv/i, 'Fen'], [/diablo iii/i, 'D3'], [/diablo ii/i, 'OSI'], [/diablo immortal/i, 'ANBS'],
  [/hearthstone/i, 'WTCG'], [/heroes of the storm/i, 'Hero'], [/starcraft ii/i, 'S2'], [/starcraft/i, 'S1'],
  [/warcraft iii/i, 'W3'], [/warcraft rumble/i, 'GRY'], [/crash bandicoot 4/i, 'WLBY'], [/tony hawk/i, 'ZEUS']
];
async function importBattlenet() {
  const un = await uninstallEntries();
  const bnet = un.find((u) => /^battle\.net$/i.test(u.name || ''));
  const bnetExe = bnet && bnet.loc ? path.join(bnet.loc, 'Battle.net.exe') : null;
  const items = [];
  for (const u of un) {
    if (!/blizzard/i.test(u.pub || '') || /^battle\.net/i.test(u.name || '')) continue;
    const dir = (u.loc || '').replace(/"/g, '');
    if (!dir || !w.exists(dir)) continue;
    const code = (BNET_CODES.find(([re]) => re.test(u.name)) || [])[1];
    let launch;
    if (code && bnetExe && w.exists(bnetExe)) launch = { type: 'exe', target: bnetExe, args: `--exec="launch ${code}"`, workingDir: path.dirname(bnetExe) };
    else {
      const exe = w.findMainExe(dir, u.name);
      if (!exe) continue;
      launch = { type: 'exe', target: exe, workingDir: path.dirname(exe) };
    }
    items.push({ sourceId: code || u.key, name: u.name, installed: true, installDir: dir, platform: 'PC', launch });
  }
  return { items, found: !!bnet };
}

/* --------------------------- Xbox / Game Pass ------------------------- */
async function importXbox() {
  const script = `$ErrorActionPreference='SilentlyContinue';
$res=@();
foreach($p in Get-AppxPackage){
  if($p.IsFramework -or $p.IsResourcePackage -or $p.SignatureKind -ne 'Store'){continue}
  $loc=$p.InstallLocation; if(-not $loc){continue}
  $cfg=Join-Path $loc 'MicrosoftGame.config';
  if(-not (Test-Path -LiteralPath $cfg)){continue}
  $x=$null; try{ [xml]$x=Get-Content -LiteralPath $cfg -Raw }catch{}
  $m=Get-AppxPackageManifest $p;
  $appId=@($m.Package.Applications.Application)[0].Id;
  $name=$null; if($x){ $name=$x.Game.ShellVisuals.DefaultDisplayName }
  if(-not $name -or $name -like 'ms-resource*'){ $name=$m.Package.Properties.DisplayName }
  if(-not $name -or $name -like 'ms-resource*'){ $name=$p.Name }
  $res+=[pscustomobject]@{name=$name;pfn=$p.PackageFamilyName;appId=$appId;loc=$loc;storeId=$(if($x){$x.Game.StoreId}else{''})}
}
$res | ConvertTo-Json -Compress`;
  const list = await w.psJson(script, { timeout: 120000 });
  const items = list.filter((x) => x && x.pfn && x.appId).map((x) => ({
    sourceId: x.pfn,
    name: cleanXboxName(x.name),
    installed: true,
    installDir: x.loc,
    platform: 'PC',
    launch: { type: 'url', url: `shell:AppsFolder\\${x.pfn}!${x.appId}` },
    extra: { xbox: { storeId: x.storeId } }
  }));
  return { items, found: items.length > 0 };
}

function cleanXboxName(n) {
  n = String(n || '');
  if (/^[A-Za-z0-9]+\.[A-Za-z0-9.]+$/.test(n)) n = n.split('.').pop().replace(/([a-z])([A-Z])/g, '$1 $2');
  return n.replace(/\s*(for windows|pc|\(pc\)|- windows edition)$/i, '').trim();
}

/* ---------------------------- Amazon Games ---------------------------- */
// O Amazon Games registra cada jogo no "Programas e Recursos" com o Amazon Game Remover
// (UninstallString: ... -m Game -p amzn1.adg.product.xxxx). Abre pelo amazon-games://play/<id>.
async function importAmazon() {
  const un = await uninstallEntries();
  const items = [];
  for (const u of un) {
    const m = String(u.uninst || '').match(/Amazon Game Remover\.exe"?\s+-m\s+Game\s+-p\s+([A-Za-z0-9.\-]+)/i);
    if (!m) continue;
    const dir = (u.loc || '').replace(/"/g, '');
    if (dir && !w.exists(dir)) continue;
    items.push({ sourceId: m[1], name: u.name, installed: true, installDir: dir, platform: 'PC', launch: { type: 'url', url: `amazon-games://play/${m[1]}` } });
  }
  const app = path.join(process.env.LOCALAPPDATA || '', 'Amazon Games', 'App', 'Amazon Games.exe');
  return { items, found: items.length > 0 || w.exists(app) };
}

/* ------------------------------- itch.io ------------------------------ */
// O app do itch guarda cada jogo instalado numa pasta com .itch/receipt.json.gz (título, id, capa).
function itchDirs(cfg) {
  const def = path.join(process.env.APPDATA || '', 'itch', 'apps');
  return [def, ...((cfg && cfg.dirs) || [])].filter((d, i, a) => d && a.indexOf(d) === i);
}
function readItchReceipt(dir) {
  const zlib = require('zlib');
  for (const f of ['receipt.json.gz', 'receipt.json']) {
    const p = path.join(dir, '.itch', f);
    if (!w.exists(p)) continue;
    try {
      const raw = fs.readFileSync(p);
      return JSON.parse((f.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8'));
    } catch (_) { /* ignora */ }
  }
  return null;
}
async function importItch(cfg) {
  const items = [];
  let found = false;
  for (const base of itchDirs(cfg)) {
    let ents = [];
    try { ents = fs.readdirSync(base, { withFileTypes: true }); found = true; } catch (_) { continue; }
    for (const e of ents) {
      if (!e.isDirectory()) continue;
      const dir = path.join(base, e.name);
      const rc = readItchReceipt(dir);
      const game = rc && rc.game;
      if (!game) continue;
      if (game.classification && !/game/i.test(game.classification)) continue; // ferramentas, trilhas sonoras…
      const exe = w.findMainExe(dir, game.title || e.name, 4);
      if (!exe) continue;
      items.push({
        sourceId: String(game.id || e.name), name: game.title || prettyName(e.name), installed: true, installDir: dir, platform: 'PC',
        launch: { type: 'exe', target: exe, workingDir: path.dirname(exe) },
        meta: { description: game.shortText || '', developer: (game.user && (game.user.displayName || game.user.username)) || '' },
        extra: { art: { cover: game.stillCoverUrl || game.coverUrl || '' }, itch: { url: game.url || '' } }
      });
    }
  }
  return { items, found };
}

/* ------------------------- Rockstar Games Launcher -------------------------- */
// Os jogos do Rockstar Games Launcher aparecem no "Programas e Recursos" com
// "...\Rockstar Games\Launcher\uninstall.exe" -uninstall=<titulo>. O executável Play*.exe abre o launcher sozinho.
const ROCKSTAR_EXES = {
  gta5: ['PlayGTAV.exe', 'GTA5.exe'], gta5_enhanced: ['PlayGTAV.exe', 'GTA5_Enhanced.exe'], rdr2: ['PlayRDR2.exe', 'RDR2.exe'], rdr: ['PlayRDR.exe', 'RDR.exe'],
  gta4: ['PlayGTAIV.exe', 'GTAIV.exe'], lanoire: ['LANoire.exe'], mp3: ['MaxPayne3.exe'], bully: ['Bully.exe'],
  gta3unreal: ['Gameface/Binaries/Win64/LibertyCity.exe'], gtavcunreal: ['Gameface/Binaries/Win64/ViceCity.exe'], gtasaunreal: ['Gameface/Binaries/Win64/SanAndreas.exe'],
  gta3: ['gta3.exe'], gtavc: ['gta-vc.exe'], gtasa: ['gta_sa.exe']
};
async function importRockstar() {
  const un = await uninstallEntries();
  const items = [];
  let launcher = false;
  for (const u of un) {
    const unin = String(u.uninst || '');
    if (/^rockstar games launcher$/i.test(u.name || '')) { launcher = true; continue; }
    const m = unin.match(/Rockstar Games\\Launcher\\uninstall\.exe"?\s+-uninstall=([A-Za-z0-9_]+)/i);
    if (!m) continue;
    if (/social club|launcher/i.test(u.name || '')) continue;
    const dir = (u.loc || '').replace(/"/g, '');
    if (!dir || !w.exists(dir)) continue;
    const id = m[1].toLowerCase();
    const exe = (ROCKSTAR_EXES[id] || []).map((x) => path.join(dir, x)).find((p) => w.exists(p)) || w.findMainExe(dir, u.name);
    if (!exe) continue;
    items.push({ sourceId: id, name: u.name, installed: true, installDir: dir, platform: 'PC', launch: { type: 'exe', target: exe, workingDir: path.dirname(exe) } });
  }
  return { items, found: launcher || items.length > 0 };
}

/* --------------------- Pasta de jogos (portáteis) ---------------------- */
function scanGameFolder(folder, depth = 1) {
  const out = [];
  let ents = [];
  try { ents = fs.readdirSync(folder, { withFileTypes: true }); } catch (_) { return out; }
  for (const e of ents) {
    const p = path.join(folder, e.name);
    if (e.isDirectory()) {
      const exe = w.findMainExe(p, e.name, 3);
      if (exe) out.push({ name: prettyName(e.name), installDir: p, launch: { type: 'exe', target: exe, workingDir: path.dirname(exe) } });
    } else if (/\.(exe|lnk|url|bat|cmd)$/i.test(e.name) && !/unins|setup|redist/i.test(e.name)) {
      out.push({ name: prettyName(e.name.replace(/\.[^.]+$/, '')), installDir: folder, launch: { type: 'exe', target: p, workingDir: folder } });
    }
  }
  return out;
}

function prettyName(s) {
  return String(s).replace(/[._]+/g, ' ').replace(/\s*(v?\d+(\.\d+){1,3}|x64|win64|windows|portable)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
}

module.exports = { importGog, importUbisoft, importEa, importBattlenet, importXbox, importAmazon, importItch, importRockstar, scanGameFolder, uninstallEntries };
