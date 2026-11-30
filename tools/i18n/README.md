# Tradução do Orbita

O código do Orbita é escrito em português. As outras línguas são dicionários português → idioma em `src/renderer/locales/<idioma>.js`, aplicados quando a tela é montada (`src/renderer/js/i18n.js`).

- `en_part*.txt`: textos fixos, um por linha: `texto em português ⟶ tradução`
- `en_patterns.txt`: frases com valores. `{0}` vale qualquer texto; `{#0}` só números (use para "{#0} jogos", para não traduzir pedaços de nomes de jogos)
- `npm run i18n`: procura textos novos no código, gera `locales/en.js` e lista o que ainda falta traduzir

Para um idioma novo, copie os arquivos `en_*` para o código do idioma, traduza e adicione o idioma em `LANGUAGES` no `i18n.js`.
