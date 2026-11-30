// Idiomas do Orbita. O texto do código é o português; os outros idiomas são dicionários
// português → idioma (src/renderer/locales/<idioma>.js), aplicados quando a tela é montada.
// Frases com valores usam modelos: "Fechando {0}…" → "Closing {0}…".

export const LANGUAGES = [
  { id: 'pt-BR', label: 'Português (Brasil)' },
  { id: 'en', label: 'English' }
];

let lang = 'pt-BR';
let dict = null;
let pats = [];
/** Textos em português que apareceram sem tradução (para conferir as telas). */
export const misses = new Set();
const PT_HINT = /[ãçéêóúíáõâ]|\b(de|do|da|dos|das|para|com|não|jogo|jogos|você|seu|sua|uma?|os|as|no|na|em|ao|pelo|pela)\b/i;

export function getLang() { return lang; }
/** Locale para datas e números (Intl). */
export function locale() { return lang === 'en' ? 'en-US' : 'pt-BR'; }

/** Escolhe o idioma: "auto" usa o do Windows (português se for pt-*, senão inglês). */
export function resolveLang(setting, systemLocale) {
  if (setting && setting !== 'auto') return LANGUAGES.some((l) => l.id === setting) ? setting : 'pt-BR';
  return /^pt/i.test(systemLocale || '') ? 'pt-BR' : 'en';
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** {0} = qualquer texto · {#0} = só número (evita traduzir pedaços de nomes de jogos). */
function compile(list) {
  return (list || []).map(([pt, out]) => {
    const re = new RegExp('^' + esc(pt).replace(/\\\{(#?)(\d+)\\\}/g, (_m, num) => (num ? '([\\d.,]+)' : '([\\s\\S]+?)')) + '$');
    return { re, out: out.replace(/\{#(\d+)\}/g, '{$1}'), fixed: pt.replace(/\{#?\d+\}/g, '').length };
  });
}

export async function setLanguage(id) {
  lang = id === 'en' ? 'en' : 'pt-BR';
  document.documentElement.lang = lang;
  if (lang === 'pt-BR') { dict = null; pats = []; return; }
  const m = await import(`../locales/${lang}.js`);
  dict = m.strings || {};
  pats = compile(m.patterns);
}

/** Traduz um texto (devolve igual se for português, vazio ou sem tradução). */
export function tr(s) {
  if (!dict || typeof s !== 'string') return s;
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const core = m[2];
  if (!core || !/[A-Za-zÀ-ú]/.test(core)) return s;
  let out = dict[core];
  // Em textos longos, só valem modelos que são quase todo texto fixo (nunca descrições de jogos)
  if (out === undefined) {
    for (const p of pats) {
      if (core.length > 180 && p.fixed < core.length * 0.6) continue;
      const r = core.match(p.re);
      if (r) { out = p.out.replace(/\{(\d+)\}/g, (_x, i) => tr(r[Number(i) + 1])); break; }
    }
  }
  if (out === undefined) {
    if (PT_HINT.test(core)) misses.add(core);
    return s;
  }
  return m[1] + out + m[3];
}
