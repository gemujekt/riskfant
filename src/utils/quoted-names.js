/** Names of assessments inside a sentence, quoted as the language writes them: „A“, „B“. */
export function quotedNames(names, lang) {
  const [open, close] = lang === 'en' ? ['“', '”'] : ['„', '“'];
  return names.map((name) => `${open}${name}${close}`).join(', ');
}
