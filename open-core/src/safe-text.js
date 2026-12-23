/**
 * Values of a system description or a catalogue inside human-readable output. Both files may come
 * from someone else, for example from a pull request, so a value must not leave its place: no line
 * of its own, no control sequence of the terminal, no command of a CI log, no markup in a report.
 */

// Control and format characters (Cc, Cf), line and paragraph separators, lone surrogates.
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]+/gu;
// CI runners read "##[command]" and "##vso[command]" anywhere in a line of the log.
const LOG_COMMAND = /##(\w*)\[/g;

/** One line of plain text. */
export function plain(value) {
  return String(value ?? '')
    .replace(INVISIBLE, ' ')
    .replace(LOG_COMMAND, '## $1[');
}

/** Last step before text reaches a log: no line starts with the "::" of a workflow command. */
export function forLog(text) {
  return text.replace(/^([^\S\n]*):(?=:)/gm, '$1: ').replace(LOG_COMMAND, '## $1[');
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

/** One line of Markdown that renders as the text itself: no markup, HTML, link, image or mention. */
export function markdown(value) {
  return (
    plain(value)
      .replace(/[&<>]/g, (c) => ENTITIES[c])
      .replace(/[\\`*_[\]|#~$!]/g, '\\$&')
      // Addresses become links on their own, "@name" notifies a person.
      .replace(/:(?=\/\/)/g, '&#58;')
      .replace(/\b(www)\./gi, '$1&#46;')
      .replace(/@(?=\w)/g, '@<!-- -->')
  );
}

/** Inline code; the value cannot end the code span. */
export function markdownCode(value) {
  return `\`${plain(value).replace(/[`|]/g, "'")}\``;
}

/** Message text of SARIF, where "[text](target)" is a link. */
export function sarifText(value) {
  return plain(value).replace(/\](?=\()/g, '] ');
}
