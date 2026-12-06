<p align="center"><img src="assets/brand/readme-banner.png" alt="Orbita" width="100%"></p>

<p align="center"><b>Your entire game library, fullscreen and controller-ready.</b><br>Steam · Epic · GOG · Ubisoft · EA · Xbox · Battle.net · Hydra · Recomp · Emulators</p>

<p align="center"><a href="README.md">Português</a> · <b>English</b></p>

# Orbita

A fullscreen, console-style launcher that brings your whole PC game library together in one place: stores, emulators, Recomp ports and standalone games. Works with a controller (Xbox, PlayStation and anything XInput/Gamepad compatible), keyboard and mouse. The interface is available in Portuguese and English.

<p align="center"><img src="docs/screenshots/tema-series.jpg" alt="Orbita with the Series theme" width="100%"></p>

## Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/tema-aurora.jpg" alt="Aurora theme"><br><sub><b>Aurora</b>: thumbnails on top and full-screen art</sub></td>
<td width="50%"><img src="docs/screenshots/tema-spotlight.jpg" alt="Spotlight theme"><br><sub><b>Spotlight</b>: showcase with logo, description and horizontal capsules</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-costa-neon.jpg" alt="Costa Neon theme"><br><sub><b>Costa Neon</b>: sunset, palm trees and polaroids</sub></td>
<td><img src="docs/screenshots/tema-coverflow.jpg" alt="Coverflow theme"><br><sub><b>Coverflow</b>: 3D covers with reflections</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-prateleiras.jpg" alt="Shelves theme"><br><sub><b>Shelves</b>: rows by store, favorites and recent</sub></td>
<td><img src="docs/screenshots/tema-roda.jpg" alt="Wheel theme"><br><sub><b>Wheel</b>: vertical logo wheel with the game cover</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-lumen.jpg" alt="Lumen theme"><br><sub><b>Lumen</b>: light theme with Steam's horizontal capsules</sub></td>
<td><img src="docs/screenshots/tema-arcade-crt.jpg" alt="Arcade CRT theme"><br><sub><b>Arcade CRT</b>: arcade cabinet with CRT scanlines</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-grade.jpg" alt="Grid theme"><br><sub><b>Grid</b>: your whole library as covers</sub></td>
<td><img src="docs/screenshots/tema-cinema.jpg" alt="Cinema theme"><br><sub><b>Cinema</b>: vertical list and a stage with art and description</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-neon-synthwave.jpg" alt="Neon Synthwave theme"><br><sub><b>Neon Synthwave</b>: sample custom CSS theme</sub></td>
<td><img src="docs/screenshots/detalhes-do-jogo.jpg" alt="Game details"><br><sub><b>Game details</b>: description, playtime and artwork</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/menu-principal.jpg" alt="Main menu"><br><sub><b>Main menu</b>: sync, recomps, music and power</sub></td>
<td><img src="docs/screenshots/configuracoes-temas.jpg" alt="Settings"><br><sub><b>Settings</b>: theme and appearance</sub></td>
</tr>
</table>

<sub>Screenshots taken with a real user's library (interface in Portuguese). Covers, logos and artwork belong to their respective owners and are downloaded by the launcher on each user's PC.</sub>

## Getting it running

**Ready-made build (Windows 10/11, 64-bit):** extract the `.zip` and open `Orbita.exe`. No installation needed.

