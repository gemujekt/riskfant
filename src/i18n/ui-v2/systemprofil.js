/**
 * @file i18n/ui-v2/systemprofil.js
 * DE/EN texts of the new interface, area "system profile" (guided system profile in Systeminfo and the
 * threat selection by system profile in the threat list, src/ui-v2/views/systeminfo.js and
 * src/ui-v2/modules/risiko/). Merged into UI_V2_MESSAGES by src/i18n/ui-v2.js; parity and placeholders
 * are checked by scripts/verify-i18n-completeness.mjs. The questions, options, hints and level names
 * come from the systemProfile.* keys of de.js/en.js; this file holds only what the new interface words
 * differently (no step numbers of the classic interface, module names as on the website).
 * Keys: v2.sp.<topic>.<name>.
 */
export default {
  de: {
    'v2.sp.pageIntro':
      'Gemeinsame Grundlage aller Module. Name, Verantwortung, Systemtyp, Nutzergruppe und Bereitstellungsphase erscheinen in den Berichten. Das Systemprofil bestimmt, welche Bedrohungen der KI-Risiko-Check empfiehlt.',
    'v2.sp.intro':
      'Fünf kurze Fragen zu Ihrem System. Die Antworten bestimmen, welche Bedrohungen empfohlen sind. Ausgeblendet wird dabei nichts: Alle Bedrohungen bleiben in der Bewertung, in den Zählungen und in den Exporten.',
    'v2.sp.search': 'Systemprofil: {option}',
    'v2.sp.questionOf': 'Frage {n} von {total}',
    'v2.sp.multi': 'Mehrfachauswahl möglich.',
    'v2.sp.impliedBy': 'Mitberücksichtigt durch eine gewählte Architektur',
    'v2.sp.optionInfo': 'Erläuterung zu {option}',
    'v2.sp.editAria': '{question} bearbeiten',
    'v2.sp.roleFromKivo': 'Im EU-KI-VO-Check angegeben: {role}.',
    'v2.sp.hint.roleFromKivo': 'Im EU-KI-VO-Check ist als Rolle {role} angegeben.',
    'v2.sp.hint.roleMismatch':
      'Im EU-KI-VO-Check ist als Rolle {role} angegeben, im Systemprofil nicht.',
    'v2.sp.hint.purposeWithoutAnswer':
      'Im EU-KI-VO-Check fehlt eine passende Antwort zu „{purpose}“. {legal}',
    'v2.sp.hint.toClassification': 'Zur Einstufung',
    'v2.sp.noProfile':
      'Noch keine Auswahl. Ohne Systemprofil zeigt die Bedrohungsliste alle {total} Bedrohungen ohne Empfehlung.',
    'v2.sp.effectNote':
      'Alle {total} Bedrohungen bleiben in der Bewertung. Die Empfehlung setzt nur Schwerpunkte.',
    'v2.sp.level.notRelevant': 'Laut Profil nicht relevant',
    'v2.sp.level.none': 'Ohne Empfehlung',
    'v2.sp.higherSeverity': 'Höhere Schwere möglich',
    'v2.sp.derived.title': 'Systemtyp, Nutzergruppe und Bereitstellungsphase',
    'v2.sp.derived.intro':
      'Diese Angaben ergeben sich aus dem Systemprofil. So erscheinen sie in Berichten und Exporten.',
    'v2.sp.derived.missingType': 'Frage zur Architektur beantworten',
    'v2.sp.derived.missingUsers': 'Frage zu Nutzenden beantworten',
    'v2.sp.derived.missingPhase': 'Frage zur Bereitstellungsphase beantworten',
    'v2.sp.history.set':
      'Systemprofil festgelegt: {profile}. Empfohlen {recommended}, optional {optional}, laut Profil nicht relevant {notRelevant}.',
    'v2.sp.history.reset': 'Systemprofil zurückgesetzt.',
    'v2.sp.toast.reset':
      'Systemprofil zurückgesetzt. Die Bedrohungsliste zeigt alle Bedrohungen ohne Empfehlung.',
    'v2.sp.decision.recommended': 'Empfohlen für Ihr Systemprofil, wegen {reasons}.',
    'v2.sp.decision.recommendedPlain': 'Empfohlen für Ihr Systemprofil wegen dieser Antworten:',
    'v2.sp.decision.why': 'Ausschlaggebende Antworten',
    'v2.sp.decision.optional':
      'Optional prüfen: möglich, aber für die gewählte Architektur nicht typisch.',
    'v2.sp.decision.optionalNoArch':
      'Optional prüfen: Ohne Angabe zur Architektur ist keine genauere Empfehlung möglich.',
    'v2.sp.decision.notRelevant':
      'Für die gewählte Architektur in der Regel nicht relevant. Die Bedrohung bleibt in der Liste und lässt sich wie jede andere bewerten.',
    'v2.sp.decision.higherSeverity':
      'Ihre Nutzergruppen erhöhen die mögliche Schwere. Wählen Sie den Schutzbedarf entsprechend.',
    'v2.sp.detail.label': 'Empfehlung nach Systemprofil',
    'v2.sp.wb.noProfile':
      'Kein Systemprofil festgelegt. Die Liste zeigt alle {total} Bedrohungen ohne Empfehlung.',
    'v2.sp.wb.filterNote': 'Die Auswahl ändert nur die Ansicht.',
    'v2.sp.wb.noneTitle':
      'Eigene Bedrohungen und Bedrohungen, die das Systemprofil nicht einordnet, haben keine Empfehlung und bleiben immer sichtbar.',
    'v2.sp.catalog.info':
      'Standardmäßig gilt der Katalog mit {n} KI-Bedrohungen. Einen eigenen Katalog können Sie hier importieren.',
  },
  en: {
    'v2.sp.pageIntro':
      'Shared basis of all modules. Name, owner, system type, user group and deployment phase appear in the reports. The system profile determines which threats the AI Risk Check recommends.',
    'v2.sp.intro':
      'Five short questions about your system. The answers determine which threats are recommended. Nothing is hidden: all threats stay in the assessment, in the counts and in the exports.',
    'v2.sp.search': 'System profile: {option}',
    'v2.sp.questionOf': 'Question {n} of {total}',
    'v2.sp.multi': 'Multiple choice possible.',
    'v2.sp.impliedBy': 'Included through a selected architecture',
    'v2.sp.optionInfo': 'Explanation of {option}',
    'v2.sp.editAria': 'Edit {question}',
    'v2.sp.roleFromKivo': 'Stated in the EU AI Act Check: {role}.',
    'v2.sp.hint.roleFromKivo': 'The EU AI Act Check states the role {role}.',
    'v2.sp.hint.roleMismatch':
      'The EU AI Act Check states the role {role}, the system profile does not.',
    'v2.sp.hint.purposeWithoutAnswer':
      'The EU AI Act Check has no matching answer to “{purpose}”. {legal}',
    'v2.sp.hint.toClassification': 'Go to the classification',
    'v2.sp.noProfile':
      'Nothing selected yet. Without a system profile, the threat list shows all {total} threats without a recommendation.',
    'v2.sp.effectNote':
      'All {total} threats stay in the assessment. The recommendation only sets priorities.',
    'v2.sp.level.notRelevant': 'Not relevant by the profile',
    'v2.sp.level.none': 'Without recommendation',
    'v2.sp.higherSeverity': 'Higher severity possible',
    'v2.sp.derived.title': 'System type, user group and deployment phase',
    'v2.sp.derived.intro':
      'These details follow from the system profile. This is how they appear in reports and exports.',
    'v2.sp.derived.missingType': 'Answer the architecture question',
    'v2.sp.derived.missingUsers': 'Answer the question about users',
    'v2.sp.derived.missingPhase': 'Answer the deployment phase question',
    'v2.sp.history.set':
      'System profile set: {profile}. Recommended {recommended}, optional {optional}, not relevant by the profile {notRelevant}.',
    'v2.sp.history.reset': 'System profile reset.',
    'v2.sp.toast.reset':
      'System profile reset. The threat list shows all threats without a recommendation.',
    'v2.sp.decision.recommended': 'Recommended for your system profile because of {reasons}.',
    'v2.sp.decision.recommendedPlain':
      'Recommended for your system profile because of these answers:',
    'v2.sp.decision.why': 'Answers behind it',
    'v2.sp.decision.optional':
      'Optional to review: possible, but not typical for the selected architecture.',
    'v2.sp.decision.optionalNoArch':
      'Optional to review: without an architecture no more precise recommendation is possible.',
    'v2.sp.decision.notRelevant':
      'Usually not relevant for the selected architecture. The threat stays in the list and can be assessed like any other.',
    'v2.sp.decision.higherSeverity':
      'Your user groups increase the possible severity. Choose the protection need accordingly.',
    'v2.sp.detail.label': 'Recommendation by system profile',
    'v2.sp.wb.noProfile':
      'No system profile set. The list shows all {total} threats without a recommendation.',
    'v2.sp.wb.filterNote': 'This only changes the view.',
    'v2.sp.wb.noneTitle':
      'Custom threats and threats the system profile does not classify have no recommendation and always stay visible.',
    'v2.sp.catalog.info':
      'By default, the catalog with {n} AI threats applies. You can import your own catalog here.',
  },
};
