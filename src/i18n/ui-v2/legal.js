// Privacy notice and operator note of offline builds, structured for reading (same blocks as the help).
// Content follows legalPrivacy.* and legalImprint.operatorText of the app dictionary; storage internals and
// references to other builds are left out.
// Blocks: p, h4, ul (items string or {lead, text}), note (tone, lead). `workingFiles: true` marks
// content shown only when the build links working files.

const de = {
  privacy: [
    {
      heading: 'Verantwortlichkeit',
      blocks: [
        {
          type: 'p',
          text: 'Diese Ausgabe verarbeitet Ihre Eingaben ausschließlich lokal im Browser des Geräts, auf dem Sie sie nutzen.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Ohne Server:',
              text: 'Es gibt keinen Anwendungsserver, keine Anmeldung und keine Nutzungsauswertung durch den Herausgeber.',
            },
            {
              lead: 'Verantwortlich:',
              text: 'Für personenbezogene Daten, die Sie selbst eintragen, etwa verantwortliche Personen, Freitexte oder Änderungsnotizen, ist die einsetzende Organisation datenschutzrechtlich verantwortlich, nicht der Herausgeber.',
            },
            {
              lead: 'Kein Zugriff:',
              text: 'Der Herausgeber erhält Ihre Inhalte durch die Nutzung nicht.',
            },
          ],
        },
      ],
    },
    {
      heading: 'Zweck der Verarbeitung',
      blocks: [
        {
          type: 'p',
          text: 'Strukturierte Bewertung und Dokumentation von KI-Systemen mit den Modulen dieser Ausgabe, für interne Governance-Zwecke der einsetzenden Organisation.',
        },
      ],
    },
    {
      heading: 'Lokale Speicherung',
      blocks: [
        {
          type: 'p',
          text: 'Gespeichert wird nur im Browserprofil dieses Geräts, im eigenen Speicherbereich dieser Ausgabe.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Gespeicherte Stände:',
              text: 'Bestätigte Stände Ihrer Bewertungen liegen im Speicher des verwendeten Browserprofils.',
            },
            {
              lead: 'Einstellungen:',
              text: 'Einstellungen und bei einer Umstellung aufbewahrte ältere Browserdaten können getrennt davon im Browser verbleiben.',
            },
            {
              lead: 'Wiederherstellungspunkte:',
              text: 'Lokale Wiederherstellungspunkte und Sicherungskopien gehören zum jeweiligen Arbeitsbereich. Sie ersetzen keine heruntergeladene Sicherung und gehen verloren, wenn das Browserprofil gelöscht wird.',
            },
          ],
        },
        {
          type: 'note',
          tone: 'warn',
          lead: 'Wichtig:',
          text: 'Noch nicht bestätigte Änderungen sind noch nicht dauerhaft gesichert.',
        },
      ],
    },
    {
      heading: 'Verknüpfte Arbeitsdateien',
      workingFiles: true,
      blocks: [
        {
          type: 'p',
          text: 'Wenn Sie eine lokale oder verschlüsselte Arbeitsdatei für das fortlaufende Speichern verknüpfen, schreibt die Anwendung Ihre Bewertung zusätzlich in diese Datei außerhalb des Browsers.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Im Browser:',
              text: 'Solange das fortlaufende Speichern aktiv ist, hält das Browserprofil die Dateiverknüpfung und bei einer verschlüsselten Arbeitsdatei auch den privaten Schlüssel.',
            },
            {
              lead: 'Beim Löschen:',
              text: '„Datenbestand & Löschen“ entfernt alle Verknüpfungen samt Schlüssel. Das Löschen einer einzelnen Bewertung im Portfolio entfernt deren Verknüpfung.',
            },
          ],
        },
        {
          type: 'note',
          tone: 'warn',
          lead: 'Bleibt auf dem Datenträger:',
          text: 'Arbeitsdateien und Schlüsseldateien selbst löschen Sie bei Bedarf gesondert.',
        },
      ],
    },
    {
      heading: 'Exporte und weitere Verbindungen',
      blocks: [
        {
          type: 'p',
          text: 'Diese Ausgabe überträgt keine Inhalte automatisch an den Herausgeber oder an Dritte.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Exporte:',
              text: 'Berichte und Sicherungsdateien dieser Ausgabe exportieren und teilen Sie selbst.',
            },
            {
              lead: 'Verbindungen:',
              text: 'Externe Links öffnen Sie selbst. Dafür gelten die Hinweise der jeweiligen Website.',
            },
          ],
        },
      ],
    },
    {
      heading: 'Betroffenenrechte',
      blocks: [
        {
          type: 'p',
          text: 'Anfragen zu Auskunft, Berichtigung und Löschung richten Sie an die einsetzende Organisation als Verantwortliche.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Datenbestand & Löschen:',
              text: 'Der Dialog entfernt die angezeigten Browserdaten und die Daten des aktuellen Arbeitsbereichs.',
            },
            {
              lead: 'Bleibt bestehen:',
              text: 'Andere Arbeitsbereiche, bereits heruntergeladene Dateien und Kopien außerhalb dieses Browsers.',
            },
          ],
        },
      ],
    },
  ],
  operator: [
    {
      type: 'ul',
      items: [
        { lead: 'Offline:', text: 'Diese Ausgabe läuft ohne eigenen Server.' },
        { lead: 'Herausgeber:', text: 'Die Angaben oben bezeichnen den Herausgeber der Software.' },
        {
          lead: 'Eigener Betrieb:',
          text: 'Wer die Ausgabe über eine Website oder einen öffentlich erreichbaren Server bereitstellt, erfüllt die eigenen Pflichten zur Anbieterkennzeichnung, etwa nach § 5 DDG. Die Herausgeberangaben ersetzen diese Angaben nicht.',
        },
      ],
    },
  ],
};

