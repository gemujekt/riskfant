/** Bilingual messages of the assessment. Placeholders: {name}. */
const M = {
  'threshold-exceeded': {
    de: 'Restrisiko {band} (Wert {score}) erreicht die Schwelle „{failOn}“: {threat}',
    en: 'Residual risk {band} (score {score}) reaches the threshold "{failOn}": {threat}',
  },
  'score-exceeded': {
    de: 'Restrisikowert {score} liegt über dem Höchstwert {maxScore}: {threat}',
    en: 'Residual score {score} exceeds the maximum {maxScore}: {threat}',
  },
  unassessed: {
    de: 'Empfohlene Bedrohung ist nicht bewertet: {threat}',
    en: 'Recommended threat is not assessed: {threat}',
  },
  'missing-justification': {
    de: 'Als nicht relevant markiert, aber ohne Begründung: {threat}',
    en: 'Marked as not relevant but without justification: {threat}',
  },
  'risk-accepted': {
    de: 'Risiko {band} (Wert {score}) ist bis {until} akzeptiert: {threat}',
    en: 'Risk {band} (score {score}) is accepted until {until}: {threat}',
  },
  'acceptance-expired': {
    de: 'Risikoakzeptanz ist am {until} abgelaufen: {threat}',
    en: 'Risk acceptance expired on {until}: {threat}',
  },
  'residual-missing': {
    de: 'Kein Restrisiko angegeben, das inhärente Risiko gilt als Restrisiko: {threat}',
    en: 'No residual risk given, the inherent risk counts as residual risk: {threat}',
  },
  'placeholder-values': {
    de: 'Alle Werte sind 0 und es fehlt eine Begründung; bitte prüfen, ob die Bedrohung bewertet wurde: {threat}',
    en: 'All values are 0 and there is no justification; check whether the threat was assessed: {threat}',
  },
  'residual-above-inherent': {
    de: 'Restrisiko (Wert {residual}) liegt über dem inhärenten Risiko (Wert {inherent}): {threat}',
    en: 'Residual risk (score {residual}) is above the inherent risk (score {inherent}): {threat}',
  },
  'residual-reduced-only-planned': {
    de: 'Restrisiko (Wert {residual}) liegt unter dem inhärenten Risiko (Wert {inherent}), die genannten Maßnahmen sind aber noch nicht umgesetzt; geplante Maßnahmen zählen erst nach ihrer Umsetzung: {threat}',
    en: 'Residual risk (score {residual}) is below the inherent risk (score {inherent}), but the mitigations named are not implemented yet; planned mitigations count only once they are implemented: {threat}',
  },
  'residual-reduced-without-mitigation': {
    de: 'Restrisiko (Wert {residual}) liegt unter dem inhärenten Risiko (Wert {inherent}), es ist aber keine umgesetzte Maßnahme und keine Begründung angegeben: {threat}',
    en: 'Residual risk (score {residual}) is below the inherent risk (score {inherent}), but no implemented mitigation and no justification is given: {threat}',
  },
  'not-relevant-with-values': {
    de: 'Als nicht relevant markiert, die angegebenen Risikowerte werden nicht ausgewertet: {threat}',
    en: 'Marked as not relevant, the risk values given are not evaluated: {threat}',
  },
  'acceptance-over-a-year': {
    de: 'Risikoakzeptanz gilt länger als ein Jahr, bis {until}: {threat}',
    en: 'Risk acceptance runs for more than a year, until {until}: {threat}',
  },
  'more-errors': { de: '{n} weitere Fehler', en: '{n} more errors' },
  'retired-threat': {
    de: 'Bedrohung {id} ist im Katalog abgelöst, Nachfolger: {successors}',
    en: 'Threat {id} is retired in the catalogue, successors: {successors}',
  },
  'retired-mitigation': {
    de: 'Maßnahme {id} ist im Katalog abgelöst, Nachfolger: {successors}',
    en: 'Mitigation {id} is retired in the catalogue, successors: {successors}',
  },
  // Validation (input errors)
  'unknown-profile-option': {
    de: 'Unbekannte Profiloption {option}',
    en: 'Unknown profile option {option}',
  },
  'unknown-threat': { de: 'Unbekannte Bedrohung {id}', en: 'Unknown threat {id}' },
  'unknown-mitigation': {
    de: 'Unbekannte Maßnahme {id} bei {threat}',
    en: 'Unknown mitigation {id} for {threat}',
  },
  'foreign-mitigation': {
    de: 'Maßnahme {id} gehört nicht zu {threat}',
    en: 'Mitigation {id} does not belong to {threat}',
  },
  'missing-inherent': {
    de: 'Restrisiko ohne inhärentes Risiko bei {threat}',
    en: 'Residual risk without inherent risk for {threat}',
  },
  'missing-protection-need': {
    de: 'Schutzbedarf fehlt bei {threat} (je Bedrohung oder systemweit angeben)',
    en: 'Protection need missing for {threat} (state per threat or for the system)',
  },
  'catalog-too-old': {
    de: 'Katalog {version} ist älter als die geforderte Mindestfassung {min}',
    en: 'Catalogue {version} is older than the required minimum {min}',
  },
  'no-profile': {
    de: 'Das Profil beantwortet keine der Fragen arch, purpose, users, roles; ohne Profil gibt es keine Empfehlung',
    en: 'The profile answers none of arch, purpose, users, roles; without a profile there is no recommendation',
  },
  'schema-violation': { de: '{path}: {message}', en: '{path}: {message}' },

  // Reading the system description (input errors before the assessment)
  'file-unreadable': {
    de: '{path} kann nicht gelesen werden: {reason}',
    en: 'cannot read {path}: {reason}',
  },
  'file-too-large': {
    de: 'Datei ist größer als {max} Bytes',
    en: 'file larger than {max} bytes',
  },
  'file-empty': {
    de: 'Die Systembeschreibung ist leer; sie braucht mindestens die Felder riskfant, system und profile',
    en: 'the system description is empty; it needs at least the fields riskfant, system and profile',
  },
  'yaml-alias': {
    de: 'YAML-Anker und -Aliase sind in einer Systembeschreibung nicht erlaubt; bitte die Werte ausschreiben',
    en: 'YAML anchors and aliases are not allowed in a system description; write the values out',
  },
  'yaml-tag': {
    de: 'YAML-Tags (!name) sind in einer Systembeschreibung nicht erlaubt; bitte den Wert ohne Tag schreiben',
    en: 'YAML tags (!name) are not allowed in a system description; write the value without the tag',
  },
  'yaml-version': {
    de: 'YAML {version} wird nicht unterstützt, nur YAML 1.2; bitte die Zeile %YAML entfernen',
    en: 'YAML {version} is not supported, only YAML 1.2; remove the line %YAML',
  },
  // English keeps the parser text ({detail}); German uses the text of the parser error code.
  'yaml-syntax': { de: 'YAML-Syntaxfehler: {text}', en: '{detail}' },
  line: { de: '{text} (Zeile {line})', en: '{text} (line {line})' },

  // Command line
  'cli.profile-format': {
    de: '--profile erwartet achse=a,b;achse=c, erhalten: „{part}“',
    en: '--profile expects axis=a,b;axis=c, got "{part}"',
  },
  'cli.profile-required': {
    de: 'recommend braucht --profile achse=a,b;achse=c (Fragen und Optionen: riskfant profile)',
    en: 'recommend needs --profile axis=a,b;axis=c (questions and options: riskfant profile)',
  },
  'cli.fail-on': {
    de: '--fail-on muss low, medium, high, critical oder none sein',
    en: '--fail-on must be low, medium, high, critical or none',
  },
  'cli.max-score': {
    de: '--max-score muss eine ganze Zahl ab 0 sein',
    en: '--max-score must be a non-negative integer',
  },
  'cli.unassessed': {
    de: '--unassessed muss fail, warn oder ignore sein',
    en: '--unassessed must be fail, warn or ignore',
  },
  'cli.date': {
    de: '--date muss ein Datum im Format JJJJ-MM-TT sein, das es gibt',
    en: '--date must be a date that exists, YYYY-MM-DD',
  },
  'cli.format': {
    de: '--format muss einer der Werte {formats} sein',
    en: '--format must be one of {formats}',
  },
  'cli.output-spec': {
    de: '--output erwartet <format>=<pfad> mit format {formats}',
    en: '--output expects <format>=<path> with format {formats}',
  },
  'cli.write-failed': {
    de: '{path} kann nicht geschrieben werden: {reason}',
    en: 'cannot write {path}: {reason}',
  },
  'cli.catalog-unreadable': {
    de: 'Katalog {path} kann nicht gelesen werden: {reason}',
    en: 'cannot read catalogue {path}: {reason}',
  },
  'cli.catalog-valid': {
    de: 'gültig: {id} {version} ({n} Einträge)',
    en: 'valid: {id} {version} ({n} entries)',
  },
  'cli.file-valid': { de: 'gültig: {file}', en: 'valid: {file}' },
  'cli.file-exists': {
    de: '{path} existiert bereits; --force überschreibt die Datei',
    en: '{path} exists; use --force to overwrite',
  },
  'cli.unknown-options': {
    de: 'unbekannte Profiloption(en): {options}',
    en: 'unknown profile option(s): {options}',
  },
  'cli.init-written': {
    de: '{file} geschrieben ({n} empfohlene Bedrohungen)',
    en: 'wrote {file} ({n} recommended threats)',
  },
  'cli.written': { de: '{file} geschrieben', en: 'wrote {file}' },
  'cli.level.recommended': { de: 'Empfohlen', en: 'recommended' },
  'cli.level.optional': { de: 'Optional', en: 'optional' },
  'cli.level.notRelevant': { de: 'Nicht relevant', en: 'notRelevant' },
  'cli.show-id-required': {
    de: 'catalog show braucht eine Bedrohungskennung (T-NNN)',
    en: 'catalog show expects a threat id (T-NNN)',
  },
  'cli.unknown-threat': { de: 'unbekannte Bedrohung {id}', en: 'unknown threat {id}' },
  'cli.retired': { de: 'abgelöst', en: 'retired' },
  'cli.successors': { de: 'Nachfolger: {ids}', en: 'successors: {ids}' },
  'cli.too-many-arguments': {
    de: 'zu viele Angaben für „{command}“: {extra}',
    en: 'too many arguments for "{command}": {extra}',
  },
  'cli.option-not-for-command': {
    de: '{option} gilt nicht für „{command}“',
    en: '{option} does not apply to "{command}"',
  },
  'cli.target-is-link': {
    de: '{path} führt über einen symbolischen Link; dorthin wird nicht geschrieben',
    en: '{path} leads through a symbolic link; nothing is written there',
  },
  'cli.sarif-runs': {
    de: 'der SARIF-Bericht enthält {n} Läufe, einen je Datei; GitHub nimmt höchstens {max} je Bericht an, bitte die Dateien in mehreren Aufrufen prüfen',
    en: 'the SARIF report has {n} runs, one per file; GitHub accepts at most {max} per report, check the files in several calls',
  },
  'cli.unknown-command': { de: 'unbekannter Befehl: {command}', en: 'unknown command: {command}' },
};

