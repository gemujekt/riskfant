/** Database incarnation, independent of source/migration IDs. Recreating an
 * evicted database from the same old source must never satisfy an old intent.
 */
export const REPOSITORY_IDENTITY_KEY = 'repository-identity-v1';
export function validRepositoryIdentity(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    value.schema === 1 &&
    typeof value.id === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu.test(value.id),
  );
}
