/**
 * Small JSON Schema (2020-12) validator for the schemas shipped with riskfant.
 *
 * Supports exactly the keywords those schemas use: type, enum, const, required,
 * properties, additionalProperties, items, minItems, maxItems, minLength,
 * maxLength, pattern, format (only "date"), minimum, maximum, oneOf, anyOf and local $ref
 * (#/$defs/...). Any other keyword is rejected when the schema is compiled, so a
 * schema change can never be silently ignored. The test suite cross-checks the
 * results against Ajv.
 */

const SUPPORTED = new Set([
  '$schema',
  '$id',
  '$ref',
  '$defs',
  'title',
  'description',
  'type',
  'enum',
  'const',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'minItems',
  'maxItems',
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'oneOf',
  'anyOf',
  'default',
  'examples',
]);

function assertSupported(schema, where, root, seen = new Set()) {
  if (typeof schema === 'boolean') return;
  if (!schema || typeof schema !== 'object' || seen.has(schema)) return;
  seen.add(schema);
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key)) throw new Error(`schema keyword not supported: ${key} at ${where}`);
  }
  if (schema.format !== undefined && schema.format !== 'date')
    throw new Error(`schema format not supported: ${schema.format} at ${where}`);
  for (const [k, v] of Object.entries(schema.properties || {}))
    assertSupported(v, `${where}/properties/${k}`, root, seen);
  for (const [k, v] of Object.entries(schema.$defs || {}))
    assertSupported(v, `${where}/$defs/${k}`, root, seen);
  if (schema.items) assertSupported(schema.items, `${where}/items`, root, seen);
  if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
    assertSupported(schema.additionalProperties, `${where}/additionalProperties`, root, seen);
  }
  for (const k of ['oneOf', 'anyOf'])
    (schema[k] || []).forEach((s, i) => assertSupported(s, `${where}/${k}/${i}`, root, seen));
}

/** True for a day that exists in the calendar, written YYYY-MM-DD. */
export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  // Plain objects only: the entries of a Map or a Set are no properties, so nobody would check them.
  if (typeof value === 'object') return Object.prototype.toString.call(value).slice(8, -1).toLowerCase();
  return typeof value;
}

function matchesType(value, type) {
  const actual = typeOf(value);
  if (type === 'number') return actual === 'number' || actual === 'integer';
  return actual === type;
}

function resolveRef(root, ref) {
  if (!ref.startsWith('#/')) throw new Error(`only local $ref supported: ${ref}`);
  let node = root;
  for (const part of ref.slice(2).split('/')) {
    node = node?.[part.replace(/~1/g, '/').replace(/~0/g, '~')];
  }
  if (node === undefined) throw new Error(`unresolved $ref ${ref}`);
  return node;
}

function pointer(path, key) {
  return `${path}/${String(key).replace(/~/g, '~0').replace(/\//g, '~1')}`;
}

function check(value, schema, root, path, errors) {
  if (schema === true) return;
  if (schema === false) {
    errors.push({ path: path || '/', message: 'not allowed', keyword: 'false', params: {} });
    return;
  }
  if (schema.$ref) {
    check(value, resolveRef(root, schema.$ref), root, path, errors);
  }
  const at = path || '/';
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(value, t))) {
      errors.push({ path: at, message: `must be ${types.join(' or ')}`, keyword: 'type', params: { types } });
      return;
    }
  }
  if ('const' in schema && JSON.stringify(value) !== JSON.stringify(schema.const)) {
    errors.push({
      path: at,
      message: `must be ${JSON.stringify(schema.const)}`,
      keyword: 'const',
      params: { value: JSON.stringify(schema.const) },
    });
  }
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    const values = schema.enum.map((e) => JSON.stringify(e)).join(', ');
    errors.push({ path: at, message: `must be one of ${values}`, keyword: 'enum', params: { values } });
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && [...value].length < schema.minLength) {
      errors.push({
        path: at,
        message: `must have at least ${schema.minLength} character(s)`,
        keyword: 'minLength',
        params: { limit: schema.minLength },
      });
    }
    if (schema.maxLength !== undefined && [...value].length > schema.maxLength) {
      errors.push({
        path: at,
        message: `must have at most ${schema.maxLength} character(s)`,
        keyword: 'maxLength',
        params: { limit: schema.maxLength },
      });
    }
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push({
        path: at,
        message: `must match ${schema.pattern}`,
        keyword: 'pattern',
        params: { pattern: schema.pattern },
      });
    }
    if (schema.format === 'date' && !isCalendarDate(value)) {
      errors.push({
        path: at,
        message: 'must be a date that exists, YYYY-MM-DD',
        keyword: 'format',
        params: {},
      });
    }
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum)
      errors.push({
        path: at,
        message: `must be >= ${schema.minimum}`,
        keyword: 'minimum',
        params: { limit: schema.minimum },
      });
    if (schema.maximum !== undefined && value > schema.maximum)
      errors.push({
        path: at,
        message: `must be <= ${schema.maximum}`,
        keyword: 'maximum',
        params: { limit: schema.maximum },
      });
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({
        path: at,
        message: `must have at least ${schema.minItems} item(s)`,
        keyword: 'minItems',
        params: { limit: schema.minItems },
      });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push({
        path: at,
        message: `must have at most ${schema.maxItems} item(s)`,
        keyword: 'maxItems',
        params: { limit: schema.maxItems },
      });
    }
    if (schema.items)
      value.forEach((item, i) => check(item, schema.items, root, pointer(path, i), errors));
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required || []) {
      if (!Object.hasOwn(value, key))
        errors.push({
          path: at,
          message: `missing required property "${key}"`,
          keyword: 'required',
          params: { key },
        });
    }
    const props = schema.properties || {};
    for (const [key, child] of Object.entries(value)) {
      if (Object.hasOwn(props, key)) {
        check(child, props[key], root, pointer(path, key), errors);
      } else if (schema.additionalProperties === false) {
        errors.push({
          path: pointer(path, key),
          message: 'unknown property',
          keyword: 'additionalProperties',
          params: {},
        });
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        check(child, schema.additionalProperties, root, pointer(path, key), errors);
      }
    }
  }
  for (const [kw, needExactlyOne] of [
    ['oneOf', true],
    ['anyOf', false],
  ]) {
    if (!schema[kw]) continue;
    const passing = schema[kw].filter((s) => {
      const sub = [];
      check(value, s, root, path, sub);
      return sub.length === 0;
    }).length;
    if (needExactlyOne ? passing !== 1 : passing < 1) {
      errors.push({
        path: at,
        message: `must match ${needExactlyOne ? 'exactly one' : 'at least one'} of the allowed forms`,
        keyword: kw,
        params: {},
      });
    }
  }
}

/**
 * Compile a schema into a validate function.
 * @param {object} schema
 * Every error carries an English message plus the failing keyword and its parameters, so callers
 * can phrase the message in another language (see schemaErrorMessage in messages.js).
 * @returns {(value: unknown) => {valid: boolean, errors: Array<{path: string, message: string,
 *   keyword: string, params: object}>}}
 */
export function compileSchema(schema) {
  assertSupported(schema, '#', schema);
  return (value) => {
    const errors = [];
    check(value, schema, schema, '', errors);
    return { valid: errors.length === 0, errors };
  };
}