const en = {
  privacy: [
    {
      heading: 'Data controllership',
      blocks: [
        {
          type: 'p',
          text: 'This application processes your input only locally, in the browser of the device you use it on.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'No server:',
              text: 'There is no application server, no sign-in and no usage tracking by the publisher.',
            },
            {
              lead: 'Controller:',
              text: 'For personal data you enter yourself, such as responsible persons, free text or change notes, the deploying organization is the data controller, not the publisher.',
            },
            {
              lead: 'No access:',
              text: 'The publisher does not receive your content through your use of the application.',
            },
          ],
        },
      ],
    },
    {
      heading: 'Purpose of processing',
      blocks: [
        {
          type: 'p',
          text: 'Structured assessment and documentation of AI systems with its modules, for the deploying organization’s internal governance purposes.',
        },
      ],
    },
    {
      heading: 'Local storage',
      blocks: [
        {
          type: 'p',
          text: 'Data is stored only in the browser profile of this device, in the application’s own storage area.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Saved states:',
              text: 'Confirmed states of your assessments are kept in the storage of the browser profile in use.',
            },
            {
              lead: 'Settings:',
              text: 'Settings and older browser data retained during an upgrade may remain separately in the browser.',
            },
            {
              lead: 'Recovery points:',
              text: 'Local recovery points and backup copies belong to the relevant workspace. They do not replace a downloaded backup and are lost when the browser profile is deleted.',
            },
          ],
        },
        {
          type: 'note',
          tone: 'warn',
          lead: 'Important:',
          text: 'Changes that are not yet confirmed are not yet durably saved.',
        },
      ],
    },
    {
      heading: 'Linked working files',
      workingFiles: true,
      blocks: [
        {
          type: 'p',
          text: 'If you link a local or encrypted working file for continuous saving, the application additionally writes your assessment to that file outside the browser.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'In the browser:',
              text: 'While continuous saving is active, the browser profile keeps the file link and, for an encrypted working file, also the private key.',
            },
            {
              lead: 'On deletion:',
              text: '“Data inventory & deletion” removes all links including the key. Deleting a single assessment in the portfolio removes its link.',
            },
          ],
        },
        {
          type: 'note',
          tone: 'warn',
          lead: 'Remains on disk:',
          text: 'Delete the working files and key files themselves separately if required.',
        },
      ],
    },
    {
      heading: 'Exports and other connections',
      blocks: [
        {
          type: 'p',
          text: 'This application does not transmit any content automatically to the publisher or to third parties.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Exports:',
              text: 'You export and share the reports and backup files yourself.',
            },
            {
              lead: 'Connections:',
              text: 'You open external links yourself. The notices of the relevant website apply to them.',
            },
          ],
        },
      ],
    },
    {
      heading: 'Data subject rights',
      blocks: [
        {
          type: 'p',
          text: 'Direct requests for access, rectification and erasure to the deploying organization as the data controller.',
        },
        {
          type: 'ul',
          items: [
            {
              lead: 'Data inventory & deletion:',
              text: 'The dialog removes the listed browser data and the data of the current workspace.',
            },
            {
              lead: 'Remains:',
              text: 'Other workspaces, files already downloaded and copies outside this browser.',
            },
          ],
        },
      ],
    },
  ],
  operator: [
    {
      type: 'ul',
      items: [
        { lead: 'Offline:', text: 'This application runs without a server of its own.' },
        { lead: 'Publisher:', text: 'The details above identify the publisher of the software.' },
        {
          lead: 'Own operation:',
          text: 'Whoever provides the application through a website or a publicly reachable server meets their own statutory provider-identification duties, for example under German § 5 DDG. The publisher details do not replace them.',
        },
      ],
    },
  ],
};

export default { de, en };
