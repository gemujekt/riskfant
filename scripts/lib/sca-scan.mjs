/**
 * Parts of the SBOM vulnerability scan that the release compliance kit uses: the scan metadata of
 * the VEX document.
 */

/**
 * VEX metadata properties: status, tool, version and file, so the VEX stays independent of the
 * database timestamp.
 */
export function scaVexProperties(evidence) {
  const performed = evidence?.status === 'passed' || evidence?.status === 'failed';
  return [
    {
      name: 'riskfant:scaScanStatus',
      value: performed ? 'performed-for-this-build' : 'not-performed-for-this-build',
    },
    ...(performed
      ? [
          { name: 'riskfant:scaTool', value: evidence.scanner.tool },
          { name: 'riskfant:scaToolVersion', value: evidence.scanner.version },
          { name: 'riskfant:scaEvidenceFile', value: 'GRYPE-SBOM-SCAN.json' },
        ]
      : []),
  ];
}

export function scaVexToolComponent(evidence) {
  if (evidence?.status !== 'passed' && evidence?.status !== 'failed') return null;
  return {
    type: 'application',
    'bom-ref': `tool:${evidence.scanner.tool}@${evidence.scanner.version}`,
    name: evidence.scanner.tool,
    version: evidence.scanner.version,
  };
}