/** German texts of the YAML parser error codes (the parser itself reports English only). */
const YAML_CODES_DE = {
  ALIAS_PROPS: 'Ein Alias darf keinen Anker und kein Tag tragen',
  BAD_ALIAS: 'Ungültiger Alias',
  BAD_DIRECTIVE: 'Ungültige YAML-Direktive',
  BAD_DQ_ESCAPE: 'Ungültige Escape-Sequenz in doppelten Anführungszeichen',
  BAD_INDENT: 'Einrückung stimmt nicht oder eine Klammer ist nicht geschlossen',
  BAD_PROP_ORDER: 'Anker und Tag stehen in falscher Reihenfolge',
  BAD_SCALAR_START: 'Ein Wert beginnt mit einem Zeichen, das dort nicht stehen darf',
  BLOCK_AS_IMPLICIT_KEY: 'Verschachtelte Zuordnung an dieser Stelle nicht möglich; Einrückung prüfen',
  BLOCK_IN_FLOW: 'Eingerückte Blöcke innerhalb von Klammern sind nicht möglich',
  DUPLICATE_KEY: 'Ein Schlüssel kommt doppelt vor',
  IMPOSSIBLE: 'Die Datei kann nicht als YAML gelesen werden',
  KEY_OVER_1024_CHARS: 'Ein Schlüssel ist länger als 1024 Zeichen',
  MISSING_CHAR: 'Ein Zeichen fehlt, zum Beispiel Doppelpunkt, Klammer oder Anführungszeichen',
  MULTILINE_IMPLICIT_KEY: 'Ein Schlüssel muss in einer Zeile stehen',
  MULTIPLE_ANCHORS: 'Mehrere Anker an einem Wert',
  MULTIPLE_DOCS: 'Die Datei enthält mehrere YAML-Dokumente; erwartet wird eines',
  MULTIPLE_TAGS: 'Mehrere Tags an einem Wert',
  NON_STRING_KEY: 'Ein Schlüssel muss ein Text sein',
  RESOURCE_EXHAUSTION: 'Die Datei ist zu tief verschachtelt oder zu umfangreich',
  TAB_AS_INDENT: 'Tabulatoren sind als Einrückung nicht möglich; Leerzeichen verwenden',
  TAG_RESOLVE_FAILED: 'Ein Tag kann nicht aufgelöst werden',
  UNEXPECTED_TOKEN: 'Unerwartetes Zeichen',
  BAD_COLLECTION_TYPE: 'Falsche Art von Liste oder Zuordnung',
};

