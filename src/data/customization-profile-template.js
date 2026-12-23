/**
 * Reviewed, inert example data for the offline customization import format.
 * Kept in the data layer because the bilingual values are user-authored
 * profile content rather than application chrome translations.
 */
export function createCustomizationProfileTemplate() {
  return {
    schemaVersion: 'riskfant.customization-profile.v1',
    profileId: 'consultant.example',
    profileVersion: '1.0.0',
    displayName: {
      de: 'Beispiel-Beraterprofil',
      en: 'Example consultant profile',
    },
    publisher: {
      name: 'Example Consulting',
      reference: 'CAT-2026-001',
      contact: 'security@example.invalid',
    },
    riskConfiguration: {
      schemaVersion: 'riskfant.project-risk-model.v1',
      mode: 'preset',
      presetId: 'riskfant-default',
    },
    controls: [
      {
        schemaVersion: 'control.v1',
        id: 'consultant.example.monitoring-hardening',
        title: {
          de: 'Monitoring-Härtung',
          en: 'Monitoring hardening',
        },
        controlObjective: {
          de: 'Sicherheitsrelevante Abweichungen frühzeitig erkennen.',
          en: 'Detect security-relevant deviations early.',
        },
        applicabilityCondition: {
          de: 'Wenn das bewertete System sicherheitsrelevante Ereignisse protokolliert.',
          en: 'When the assessed system records security-relevant events.',
        },
        implementationSteps: [
          {
            de: 'Verantwortlichkeiten, Ereignisse und Eskalationswege festlegen.',
            en: 'Define responsibilities, events and escalation paths.',
          },
        ],
        evidenceType: 'monitoring-record',
        evidenceExample: {
          de: 'Monitoring-Konfiguration, Testprotokoll und Review-Nachweis.',
          en: 'Monitoring configuration, test log and review evidence.',
        },
        ownerRole: 'Security Owner',
        sourceThreatIds: ['T-001'],
        offering: {
          providerName: 'Example Consulting',
          productName: {
            de: 'Monitoring-Paket',
            en: 'Monitoring package',
          },
          offerReference: 'OFFER-001',
        },
      },
    ],
    guidanceOverrides: {
      'risk.likelihood': {
        description: {
          de: 'Bewerten Sie, wie wahrscheinlich die Bedrohung im festgelegten Betrachtungszeitraum eintritt.',
          en: 'Assess how likely the threat is to occur within the defined assessment period.',
        },
        examples: [
          {
            de: 'Berücksichtigen Sie vergleichbare Vorfälle, Exposition und aktuelle Angriffstrends.',
            en: 'Consider comparable incidents, exposure and current attack trends.',
          },
        ],
        assessmentRules: [
          {
            de: 'Dokumentieren Sie den verwendeten Betrachtungszeitraum und die wesentlichen Annahmen.',
            en: 'Document the assessment period and the material assumptions used.',
          },
        ],
      },
      'risk.impact': {
        description: {
          de: 'Bewerten Sie die mögliche Schadenhöhe und die Folgen, falls die Bedrohung eintritt.',
          en: 'Assess the potential level of damage and consequences if the threat materialises.',
        },
        examples: [
          {
            de: 'Berücksichtigen Sie betriebliche, rechtliche, finanzielle und reputationsbezogene Folgen sowie Auswirkungen auf betroffene Personen.',
            en: 'Consider operational, legal, financial and reputational consequences as well as effects on affected persons.',
          },
        ],
        assessmentRules: [
          {
            de: 'Bewerten Sie das höchste realistisch begründbare Schadensszenario im festgelegten Anwendungsbereich.',
            en: 'Assess the highest realistically substantiated damage scenario within the defined scope.',
          },
        ],
      },
      'risk.exploitability': {
        description: {
          de: 'Bewerten Sie, wie leicht die Bedrohung unter den bestehenden technischen und organisatorischen Bedingungen ausgenutzt werden kann.',
          en: 'Assess how easily the threat can be exploited under the existing technical and organisational conditions.',
        },
        examples: [
          {
            de: 'Prüfen Sie erforderliche Zugänge, Kenntnisse, Ressourcen, Vorbedingungen und die Wiederholbarkeit eines Angriffs.',
            en: 'Consider required access, knowledge, resources, preconditions and attack repeatability.',
          },
        ],
        assessmentRules: [
          {
            de: 'Je geringer Aufwand und Vorbedingungen sind, desto höher ist die Ausnutzbarkeit zu bewerten.',
            en: 'The lower the effort and preconditions, the higher exploitability should be rated.',
          },
        ],
      },
      'risk.protectionNeed': {
        description: {
          de: 'Schutzbedarf beschreibt die mögliche Schadenhöhe und die Folgen für Vertraulichkeit, Integrität, Verfügbarkeit sowie betroffene Personen.',
          en: 'Protection need describes the potential level of damage and consequences for confidentiality, integrity, availability and affected persons.',
        },
        examples: [
          {
            de: 'Prüfen Sie unter anderem Betriebsunterbrechungen, Datenverlust und Folgen für betroffene Personen.',
            en: 'Consider operational disruption, data loss and consequences for affected persons.',
          },
        ],
        assessmentRules: [
          {
            de: 'Maßgeblich ist die höchste nachvollziehbar begründete Schadenkategorie.',
            en: 'Use the highest damage category that can be substantiated.',
          },
        ],
      },
      'risk.inherent': {
        description: {
          de: 'Das inhärente Risiko beschreibt die Risikohöhe vor der Anrechnung geplanter oder ausgewählter Maßnahmen.',
          en: 'Inherent risk describes the risk level before planned or selected controls are credited.',
        },
        examples: [
          {
            de: 'Bewerten Sie die Bedrohung anhand der aktuellen Exposition und ohne die erwartete Wirkung neu geplanter Maßnahmen.',
            en: 'Assess the threat using current exposure without assuming the expected effect of newly planned controls.',
          },
        ],
        assessmentRules: [
          {
            de: 'Alle verwendeten Annahmen zu Eintrittswahrscheinlichkeit, Ausnutzbarkeit, Auswirkung und Schutzbedarf sind nachvollziehbar zu begründen.',
            en: 'Substantiate every assumption used for likelihood, exploitability, impact and protection need.',
          },
        ],
      },
      'risk.residual': {
        description: {
          de: 'Das Restrisiko beschreibt die verbleibende Risikohöhe nach nachweislich wirksamen Maßnahmen.',
          en: 'Residual risk describes the remaining risk level after demonstrably effective controls.',
        },
        examples: [
          {
            de: 'Reduzieren Sie einen Wert erst, wenn Umsetzung, Wirksamkeit und verbleibende Lücken belegt wurden.',
            en: 'Reduce a value only after implementation, effectiveness and remaining gaps have been evidenced.',
          },
        ],
        assessmentRules: [
          {
            de: 'Bloße Auswahl oder Planung einer Maßnahme rechtfertigt keine automatische Risikoreduktion.',
            en: 'Selecting or planning a control alone does not justify an automatic risk reduction.',
          },
        ],
      },
    },
  };
}

export default createCustomizationProfileTemplate;
