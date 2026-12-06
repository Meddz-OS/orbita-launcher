<p align="center"><img src="assets/brand/readme-banner.png" alt="Orbita" width="100%"></p>

<p align="center"><b>Sua biblioteca inteira de jogos, em tela cheia e no controle.</b><br>Steam · Epic · GOG · Ubisoft · EA · Xbox · Battle.net · Hydra · Recomp · Emuladores</p>

<p align="center"><b>Português</b> · <a href="README.en.md">English</a></p>

# Orbita

Launcher em tela cheia, estilo console, para juntar toda a sua biblioteca de jogos do PC num lugar só: lojas, emuladores, ports do Recomp e jogos avulsos. Funciona com controle (Xbox, PlayStation e outros compatíveis com XInput/Gamepad), teclado e mouse. Interface em português e inglês.

<p align="center"><img src="docs/screenshots/tema-series.jpg" alt="Orbita com o tema Series" width="100%"></p>

## Capturas de tela

<table>
<tr>
<td width="50%"><img src="docs/screenshots/tema-aurora.jpg" alt="Tema Aurora"><br><sub><b>Aurora</b>: miniaturas no topo e arte em tela cheia</sub></td>
<td width="50%"><img src="docs/screenshots/tema-spotlight.jpg" alt="Tema Spotlight"><br><sub><b>Spotlight</b>: vitrine com logo, descrição e capas horizontais</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-costa-neon.jpg" alt="Tema Costa Neon"><br><sub><b>Costa Neon</b>: pôr do sol, palmeiras e polaroides</sub></td>
<td><img src="docs/screenshots/tema-coverflow.jpg" alt="Tema Coverflow"><br><sub><b>Coverflow</b>: capas em 3D com reflexo</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-prateleiras.jpg" alt="Tema Prateleiras"><br><sub><b>Prateleiras</b>: fileiras por loja, favoritos e recentes</sub></td>
<td><img src="docs/screenshots/tema-roda.jpg" alt="Tema Roda"><br><sub><b>Roda</b>: roda vertical de logos com a capa do jogo</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-lumen.jpg" alt="Tema Lumen"><br><sub><b>Lumen</b>: tema claro com capas horizontais da Steam</sub></td>
<td><img src="docs/screenshots/tema-arcade-crt.jpg" alt="Tema Arcade CRT"><br><sub><b>Arcade CRT</b>: fliperama com linhas de TV de tubo</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-grade.jpg" alt="Tema Grade"><br><sub><b>Grade</b>: a biblioteca inteira em capas</sub></td>
<td><img src="docs/screenshots/tema-cinema.jpg" alt="Tema Cinema"><br><sub><b>Cinema</b>: lista vertical e palco com arte e descrição</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tema-neon-synthwave.jpg" alt="Tema Neon Synthwave"><br><sub><b>Neon Synthwave</b>: exemplo de tema personalizado em CSS</sub></td>
<td><img src="docs/screenshots/detalhes-do-jogo.jpg" alt="Detalhes do jogo"><br><sub><b>Detalhes do jogo</b>: descrição, tempo jogado e artes</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/menu-principal.jpg" alt="Menu principal"><br><sub><b>Menu principal</b>: sincronizar, recomps, música e energia</sub></td>
<td><img src="docs/screenshots/configuracoes-temas.jpg" alt="Configurações"><br><sub><b>Configurações</b>: escolha de tema e aparência</sub></td>
</tr>
</table>

<sub>Capturas com a biblioteca real de um usuário. Capas, logos e artes pertencem aos seus respectivos donos e são baixadas pelo launcher no PC de cada usuário.</sub>

## Como rodar

**Versão pronta (Windows 10/11, 64 bits):** extraia o `.zip` e abra `Orbita.exe`. Não precisa instalar.