/** Short texts of common file system error codes; the code itself follows in parentheses. */
const FS_CODES = {
  ENOENT: { de: 'nicht vorhanden', en: 'not found' },
  EISDIR: { de: 'ist ein Ordner', en: 'is a directory' },
  ENOTDIR: { de: 'ein Teil des Pfades ist kein Ordner', en: 'a part of the path is not a directory' },
  // mkdir with recursive: a part of the path exists as a file.
  EEXIST: { de: 'ein Teil des Pfades ist kein Ordner', en: 'a part of the path is not a directory' },
  EACCES: { de: 'keine Berechtigung', en: 'permission denied' },
  EPERM: { de: 'keine Berechtigung', en: 'permission denied' },
  EROFS: { de: 'Dateisystem ist schreibgeschützt', en: 'read-only file system' },
  ENOSPC: { de: 'kein Speicherplatz frei', en: 'no space left' },
};

/** German names of the JSON Schema types used in the messages below. */
const TYPES_DE = {
  object: 'ein Objekt',
  array: 'eine Liste',
  string: 'ein Text',
  integer: 'eine ganze Zahl',
  number: 'eine Zahl',
  boolean: 'true oder false',
  null: 'leer (null)',
};

const SCHEMA_DE = {
  false: () => 'ist hier nicht erlaubt',
  type: (p) => `muss ${p.types.map((t) => TYPES_DE[t] || t).join(' oder ')} sein`,
  const: (p) => `muss ${p.value} sein`,
  enum: (p) => `muss einer der Werte ${p.values} sein`,
  minLength: (p) => `braucht mindestens ${p.limit} Zeichen`,
  maxLength: (p) => `darf höchstens ${p.limit} Zeichen haben`,
  pattern: (p) => `muss dem Muster ${p.pattern} entsprechen`,
  format: () => 'muss ein Datum sein, das es gibt (JJJJ-MM-TT)',
  minimum: (p) => `muss mindestens ${p.limit} sein`,
  maximum: (p) => `darf höchstens ${p.limit} sein`,
  minItems: (p) => `braucht mindestens ${p.limit} Einträge`,
  maxItems: (p) => `darf höchstens ${p.limit} Einträge haben`,
  required: (p) => `Pflichtfeld „${p.key}“ fehlt`,
  additionalProperties: () => 'unbekanntes Feld',
  oneOf: () => 'muss genau einer der erlaubten Formen entsprechen',
  anyOf: () => 'muss mindestens einer der erlaubten Formen entsprechen',
};

