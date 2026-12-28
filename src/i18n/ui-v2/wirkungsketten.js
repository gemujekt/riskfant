// Threat chains (keys v2.wirkungsketten.*). German and English side by side, same keys in both.
export default {
  de: {
    'v2.wirkungsketten.title': 'Wirkungsketten',
    'v2.wirkungsketten.nav': 'Zusammenhänge der Bedrohungen',
    'v2.wirkungsketten.intro':
      'Manche Bedrohungen begünstigen andere. Die Ansicht zeigt die Zusammenhänge, die der Bedrohungskatalog zwischen den relevanten Bedrohungen dieses Assessments nennt, die stärksten zuerst. Die Auswahl einer Karte stellt ihre Bedrohung in die Mitte.',
    'v2.wirkungsketten.open': 'Wirkungskette öffnen',
    // Empty states
    'v2.wirkungsketten.empty': 'Noch keine relevante Bedrohung',
    'v2.wirkungsketten.emptyText':
      'Wirkungsketten entstehen aus den Bedrohungen, die Sie als relevant entscheiden.',
    'v2.wirkungsketten.emptyAction': 'Bedrohungen bewerten',
    'v2.wirkungsketten.noRelations': 'Dieser Katalog enthält keine Wirkungsketten',
    'v2.wirkungsketten.noRelationsText':
      'Der Bedrohungskatalog dieses Assessments nennt keine Zusammenhänge, bei denen eine Bedrohung eine andere begünstigt. Die Bewertung ist davon nicht betroffen.',
    'v2.wirkungsketten.unknown':
      'Die Adresse nennt eine Bedrohung, die es in diesem Assessment nicht gibt. In der Mitte steht deshalb eine andere.',
    // Chain
    'v2.wirkungsketten.select': 'Bedrohung auswählen',
    'v2.wirkungsketten.select.linked': 'Mit Zusammenhang',
    'v2.wirkungsketten.select.single': 'Ohne Zusammenhang mit einer anderen relevanten Bedrohung',
    'v2.wirkungsketten.select.other': 'Nicht relevant oder noch nicht entschieden',
    'v2.wirkungsketten.all':
      'Auch nicht relevante und noch nicht entschiedene Bedrohungen zeigen',
    'v2.wirkungsketten.allHidden':
      'Auch nicht relevante und noch nicht entschiedene Bedrohungen zeigen ({n})',
    'v2.wirkungsketten.before': 'Wird begünstigt durch',
    'v2.wirkungsketten.selected': 'Ausgewählte Bedrohung',
    'v2.wirkungsketten.after': 'Begünstigt',
    'v2.wirkungsketten.noneBefore':
      'Diese Bedrohung wird durch keine andere relevante Bedrohung begünstigt.',
    'v2.wirkungsketten.noneAfter': 'Diese Bedrohung begünstigt keine andere relevante Bedrohung.',
    'v2.wirkungsketten.noneBeforeAll':
      'Nach dem Katalog wird diese Bedrohung durch keine andere begünstigt.',
    'v2.wirkungsketten.noneAfterAll': 'Nach dem Katalog begünstigt diese Bedrohung keine andere.',
    'v2.wirkungsketten.showHidden': '{n} ausgeblendete Bedrohungen zeigen',
    'v2.wirkungsketten.showHiddenOne': 'Eine ausgeblendete Bedrohung zeigen',
    'v2.wirkungsketten.custom': 'Zu eigenen Bedrohungen nennt der Katalog keine Zusammenhänge.',
    'v2.wirkungsketten.residual': 'Restrisiko {value}',
    'v2.wirkungsketten.strength.0': 'Stärke nicht angegeben',
    'v2.wirkungsketten.strength.1': 'Zusammenhang schwach',
    'v2.wirkungsketten.strength.2': 'Zusammenhang mittel',
    'v2.wirkungsketten.strength.3': 'Zusammenhang stark',
    'v2.wirkungsketten.strengthNote':
      'Die Stärke eines Zusammenhangs ist eine Einschätzung des Bedrohungskatalogs. Schwache Zusammenhänge werden gezeigt, zählen aber bei Ansatzpunkten und mittelbar begünstigten Bedrohungen nicht mit.',
    'v2.wirkungsketten.strengthUnstated': 'Zusammenhänge ohne Angabe zur Stärke zählen mit.',
    'v2.wirkungsketten.noReason': 'Der Katalog nennt zu diesem Zusammenhang keine Begründung.',
    'v2.wirkungsketten.openThreat': 'Bedrohung öffnen',
    'v2.wirkungsketten.sentence': 'Begünstigt durch {before}. Begünstigt {after}.',
    'v2.wirkungsketten.count.none': 'keine Bedrohung',
    'v2.wirkungsketten.count': '{n} Bedrohungen',
    'v2.wirkungsketten.countOne': 'eine Bedrohung',
    // Further steps and measures of the selected threat
    'v2.wirkungsketten.further': 'Mittelbar begünstigte Bedrohungen',
    'v2.wirkungsketten.furtherVia': 'über {threats}',
    'v2.wirkungsketten.furtherNone':
      'Über mittlere und starke Zusammenhänge kommen keine weiteren relevanten Bedrohungen hinzu.',
    'v2.wirkungsketten.measures': 'Vorhandene Maßnahmen',
    'v2.wirkungsketten.measuresNone':
      'Im Maßnahmen-Register steht zu dieser Bedrohung noch keine Maßnahme.',
    'v2.wirkungsketten.measuresPlan': 'Maßnahme an der Bedrohung planen',
    // Starting points
    'v2.wirkungsketten.leverage': 'Ansatzpunkte für weitere Maßnahmen',
    'v2.wirkungsketten.leverageText':
      'Ansatzpunkte sind Bedrohungen, die andere begünstigen. Eine Maßnahme, die eine davon verhindert oder erschwert, kann auch den begünstigten Bedrohungen entgegenwirken. Das ist im Einzelfall zu prüfen. Die Risikowerte ändern sich nicht von selbst.',
    'v2.wirkungsketten.leverageOrder':
      'Reihenfolge: zuerst die höhere Stufe des Restrisikos, dann die größere Zahl der direkt begünstigten Bedrohungen, dann die der mittelbar begünstigten. Mittelbar heißt: über eine oder mehrere andere Bedrohungen.',
    'v2.wirkungsketten.leverageUnrated': 'Bedrohungen ohne bewertetes Restrisiko stehen am Ende.',
    'v2.wirkungsketten.leverageUndecided':
      'Noch nicht entschiedene Bedrohungen sind nicht berücksichtigt.',
    'v2.wirkungsketten.leverageNone.one':
      'Bisher ist eine Bedrohung als relevant entschieden. Ansatzpunkte setzen mindestens zwei relevante Bedrohungen voraus, die zusammenhängen.',
    'v2.wirkungsketten.leverageNone.none':
      'Zwischen den relevanten Bedrohungen dieses Assessments nennt der Katalog keinen Zusammenhang.',
    'v2.wirkungsketten.leverageNone.weak':
      'Zwischen den relevanten Bedrohungen dieses Assessments nennt der Katalog nur schwache Zusammenhänge. Sie zählen hier nicht mit.',
    'v2.wirkungsketten.undecided':
      '{n} Bedrohungen sind noch nicht entschieden. Mit jeder weiteren relevanten Bedrohung können Zusammenhänge hinzukommen.',
    'v2.wirkungsketten.undecidedOne':
      'Eine Bedrohung ist noch nicht entschieden. Ist sie relevant, können Zusammenhänge hinzukommen.',
    'v2.wirkungsketten.col.rank': 'Rang',
    'v2.wirkungsketten.col.threat': 'Bedrohung',
    'v2.wirkungsketten.col.residual': 'Restrisiko',
    'v2.wirkungsketten.col.direct': 'Direkt begünstigt',
    'v2.wirkungsketten.col.indirect': 'Mittelbar begünstigt',
    'v2.wirkungsketten.col.measures': 'Maßnahmen im Register',
    'v2.wirkungsketten.m.none': 'Keine',
    'v2.wirkungsketten.m.open': '{n} offen',
    'v2.wirkungsketten.m.done': '{n} umgesetzt',
    'v2.wirkungsketten.more': 'Alle Ansatzpunkte zeigen',
    'v2.wirkungsketten.less': 'Weniger zeigen',
    // Export
    'v2.wirkungsketten.exp.svg': 'SVG herunterladen',
    'v2.wirkungsketten.exp.png': 'PNG herunterladen',
    'v2.wirkungsketten.exp.open': 'Wirkungsketten öffnen',
    'v2.wirkungsketten.exp.title': 'Wirkungskette zu {threat}',
    'v2.wirkungsketten.exp.note': 'Gezeigt sind nur Zusammenhänge mit relevanten Bedrohungen.',
    'v2.wirkungsketten.exp.noteAll':
      'Nicht relevante und noch nicht entschiedene Bedrohungen haben einen gestrichelten Rand.',
    'v2.wirkungsketten.exp.file': 'KI-Risiko-Check-Wirkungskette-{no}',
    'v2.wirkungsketten.exp.doneSvg': 'Wirkungskette als SVG exportiert.',
    'v2.wirkungsketten.exp.donePng': 'Wirkungskette als PNG exportiert.',
    'v2.wirkungsketten.exp.doneSmall':
      'Wirkungskette als PNG exportiert. Das Bild ist wegen seiner Länge verkleinert. Im SVG bleibt jeder Text lesbar.',
  },
  en: {
    'v2.wirkungsketten.title': 'Threat chains',
    'v2.wirkungsketten.nav': 'Links between threats',
    'v2.wirkungsketten.intro':
      'Some threats enable others. This view shows the links that the threat catalog names between the relevant threats of this assessment, the strongest first. Selecting a card moves its threat to the center.',
    'v2.wirkungsketten.open': 'Open threat chain',
    // Empty states
    'v2.wirkungsketten.empty': 'No relevant threat yet',
    'v2.wirkungsketten.emptyText':
      'Threat chains are built from the threats you decide are relevant.',
    'v2.wirkungsketten.emptyAction': 'Assess threats',
    'v2.wirkungsketten.noRelations': 'This catalog contains no threat chains',
    'v2.wirkungsketten.noRelationsText':
      'The threat catalog of this assessment names no links in which one threat enables another. The assessment itself is not affected.',
    'v2.wirkungsketten.unknown':
      'The address names a threat that does not exist in this assessment. Another threat is shown in the center instead.',
    // Chain
    'v2.wirkungsketten.select': 'Select a threat',
    'v2.wirkungsketten.select.linked': 'With links',
    'v2.wirkungsketten.select.single': 'Without a link to another relevant threat',
    'v2.wirkungsketten.select.other': 'Not relevant or not yet decided',
    'v2.wirkungsketten.all': 'Also show threats that are not relevant or not yet decided',
    'v2.wirkungsketten.allHidden':
      'Also show threats that are not relevant or not yet decided ({n})',
    'v2.wirkungsketten.before': 'Enabled by',
    'v2.wirkungsketten.selected': 'Selected threat',
    'v2.wirkungsketten.after': 'Enables',
    'v2.wirkungsketten.noneBefore': 'No relevant threat enables this one.',
    'v2.wirkungsketten.noneAfter': 'This one enables no other relevant threat.',
    'v2.wirkungsketten.noneBeforeAll': 'According to the catalog, no other threat enables this one.',
    'v2.wirkungsketten.noneAfterAll': 'According to the catalog, this one enables no other threat.',
    'v2.wirkungsketten.showHidden': 'Show {n} hidden threats',
    'v2.wirkungsketten.showHiddenOne': 'Show one hidden threat',
    'v2.wirkungsketten.custom': 'The catalog names no links for your own threats.',
    'v2.wirkungsketten.residual': 'Residual risk {value}',
    'v2.wirkungsketten.strength.0': 'Strength not stated',
    'v2.wirkungsketten.strength.1': 'Weak link',
    'v2.wirkungsketten.strength.2': 'Medium link',
    'v2.wirkungsketten.strength.3': 'Strong link',
    'v2.wirkungsketten.strengthNote':
      'The strength of a link is a judgment of the threat catalog. Weak links are shown, but they do not count for starting points and threats enabled indirectly.',
    'v2.wirkungsketten.strengthUnstated': 'Links without a stated strength are counted.',
    'v2.wirkungsketten.noReason': 'The catalog gives no reason for this link.',
    'v2.wirkungsketten.openThreat': 'Open threat',
    'v2.wirkungsketten.sentence': 'Enabled by {before}. Enables {after}.',
    'v2.wirkungsketten.count.none': 'no threat',
    'v2.wirkungsketten.count': '{n} threats',
    'v2.wirkungsketten.countOne': 'one threat',
    // Further steps and measures of the selected threat
    'v2.wirkungsketten.further': 'Threats enabled indirectly',
    'v2.wirkungsketten.furtherVia': 'via {threats}',
    'v2.wirkungsketten.furtherNone': 'Medium and strong links lead to no other relevant threats.',
    'v2.wirkungsketten.measures': 'Existing measures',
    'v2.wirkungsketten.measuresNone':
      'The measures register holds no measure for this threat yet.',
    'v2.wirkungsketten.measuresPlan': 'Plan a measure for this threat',
    // Starting points
    'v2.wirkungsketten.leverage': 'Starting points for further measures',
    'v2.wirkungsketten.leverageText':
      'Starting points are threats that enable others. A measure that prevents one of them or makes it harder can also counter the threats it enables. Check this in each case. The risk values do not change by themselves.',
    'v2.wirkungsketten.leverageOrder':
      'Order: the higher residual risk level first, then the larger number of threats enabled directly, then of those enabled indirectly. Indirectly means via one or more other threats.',
    'v2.wirkungsketten.leverageUnrated': 'Threats without an assessed residual risk come last.',
    'v2.wirkungsketten.leverageUndecided': 'Threats that are not yet decided are not included.',
    'v2.wirkungsketten.leverageNone.one':
      'One threat has been decided as relevant so far. Starting points require at least two relevant threats that are linked.',
    'v2.wirkungsketten.leverageNone.none':
      'The catalog names no link between the relevant threats of this assessment.',
    'v2.wirkungsketten.leverageNone.weak':
      'The catalog names only weak links between the relevant threats of this assessment. They are not counted here.',
    'v2.wirkungsketten.undecided':
      '{n} threats are not yet decided. Every further relevant threat can add links.',
    'v2.wirkungsketten.undecidedOne':
      'One threat is not yet decided. If it is relevant, it can add links.',
    'v2.wirkungsketten.col.rank': 'Rank',
    'v2.wirkungsketten.col.threat': 'Threat',
    'v2.wirkungsketten.col.residual': 'Residual risk',
    'v2.wirkungsketten.col.direct': 'Enables directly',
    'v2.wirkungsketten.col.indirect': 'Enables indirectly',
    'v2.wirkungsketten.col.measures': 'Measures in the register',
    'v2.wirkungsketten.m.none': 'None',
    'v2.wirkungsketten.m.open': '{n} open',
    'v2.wirkungsketten.m.done': '{n} implemented',
    'v2.wirkungsketten.more': 'Show all starting points',
    'v2.wirkungsketten.less': 'Show fewer',
    // Export
    'v2.wirkungsketten.exp.svg': 'Download SVG',
    'v2.wirkungsketten.exp.png': 'Download PNG',
    'v2.wirkungsketten.exp.open': 'Open threat chains',
    'v2.wirkungsketten.exp.title': 'Threat chain of {threat}',
    'v2.wirkungsketten.exp.note': 'Only links to relevant threats are shown.',
    'v2.wirkungsketten.exp.noteAll':
      'Threats that are not relevant or not yet decided have a dashed border.',
    'v2.wirkungsketten.exp.file': 'AI-Risk-Check-Threat-Chain-{no}',
    'v2.wirkungsketten.exp.doneSvg': 'Threat chain exported as SVG.',
    'v2.wirkungsketten.exp.donePng': 'Threat chain exported as PNG.',
    'v2.wirkungsketten.exp.doneSmall':
      'Threat chain exported as PNG. The picture is reduced because of its length. Every text stays readable in the SVG.',
  },
};