**From source:** install [Node.js 20+](https://nodejs.org) and, inside the project folder, run:

```
npm install
npm start          # opens the launcher
npm run demo       # opens with a fictional library, to try the themes
npm run pack:win   # builds the portable version into dist/
```

## Language

On first launch Orbita uses the Windows language: Portuguese if Windows is in Portuguese, English otherwise. You can change it in the first step of the quick setup or in **Settings › General › Language**, and the switch happens instantly. Game descriptions follow the language picked in **Settings › Artwork & metadata** (Steam provides them in several languages).

## Portable mode

Everything lives in the launcher folder, so you can copy the whole folder to another PC or run it from a USB drive:

```
Orbita.exe
Orbita Data\   settings, library, covers, backgrounds, logos, videos and cache
Musicas\        your music (just drop the files here)
Temas\          custom CSS themes
Recomps\        recomps installed from the store
Emuladores\     put your emulators here to take them along
ROMs\           and your ROMs here
```

The folder names stay in Portuguese whatever the interface language, so an install keeps working if you switch languages.

- Paths inside this folder are stored as relative, so nothing breaks if the folder moves or the USB drive gets a different letter. Keep emulators and ROMs inside the launcher folder so they travel with it.
- Music, your avatar and each game's music added through the launcher are **copied** into the folder. There's also a "Use a folder without copying" option.
- On first launch, if a library from a previous version exists in `%APPDATA%\Orbita`, it's copied over automatically.
- If the folder isn't writable (for example inside `Program Files`), the launcher uses AppData and tells you. To turn portable mode off on purpose, create a `nao-portatil.txt` file next to the executable.

## Quick setup

The first time Orbita opens, a walkthrough sets up the essentials: it detects installed stores, helps you add your SteamGridDB key (with a button to test it), finds emulators in the `Emuladores` folder and ROM folders per system, and sets up the controller shortcut and theme. To run it again: **Settings › Quick setup**.

## Main monitor

With more than one monitor, Orbita moves the cursor to the main monitor before a game opens (many games and emulators open on the cursor's monitor) and, for the next 45 seconds, moves any game window that opens on another monitor over to the main one. It works with normal, maximized and borderless fullscreen windows; each window is moved only once. Exclusive-fullscreen games can't be moved once open and follow the cursor's monitor. You can turn this off in **Settings › General**.

## First steps (manual)

1. Open **Settings › Artwork & metadata**, click **Get a free key**, generate your API key on SteamGridDB and paste it in. Without the key the launcher still downloads artwork from Steam, Epic, IGDB and libretro, but SteamGridDB is the main source.
2. In **Stores & libraries**, turn on the stores you use and click **Sync now**. Covers, backgrounds, logos, icons and descriptions are downloaded automatically.
3. In **Emulators**, click **Add emulator** and choose the `.exe`. The preset with the right arguments is detected automatically. Then add your **ROM folders**; the system is guessed from the folder name (`snes`, `ps2`, `gamecube`…).
4. Open the **recomp store** (✦ icon at the top, or Menu › Recomp store) to install native ports with one click. Games you already have in **RecompLauncher** and **Hydra** are added automatically.
5. In **Appearance & themes**, pick one of the 11 looks. In **Music**, choose the soundtrack style or add your own music.

## Integrations

| Source | What gets imported | How it launches |
|---|---|---|
| Steam | Installed games from every library folder plus local playtime. Optionally uninstalled games too (Steam Web API key) | `steam://rungameid/` |
| Epic Games | Installed games. Optionally uninstalled games too (Epic launcher catalog cache) | Epic Games Launcher protocol |
| GOG | Installed games (GOG Galaxy registry) | executable directly or through Galaxy |
| Xbox / Game Pass | Microsoft Store/GDK games (folders with `MicrosoftGame.config`) | `shell:AppsFolder` |
| Ubisoft Connect | Installed games | `uplay://launch/` |
| EA app | Installed games | main executable |
| Battle.net | Installed games | `Battle.net.exe --exec="launch …"` |
| Amazon Games | Installed games (Windows registry) | `amazon-games://play/` |
| itch.io | Games installed by the itch app, with title, cover and description (`.itch\receipt.json.gz`) | main executable |
| Rockstar Games Launcher | Installed games | the game's executable (starts the Rockstar launcher) |
| RecompLauncher (elripalda) | Installed games (`%APPDATA%\com.recomplauncher.app\library.json`), playtime and artwork from its catalog | `RecompLauncher.exe --play <id>` (its cloud saves) or the executable directly |
| Hydra Launcher | Games with an executable in the Hydra library (`hydra-db`), playtime, artwork and recomps installed by Hydra | `hydralauncher://run` (Hydra tracks time and achievements) or the executable directly |
| Orbita recomp store | Recomps installed by Orbita itself | executable, with the game copy arguments |
| N64Recomp Launcher (SirDiabo) | Ports installed in `Apps\` and listed in `apps.json` | executable directly or `--run "Name"` |
| Watched folders | Each subfolder becomes a game, with the main executable detected | executable |
| Emulators | Each ROM becomes a game | emulator + preset arguments |

**Emulators with presets:** RetroArch (with a core per system), DuckStation, PCSX2, RPCS3, shadPS4, PPSSPP, Vita3K, Dolphin, Cemu, Ryujinx/Ryubing, Eden/Citron/Sudachi, Azahar/Lime3DS/Citra, melonDS, mGBA, Snes9x, Mesen, Project64, simple64/RMG, Flycast, Redream, xemu, Xenia/Xenia Canary, MAME and DOSBox. Any other emulator works as "Custom". In the arguments you can use `{rom}`, `{romName}`, `{romDir}`, `{emuDir}` and `{core}`.

### Filters by system

Emulator games are separated by system (SNES, PS2, GameCube…) in the filter, in the Spotlight sidebar and in the Shelves rows, instead of all showing up together as "Emulator".

### Multi-disc games

PS1, Sega CD, Saturn, Dreamcast, GameCube, Wii and PC Engine CD games with several discs (e.g. `Final Fantasy VII (Disc 1).cue`, `(Disc 2)`…) and no `.m3u` file become a single game: Orbita creates the disc list and launches the game through it. Disc swapping is done by the emulator: in DuckStation and RetroArch from the quick menu ("Change disc"), and Dolphin swaps on its own when the game asks. By default the list is kept in `Orbita Data\listas-de-discos` and your ROMs are untouched; in **Settings › Emulators** you can create the list next to the discs instead, so it also works when opening the emulator directly.

## Artwork and info

Search order: **SteamGridDB → Steam (local cache, CDN and store) → Epic → IGDB → libretro-thumbnails (for ROMs) → Wikipedia (for descriptions)**. To change any artwork, open the game and choose **Artwork**. Every option from every source shows up there, and you can also search another game on SteamGridDB, use a file from your PC or paste a URL. Artwork you pick by hand is never overwritten by automatic updates.

## Recomp store

Recomps are native PC versions of console games. The store uses the same catalog as RecompLauncher (recomplauncher.com), with each project's cover, background and logo.

- **Install and update:** downloads the Windows build straight from the project's GitHub, verifies the SHA-256 published by GitHub, extracts it and finds the executable. On updates, your saves and settings inside the folder are kept.
- **Set up game copy:** you pick your ROM, ISO or folder and Orbita does the rest when the project allows: converts N64 ROMs to `.z64`, checks the version by hash, copies it where the game expects, writes the path into the config file or passes it as an argument. Projects that ask for the file in their own menu tell you so.
- **No game files:** the store only downloads the projects' programs; you use your own copy.
- Installed games go into the `Recomps` folder next to the launcher (you can change this in Settings › Recomps). If GitHub complains about rate limits, add a token there too.

## Background music

- **Generative tracks:** Orbita composes music live, with no files and no copyright, in 5 styles: Deep space, Lo-fi chill, Synthwave neon, Chiptune 8-bit and Calm piano (or rotating through them).
- **Your music:** add folders or files (MP3, OGG, FLAC, WAV, M4A, OPUS), shuffled or not, or mix them with the generative tracks.
- **Per-game theme:** in Edit game › Game music, pick a track that plays while that game is focused.
- Music pauses automatically while a game is open and when the launcher is minimized. **RT** skips the track and **LT** pauses (on the keyboard, **N** and **K**).

### Background videos

Each game can have a video that plays behind the screen while it's focused and on the details page. You can use a Steam trailer or your own video (MP4 or WEBM) in Game options › Choose background video. Automatic trailer downloads live in Settings › Artwork & metadata and are off by default because they take up space. Videos play muted by default; with sound on, background music pauses while the video plays.

## Themes

- **Series:** side panel with logo, playtime and buttons, plus a carousel of tall covers.
- **Aurora:** thumbnails on top, full-screen art and a big Play button.
- **Spotlight:** sidebar by store and system, large logo, genres, description and a row of banners.
- **Costa Neon:** pink and orange sunset, palm trees, cinema bars and polaroid covers (inspired by the look of GTA VI; a fan theme with no Rockstar marks).
- **Shelves:** several rows (continue playing, favorites, by store, by system). LB/RB jumps between rows.
- **Wheel:** arcade-style vertical logo wheel, with the game's cover and info.
- **Coverflow:** 3D covers with reflections.
- **Lumen (light):** light theme with Steam's horizontal capsules and round shortcuts.
- **Arcade CRT:** neon arcade with CRT scanlines and a glowing marquee.
- **Grid:** your whole library as a grid of covers.
- **Cinema:** vertical list and a stage with art and description.

You can also change the accent color, background dimming and blur, and card size. To make your own theme, use **Open custom themes folder** and copy `exemplo-neon.css`. The first line sets the name and the base layout.

## Controls

| Controller | Keyboard | Action |
|---|---|---|
| A | Enter | Details / confirm |
| B | Esc | Back |
| X | Space or P | Play |
| Y | Y | Game options |
| LB / RB | Q / E | Switch tab |
| Menu (≡) | M or F1 | Menu (includes shut down / sleep PC) |
| View (⧉) | / or F3 | Search |
| RT / LT | N / K | Next track / pause music |
| Right stick | — | Scroll text |
| — | F11 | Toggle fullscreen |

With a controller, text fields open an on-screen keyboard.

**Settings › Controller** shows live what Orbita is receiving from the controller and lets you swap A/B (Nintendo layout), turn off vibration and adjust the stick dead zone. Generic (DirectInput) controllers work too, including the D-pad.

### In-game menu

With a game launched by Orbita, **quickly tap Select + Start** to open the in-game menu on top of it: **Resume game**, **Back to Orbita** (the game stays open), **Save state** and **Load state** (slot 1, in RetroArch, PPSSPP, PCSX2, Dolphin, mGBA, Snes9x, Mesen, melonDS and Project64, using each one's default shortcuts), **Take screenshot** (saved to `Orbita Data\capturas`) and **Close game**. It also shows the session time, the clock and the controller battery. B goes back to the game. Exclusive-fullscreen games don't accept anything on top: with those, the menu makes the game minimize while it's open.

### Closing a game with the controller

Hold **Select + Start** for 1 second with a game open to close it and return to Orbita. The emulator is asked to close (so it has time to save) and is only forced if it doesn't respond. It works with the game in the foreground because it reads the controller directly from Windows (XInput; PlayStation controllers also through DirectInput). So the shortcut closes right away, Orbita turns off the emulators' "are you sure you want to quit?" prompt: in Dolphin only while playing, and in PCSX2, DuckStation, RPCS3, Ryujinx, Eden/Citron/Sudachi and Azahar/Citra by changing only that option in their config file (the original is saved as `.orbita-bak`). You can turn this off in the settings. In **Settings › Controller** you can change the combination (LB + RB + Select + Start, L3 + R3…), the hold time and whether it applies only to emulators and recomps (default) or to every game. The **Shortcut test** there shows what Windows is reading from the controller.

## Organizing the library

- **Status:** mark each game as Playing, Backlog, Beaten, 100% or Abandoned (button in the details or Y › Status…). Beaten and 100% games get a badge on the cover.
- **Your rating:** 1 to 5 stars (Y › Your rating…).
- **Sorting:** in the filter, sort every tab by name, last played, time played, added, year, critic rating, your rating, status or how long to beat. "Tab default" keeps each tab's own order.
- **Filter by status:** in the filter, and in automatic collection rules too.
- **Same game on several stores:** a game you own on Steam and Epic, for example, shows up only once. It opens through the installed copy (or the most played one), the others are listed under "Also on" in the details and time played is added up. You can turn it off in Settings › Stores & libraries, or split a single copy.
- **How long to beat:** the details show how long it takes to finish the main story, main + extras and 100%, from HowLongToBeat. In Settings › Artwork & metadata you can look it up for every game at once.

## Achievements and statistics

- **Steam achievements:** shown in the game details (how many you have, a progress bar and the latest unlocked), with a screen listing all of them. They are read from Steam's own files on your PC (`appcache\stats` folder), so no public profile or key is needed: the game just has to have been opened through Steam once. For games never opened on the PC, Orbita uses the Steam Web API key if you have one (then the profile needs public "Game details").
- **RetroAchievements:** for emulator games. In Settings › Achievements, enter your username and the site's Web API Key. The game is recognized by its ROM file (cartridges) or by name (discs). Points are shown too, and you can count hardcore mode only.
- Achievements refresh when you open the details and right after you close the game.
- **Statistics** (Menu › Statistics): hours played, games in the library, played, beaten, hours this month, achievements, hours per month and per weekday, by store and system, most played genres, top 10 most played, status and recent achievements. The session history is kept in `Orbita Data\historico-de-sessoes.jsonl` and starts counting in version 1.11.

## Per-game emulator and screenshots

- **Per-game emulator and core** (Y › Emulator and core…): use another emulator, another RetroArch core (listed from its `cores` folder) or other arguments for that game only. Other games in the folder keep the usual emulator.
- **Screenshots:** the details show the game's screenshots and Y › Screenshots opens a full-screen gallery (previous/next with the controller). Orbita gathers screenshots from the in-game menu, Steam (F12), RetroArch, mGBA, melonDS, DuckStation, PCSX2, Snes9x, Mesen and MAME, and the Xbox Game Bar. You can add another folder and use a screenshot as the game's background.

## Collections

Open **Menu › Collections** (or the filter, or a game's menu with the Y button › Collections…) to group games your way:

- **Manual**: you pick the games, from a searchable list or from each game's menu.
- **Automatic**: builds itself from rules: stores and systems, name or genre, played or never played, installed, favorite, minimum and maximum time played, played in the last days, not played for a while, recently added, release year and minimum rating. Ready-made templates: Never played, Installed and never played, Played in the last month, Forgotten, More than 20 hours, Well rated and Retro.

Each collection has its own sort order and can become a **tab on the home screen** (switch with LB/RB, and it can be the starting tab). Without a tab, it shows up in the library filter.

## Save backup

When you close an emulator or recomp game, Orbita keeps a copy of its saves and save states in `Orbita Data\backups-de-saves` (one .zip per backup, only when something changed, keeping the 10 latest per game). It already knows where RetroArch, DuckStation, PCSX2, RPCS3, shadPS4, PPSSPP, Vita3K, Dolphin, Cemu, Ryujinx, Eden/Citron/Sudachi, Azahar/Citra, melonDS, mGBA, Snes9x, Mesen, Project64, simple64, Flycast, Xenia and MAME keep their saves, portable versions included.

From a game's menu (Y › **Saves and backups**) you can see where the saves are, back up right away, restore an older backup (current saves are backed up first, so you can undo it) and choose the save folder of any other game, PC games included. In **Settings › Saves** you choose how many backups to keep, the maximum size and the folder (a folder in OneDrive, Google Drive or Dropbox takes the backups to the cloud).

## Playtime

Time is measured from the processes running inside the game folder (for store games) or from the emulator process. Steam playtime is imported on the first sync.

## Updates

Orbita checks this repository's Releases for new versions on launch and every 6 hours. When it finds one, it shows what's new and asks whether you want to update (**Update now**, **Later** or **Skip this version**). The file is verified against the SHA-256 published by GitHub before installing; Orbita closes for a few seconds and opens again already updated. Your data is not touched. In **Settings › General › Updates** you can switch to "Update automatically" or "Never check". Automatic updating only works when Orbita is in a writable folder (the same requirement as portable mode).

## Where data lives

In the `Orbita Data` folder next to the executable (see Portable mode).

## Known limitations

- Amazon Games, itch.io and Rockstar don't have automatic import yet. Use watched folders or add the executable.
- Some Game Pass games installed inside `WindowsApps` (a protected folder) may not show up. Those installed in `C:\XboxGames` show up normally.
- From the Hydra integration only the library is imported; Hydra's download sources are not integrated.
- Recomps hosted outside GitHub (GitLab, Forgejo) need to be installed through RecompLauncher itself.
- The executable isn't digitally signed, so Windows SmartScreen may warn you on first launch. Click "More info › Run anyway".

## Translations

The code is written in Portuguese and other languages are Portuguese → language dictionaries in `src/renderer/locales/`. To translate into a new language or fix a translation, see `tools/i18n/README.md`. `npm run i18n` lists any new string that's missing a translation.

## Visual identity

The logo, icons and colors live in `assets/brand/` (generated by `tools/make_brand.py`). Palette: space `#0B0D1A`, violet `#8B5CF6`, pink `#EC4899`, cyan `#22D3EE`. Fonts: Poppins (headings) and Inter (interface), both SIL OFL and bundled in `src/renderer/fonts`.

## License

Code under the MIT license (see `LICENSE`). Third-party components in `THIRD_PARTY_NOTICES.md`. Orbita is not affiliated with Valve, Epic, Rockstar, Microsoft or any integrated store; names belong to their owners.