export function message(id, lang, params = {}) {
  const tpl = M[id]?.[lang === 'en' ? 'en' : 'de'] ?? id;
  return tpl.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

export const MESSAGE_IDS = Object.freeze(Object.keys(M));

/**
 * Message of a schema validation error (schema.js) in the given language. English returns the
 * validator's own message unchanged.
 */
export function schemaErrorMessage(error, lang) {
  if (lang === 'en' || !SCHEMA_DE[error.keyword]) return error.message;
  return SCHEMA_DE[error.keyword](error.params || {});
}

/** Reason of a failed file operation: a short text with the error code, else the error text. */
export function fsReason(error, lang) {
  const code = error?.code || error?.message || String(error);
  const text = FS_CODES[code]?.[lang === 'en' ? 'en' : 'de'];
  return text ? `${text} (${code})` : code;
}

/**
 * Text of an InputError (system-file.js) in the given language, with its line when known.
 * Errors without a message id keep their message.
 */
export function inputErrorMessage(error, lang) {
  const l = lang === 'en' ? 'en' : 'de';
  let text = error.message;
  if (error.id === 'yaml-syntax') {
    const code = error.params?.code;
    text =
      l === 'en'
        ? error.params?.detail
        : message('yaml-syntax', l, {
            text: YAML_CODES_DE[code] || `Die Datei ist kein gültiges YAML (${code})`,
          });
  } else if (error.id === 'file-unreadable') {
    text = message(error.id, l, {
      ...error.params,
      reason: fsReason({ code: error.params?.reason }, l),
    });
  } else if (error.id) {
    text = message(error.id, l, error.params);
  }
  return error.line ? message('line', l, { text, line: error.line }) : text;
}