**Pelo código-fonte:** instale o [Node.js 20+](https://nodejs.org) e, dentro da pasta do projeto, rode:

```
npm install
npm start          # abre o launcher
npm run demo       # abre com uma biblioteca fictícia, para testar os temas
npm run pack:win   # gera a versão portátil em dist/
```

## Idioma

Na primeira abertura, o Orbita usa o idioma do Windows: português se o Windows estiver em português, inglês nos outros casos. Dá para trocar na primeira etapa da configuração rápida ou em **Configurações › Geral › Idioma**, e a troca é na hora. As descrições dos jogos seguem o idioma escolhido em **Configurações › Artes e metadados**.

## Modo portátil

Tudo fica na pasta do launcher, então você pode copiar a pasta inteira para outro PC ou rodar de um pendrive:

```
Orbita.exe
Orbita Data\   configurações, biblioteca, capas, fundos, logos, vídeos e cache
Musicas\        suas músicas (é só soltar os arquivos aqui)
Temas\          temas CSS personalizados
Recomps\        recomps instalados pela loja
Emuladores\     coloque seus emuladores aqui para levar junto
ROMs\           e suas ROMs aqui
```

- Caminhos dentro dessa pasta são guardados como relativos, então nada quebra se a pasta mudar de lugar ou o pendrive mudar de letra. Mantenha emuladores e ROMs dentro da pasta do launcher para que eles viajem junto.
- Músicas, avatar e a música de cada jogo que você adiciona pelo launcher são **copiados** para a pasta. Também há a opção "Usar uma pasta sem copiar".
- Na primeira vez que abre, se existir uma biblioteca da versão anterior em `%APPDATA%\Orbita`, ela é copiada para cá automaticamente.
- Se a pasta não permitir gravação (por exemplo, dentro de `Arquivos de Programas`), o launcher usa o AppData e avisa. Para desligar o modo portátil de propósito, crie um arquivo `nao-portatil.txt` ao lado do executável.

## Vídeos de fundo

Cada jogo pode ter um vídeo que toca atrás da tela quando ele está em foco e na página de detalhes. Você pode usar um trailer da Steam ou um vídeo seu (MP4 ou WEBM) em Opções do jogo › Escolher vídeo de fundo. O download automático de trailers fica em Configurações › Artes e metadados e vem desligado por ocupar espaço. Os vídeos tocam sem som por padrão; com o som ligado, a música de fundo pausa enquanto o vídeo toca.

## Primeiros passos

1. Abra **Configurações › Artes e metadados**, clique em **Obter chave grátis**, gere sua chave de API no SteamGridDB e cole no campo. Sem a chave o launcher ainda baixa artes da Steam, da Epic, do IGDB e do libretro, mas o SteamGridDB é a fonte principal.
2. Em **Lojas e bibliotecas**, ligue as lojas que você usa e clique em **Sincronizar agora**. Capas, fundos, logos, ícones e descrições (em português, quando a Steam tem) são baixados sozinhos.
3. Em **Emuladores**, clique em **Adicionar emulador** e escolha o `.exe`. O preset com os argumentos certos é detectado automaticamente. Depois adicione as **Pastas de ROMs**; o sistema é adivinhado pelo nome da pasta (`snes`, `ps2`, `gamecube`…).
4. Abra a **loja de recomps** (ícone ✦ no topo, ou Menu › Loja de recomps) para instalar ports nativos com um clique. Os jogos que você já tem no **RecompLauncher** e no **Hydra** entram sozinhos.
5. Em **Aparência e temas**, escolha um dos 11 visuais. Em **Música**, escolha o estilo da trilha ou adicione suas músicas.

## Integrações

| Fonte | O que importa | Como abre |
|---|---|---|
| Steam | Jogos instalados em todas as bibliotecas e tempo de jogo local. Opcionalmente, também os não instalados (chave da Steam Web API) | `steam://rungameid/` |
| Epic Games | Jogos instalados. Opcionalmente, também os não instalados (cache de catálogo do launcher da Epic) | protocolo do Epic Games Launcher |
| GOG | Jogos instalados (registro do GOG Galaxy) | executável direto ou pelo Galaxy |
| Xbox / Game Pass | Jogos da Microsoft Store/GDK (pastas com `MicrosoftGame.config`) | `shell:AppsFolder` |
| Ubisoft Connect | Jogos instalados | `uplay://launch/` |
| EA app | Jogos instalados | executável principal |
| Battle.net | Jogos instalados | `Battle.net.exe --exec="launch …"` |
| Amazon Games | Jogos instalados (registro do Windows) | `amazon-games://play/` |
| itch.io | Jogos instalados pelo app do itch, com título, capa e descrição (`.itch\receipt.json.gz`) | executável principal |
| Rockstar Games Launcher | Jogos instalados | executável do jogo (abre o launcher da Rockstar) |
| RecompLauncher (elripalda) | Jogos instalados (`%APPDATA%\com.recomplauncher.app\library.json`), tempo de jogo e artes do catálogo dele | `RecompLauncher.exe --play <id>` (saves na nuvem dele) ou executável direto |
| Hydra Launcher | Jogos com executável na biblioteca do Hydra (`hydra-db`), tempo de jogo, artes e recomps instalados pelo Hydra | `hydralauncher://run` (o Hydra conta tempo e conquistas) ou executável direto |
| Loja de recomps do Orbita | Recomps instalados pelo próprio Orbita | executável, com os argumentos da cópia do jogo |
| N64Recomp Launcher (SirDiabo) | Ports instalados em `Apps\` e listados no `apps.json` | executável direto ou `--run "Nome"` |
| Pastas monitoradas | Cada subpasta vira um jogo, com o executável principal detectado | executável |
| Emuladores | Cada ROM vira um jogo | emulador + argumentos do preset |

**Emuladores com preset:** RetroArch (com core por sistema), DuckStation, PCSX2, RPCS3, shadPS4, PPSSPP, Vita3K, Dolphin, Cemu, Ryujinx/Ryubing, Eden/Citron/Sudachi, Azahar/Lime3DS/Citra, melonDS, mGBA, Snes9x, Mesen, Project64, simple64/RMG, Flycast, Redream, xemu, Xenia/Xenia Canary, MAME e DOSBox. Qualquer outro emulador funciona como "Personalizado". Nos argumentos você pode usar `{rom}`, `{romName}`, `{romDir}`, `{emuDir}` e `{core}`.

## Artes e informações

A ordem de busca é: **SteamGridDB → Steam (cache local, CDN e loja) → Epic → IGDB → libretro-thumbnails (para ROMs) → Wikipédia (para descrições)**. Para trocar qualquer arte, abra o jogo e escolha **Artes**. Lá aparecem todas as opções de cada fonte, e você também pode buscar outro jogo no SteamGridDB, usar um arquivo do PC ou colar uma URL. As artes escolhidas à mão nunca são sobrescritas pela atualização automática.

## Loja de recomps

Recomps são versões nativas de PC de jogos de console. A loja usa o mesmo catálogo do RecompLauncher (recomplauncher.com), com capa, fundo e logo de cada projeto.

- **Instalar e atualizar:** baixa a versão para Windows direto do GitHub do projeto, confere o SHA-256 publicado pelo GitHub, extrai e acha o executável. Na atualização, seus saves e configurações dentro da pasta ficam.
- **Configurar cópia do jogo:** você escolhe a sua ROM, ISO ou pasta e o Orbita faz o resto quando o projeto permite: converte ROMs de N64 para `.z64`, confere a versão pelo hash, copia para o lugar que o jogo espera, escreve o caminho no arquivo de configuração ou passa por argumento. Projetos que pedem o arquivo no próprio menu avisam isso.
- **Nada de arquivos de jogo:** a loja só baixa os programas dos projetos; você usa a sua própria cópia.
- Os jogos instalados vão para a pasta `Recomps` ao lado do launcher (dá para mudar em Configurações › Recomps). Se o GitHub reclamar de limite de consultas, adicione um token lá também.

## Música de fundo

- **Trilhas generativas:** o Orbita compõe música ao vivo, sem arquivos e sem direitos autorais, em 5 estilos: Espaço profundo, Lo-fi chill, Synthwave neon, Chiptune 8-bit e Piano calmo (ou variando entre eles).
- **Suas músicas:** adicione pastas ou arquivos (MP3, OGG, FLAC, WAV, M4A, OPUS), em ordem aleatória ou não, ou misture com as trilhas generativas.
- **Tema por jogo:** em Editar jogo › Música do jogo, escolha uma faixa que toca quando aquele jogo está em foco.
- A música pausa sozinha enquanto um jogo está aberto e quando o launcher é minimizado. **RT** troca de faixa e **LT** pausa (no teclado, **N** e **K**).

## Temas

- **Series:** painel lateral com logo, tempo de jogo e botões, e carrossel de capas altas.
- **Aurora:** miniaturas no topo, arte em tela cheia e botão Jogar grande.
- **Spotlight:** barra lateral por loja, logo grande, gêneros, descrição e fileira de banners.
- **Costa Neon:** pôr do sol rosa e laranja, palmeiras, barras de cinema e capas em polaroide (inspirado na estética de GTA VI; tema de fã, sem marcas da Rockstar).
- **Prateleiras:** várias fileiras (continue jogando, favoritos, por loja, por console). LB/RB pula entre fileiras.
- **Roda:** roda vertical de logos estilo fliperama, com a capa e a ficha do jogo.
- **Coverflow:** capas em 3D com reflexo.
- **Lumen (claro):** tema claro com as capas horizontais da Steam e atalhos redondos.
- **Arcade CRT:** fliperama neon com linhas de TV de tubo e letreiro iluminado.
- **Grade:** a biblioteca inteira em grade de capas.
- **Cinema:** lista vertical e palco com arte e descrição.

Também dá para trocar a cor de destaque, o escurecimento e o desfoque do fundo e o tamanho dos cards. Para criar um tema próprio, use **Abrir pasta de temas personalizados** e copie o `exemplo-neon.css`. A primeira linha define o nome e o layout base.

## Controles

| Controle | Teclado | Ação |
|---|---|---|
| A | Enter | Detalhes / confirmar |
| B | Esc | Voltar |
| X | Espaço ou P | Jogar |
| Y | Y | Opções do jogo |
| LB / RB | Q / E | Trocar aba |
| Menu (≡) | M ou F1 | Menu (inclui desligar/suspender o PC) |
| View (⧉) | / ou F3 | Buscar |
| Analógico direito | — | Rolar textos |
| RT / LT | N / K | Próxima faixa / pausar música |
| — | F11 | Alternar tela cheia |

Com o controle, os campos de texto abrem um teclado virtual.

**Configurações › Controle** mostra ao vivo o que o Orbita está recebendo do controle e permite inverter A/B (layout Nintendo), desligar a vibração e ajustar a zona morta do analógico. Controles genéricos (DirectInput) também funcionam, inclusive o D-pad.

## Tempo de jogo

O tempo é medido pelos processos que rodam dentro da pasta do jogo (para jogos de loja) ou pelo processo do emulador. O tempo da Steam é importado na primeira sincronização.

## Onde ficam os dados

Na pasta `Orbita Data`, ao lado do executável (veja Modo portátil).

## Limitações conhecidas

- Amazon Games, itch.io e Rockstar ainda não têm importação automática. Use as pastas monitoradas ou adicione o executável.
- Alguns jogos do Game Pass instalados dentro de `WindowsApps` (pasta protegida) podem não aparecer. Os instalados em `C:\XboxGames` aparecem normalmente.
- Da integração com o Hydra, só a biblioteca é importada; as fontes de download do Hydra não são integradas.
- Recomps hospedados fora do GitHub (GitLab, Forgejo) precisam ser instalados pelo próprio RecompLauncher.
- O executável não é assinado digitalmente, então o Windows SmartScreen pode avisar na primeira execução. Clique em "Mais informações › Executar assim mesmo".

## Jogos de vários discos

Jogos de PS1, Sega CD, Saturn, Dreamcast, GameCube, Wii e PC Engine CD com vários discos (ex.: `Final Fantasy VII (Disc 1).cue`, `(Disc 2)`…) e sem arquivo `.m3u` viram um jogo só: o Orbita cria a lista de discos e abre o jogo por ela. A troca de disco é feita pelo emulador: no DuckStation e no RetroArch pelo menu rápido ("Trocar disco"), e o Dolphin troca sozinho quando o jogo pede. Por padrão a lista fica na pasta `Orbita Data\listas-de-discos` e suas ROMs não são alteradas; em **Configurações › Emuladores** dá para criar a lista ao lado dos discos, para valer também abrindo o emulador direto.

## Configuração rápida

Na primeira vez que o Orbita abre, um passo a passo configura o essencial: detecta as lojas instaladas, ajuda a colocar a chave da SteamGridDB (com botão para testar), encontra emuladores na pasta `Emuladores` e as pastas de ROMs por sistema, configura o atalho do controle e o tema. Para refazer depois: **Configurações › Configuração rápida**.

## Monitor principal

Com mais de um monitor, o Orbita leva o cursor para o monitor principal antes de abrir um jogo (muitos jogos e emuladores abrem no monitor do cursor) e, nos 45 segundos seguintes, move para o principal as janelas do jogo que abrirem em outro monitor. Funciona com janela normal, maximizada e tela cheia sem bordas; cada janela é movida uma vez só. Jogos em tela cheia exclusiva não podem ser movidos depois de abertos e seguem o monitor do cursor. Dá para desligar em **Configurações › Geral**.

## Menu dentro do jogo

Com um jogo aberto pelo Orbita, dê um **toque rápido em Select + Start** para abrir o menu do jogo, por cima dele: **Continuar jogando**, **Voltar ao Orbita** (o jogo continua aberto), **Salvar estado** e **Carregar estado** (slot 1, em RetroArch, PPSSPP, PCSX2, Dolphin, mGBA, Snes9x, Mesen, melonDS e Project64, usando os atalhos padrão de cada um), **Capturar tela** (salva em `Orbita Data\capturas`) e **Fechar jogo**. Também mostra o tempo da sessão, o relógio e a bateria do controle. B volta ao jogo. Jogos em tela cheia exclusiva não aceitam nada por cima: neles o menu faz o jogo minimizar enquanto está aberto.

## Fechar o jogo pelo controle

Segure **Select + Start** por 1 segundo, com o jogo aberto, para fechá-lo e voltar ao Orbita. O emulador recebe um pedido para fechar (dá tempo de salvar) e só é forçado se não responder. Funciona com o jogo em primeiro plano porque lê o controle direto do Windows (XInput; controles PlayStation também em DirectInput). Para o atalho fechar na hora, o Orbita desliga a pergunta "tem certeza que quer sair?" dos emuladores: no Dolphin só durante o jogo, e no PCSX2, DuckStation, RPCS3, Ryujinx, Eden/Citron/Sudachi e Azahar/Citra mudando só essa opção no arquivo de configuração deles (o original fica salvo como `.orbita-bak`). Dá para desligar isso nas configurações. Em **Configurações › Controle** dá para trocar a combinação (LB + RB + Select + Start, L3 + R3…), o tempo e se vale só para emuladores e recomps (padrão) ou para todos os jogos.

## Organizar a biblioteca

- **Status:** marque cada jogo como Jogando, Na fila, Zerado, 100% ou Abandonado (botão nos detalhes ou Y › Status…). Zerados e 100% ganham um selo na capa.
- **Sua nota:** de 1 a 5 estrelas (Y › Sua nota…).
- **Ordenar:** no filtro, ordene todas as abas por nome, jogado por último, tempo jogado, adicionado, ano, nota da crítica, sua nota, status ou tempo para zerar. "Padrão da aba" mantém a ordem própria de cada uma.
- **Filtrar por status:** no filtro, e também nas regras das coleções automáticas.
- **Mesmo jogo em várias lojas:** um jogo que você tem na Steam e na Epic, por exemplo, aparece uma vez só. Ele abre pela cópia instalada (ou a mais jogada), as outras ficam em "Também em" nos detalhes e o tempo jogado é somado. Dá para desligar em Configurações › Lojas e bibliotecas, ou separar uma cópia só.
- **Tempo para zerar:** os detalhes mostram quanto tempo leva para terminar a história, a história com extras e 100%, segundo o HowLongToBeat. Em Configurações › Artes e metadados dá para buscar de todos os jogos de uma vez.

## Conquistas e estatísticas

- **Conquistas da Steam:** aparecem nos detalhes do jogo (quantas você tem, barra de progresso e as últimas desbloqueadas), com uma tela com a lista completa. São lidas dos arquivos da própria Steam no seu PC (pasta `appcache\stats`), então não precisa de perfil público nem de chave: basta o jogo ter sido aberto pela Steam uma vez. Para jogos nunca abertos no PC, o Orbita usa a chave da Steam Web API, se você tiver uma (aí o perfil precisa ter "Detalhes de jogos" público).
- **RetroAchievements:** para jogos de emulador. Em Configurações › Conquistas, coloque seu usuário e a Web API Key do site. O jogo é reconhecido pelo arquivo da ROM (cartuchos) ou pelo nome (discos). Mostra também os pontos e dá para contar só o modo hardcore.
- As conquistas são atualizadas ao abrir os detalhes e logo depois de fechar o jogo.
- **Estatísticas** (Menu › Estatísticas): horas jogadas, jogos na biblioteca, já jogados, zerados, horas deste mês, conquistas, horas por mês e por dia da semana, por loja e sistema, gêneros mais jogados, os 10 mais jogados, status e conquistas recentes. O histórico de sessões fica em `Orbita Data\historico-de-sessoes.jsonl` e começa a contar na versão 1.11.

## Emulador por jogo e prints

- **Emulador e core por jogo** (Y › Emulador e core…): use outro emulador, outro core do RetroArch (a lista vem da pasta `cores`) ou outros argumentos só para aquele jogo. Os outros jogos da pasta continuam com o emulador de sempre.
- **Prints:** os detalhes mostram as capturas do jogo e Y › Prints abre a galeria em tela cheia (anterior/próximo com o controle). O Orbita junta os prints do menu dentro do jogo, da Steam (F12), do RetroArch, mGBA, melonDS, DuckStation, PCSX2, Snes9x, Mesen e MAME, e da Xbox Game Bar. Dá para adicionar outra pasta e usar um print como fundo do jogo.

## Coleções

Abra **Menu › Coleções** (ou o filtro, ou o menu do jogo no botão Y › Coleções…) para juntar jogos do seu jeito:

- **Manual**: você escolhe os jogos, pela lista com busca ou pelo menu de cada jogo.
- **Automática**: se monta sozinha por regras: lojas e sistemas, nome ou gênero, já jogado ou nunca jogado, instalado, favorito, tempo jogado mínimo e máximo, jogado nos últimos dias, sem jogar há um tempo, adicionado recentemente, ano de lançamento e nota mínima. Há modelos prontos: Nunca jogados, Instalados e nunca jogados, Jogados no último mês, Esquecidos, Mais de 20 horas, Bem avaliados e Retrô.

Cada coleção tem a própria ordem e pode virar **aba na tela inicial** (troca com LB/RB e pode ser a aba inicial). Sem aba, ela aparece no filtro da biblioteca.

## Backup de saves

Quando você fecha um jogo de emulador ou recomp, o Orbita guarda uma cópia dos saves e save states em `Orbita Data\backups-de-saves` (um .zip por backup, só quando algo mudou, com os 10 mais recentes por jogo). Ele já sabe onde ficam os saves do RetroArch, DuckStation, PCSX2, RPCS3, shadPS4, PPSSPP, Vita3K, Dolphin, Cemu, Ryujinx, Eden/Citron/Sudachi, Azahar/Citra, melonDS, mGBA, Snes9x, Mesen, Project64, simple64, Flycast, Xenia e MAME, inclusive nas versões portáteis.

No menu do jogo (Y › **Saves e backups**) dá para ver onde ficam os saves, fazer um backup na hora, restaurar um backup antigo (os saves de agora são guardados antes, então dá para desfazer) e escolher a pasta de saves de qualquer outro jogo, até de PC. Em **Configurações › Saves** você escolhe quantos backups guardar, o tamanho máximo e a pasta (uma pasta no OneDrive, Google Drive ou Dropbox leva os backups para a nuvem).

## Filtros por sistema

Os jogos de emulador ficam separados por sistema (SNES, PS2, GameCube…) no filtro, na barra lateral do Spotlight e nas fileiras do tema Prateleiras, em vez de aparecerem todos juntos como "Emulador".

## Atualizações

O Orbita procura versões novas nas Releases deste repositório ao abrir e a cada 6 horas. Quando encontra, mostra as novidades e pergunta se você quer atualizar (dá para escolher **Atualizar agora**, **Depois** ou **Pular esta versão**). O arquivo é conferido pelo SHA-256 publicado pelo GitHub antes de instalar; o Orbita fecha por alguns segundos e abre de novo já atualizado. Seus dados não são tocados. Em **Configurações › Geral › Atualizações** dá para trocar para "Atualizar sozinho" ou "Nunca procurar". A atualização automática só funciona quando o Orbita está numa pasta com permissão de gravação (o mesmo requisito do modo portátil).

## Traduções

O código é escrito em português e os outros idiomas são dicionários português → idioma em `src/renderer/locales/`. Para traduzir para um idioma novo ou corrigir uma tradução, veja `tools/i18n/README.md`. O comando `npm run i18n` lista os textos novos que ainda não têm tradução.

## Identidade visual

O logo, os ícones e as cores ficam em `assets/brand/` (gerados por `tools/make_brand.py`). Paleta: espaço `#0B0D1A`, violeta `#8B5CF6`, rosa `#EC4899`, ciano `#22D3EE`. Fontes: Poppins (títulos) e Inter (interface), ambas SIL OFL e incluídas em `src/renderer/fonts`.

## Licença

Código sob licença MIT (veja `LICENSE`). Componentes de terceiros em `THIRD_PARTY_NOTICES.md`. Orbita não é afiliado à Valve, Epic, Rockstar, Microsoft ou qualquer loja integrada; os nomes pertencem aos seus donos.
