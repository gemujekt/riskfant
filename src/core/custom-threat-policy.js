/**
 * Custom-threat policy shared by the interface and the portable project file
 * contract.
 *
 * The project-file ceiling bounds how many custom threats a project file may
 * carry: the export refuses to write more, and the import validation reports a
 * file that exceeds it.
 */

export const PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT = 500;
