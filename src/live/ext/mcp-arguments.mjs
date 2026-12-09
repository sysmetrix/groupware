// Deliberately small, fail-closed JSON Schema subset for MCP arguments.
// A successful validation is NOT consent, authorization, or permission to run a tool.
// Limits apply independently to the complete schema and argument, including enums.
const MAX_DEPTH = 16;
const MAX_NODES = 5000;
const MAX_CHARS = 65536;
const MAX_MEMBERS = 200;
const MAX_ARRAY = 1000;
const UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);
const TYPES = new Set(['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']);
const COMMON = ['type', 'enum'];
const KEYS = {
  object: [...COMMON, 'properties', 'required', 'additionalProperties', 'minProperties', 'maxProperties'],
  array: [...COMMON, 'items', 'minItems', 'maxItems'],
  string: [...COMMON, 'minLength', 'maxLength'],
  number: [...COMMON, 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'],
  integer: [...COMMON, 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'],
  boolean: COMMON,
  null: COMMON
};
const own = (o, k) => Object.hasOwn(o, k);
const fail = reason => { throw new Error(reason); };

// Copy only inert JSON data. Descriptors avoid invoking getters and reject hidden,
// symbolic, sparse or decorated properties. Cycles and exotic objects are not JSON.
function copyJson(root) {
  let nodes = 0, chars = 0;
  const active = new WeakSet();
  function copy(value, depth) {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH) fail('size-or-depth-limit');
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value))) fail('invalid-number');
      return value;
    }
    if (typeof value === 'string') {
      chars += value.length;
      if (chars > MAX_CHARS) fail('size-or-depth-limit');
      return value;
    }
    if (typeof value !== 'object') fail('non-json-value');
    if (active.has(value)) fail('recursive-value');
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) fail('non-json-object');
    active.add(value);
    const keys = Reflect.ownKeys(value);
    if (keys.some(k => typeof k !== 'string')) fail('non-json-key');
    if (array) {
      const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
      if (!Number.isSafeInteger(length) || length > MAX_ARRAY || keys.length !== length + 1) fail('invalid-array');
      const out = [];
      for (let i = 0; i < length; i++) {
        const d = Object.getOwnPropertyDescriptor(value, String(i));
        if (!d || !own(d, 'value') || !d.enumerable) fail('invalid-array');
        out.push(copy(d.value, depth + 1));
      }
      active.delete(value);
      return out;
    }
    if (keys.length > MAX_MEMBERS) fail('size-or-depth-limit');
    const out = Object.create(null);
    for (const k of keys) {
      chars += k.length;
      if (chars > MAX_CHARS) fail('size-or-depth-limit');
      if (UNSAFE.has(k)) fail('unsafe-key');
      const d = Object.getOwnPropertyDescriptor(value, k);
      if (!d || !own(d, 'value') || !d.enumerable) fail('non-json-property');
      out[k] = copy(d.value, depth + 1);
    }
    active.delete(value);
    return out;
  }
  return copy(root, 0);
}

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonnegativeInt = v => Number.isSafeInteger(v) && v >= 0;
function inspectSchema(s) {
  if (!isObject(s) || typeof s.type !== 'string' || !TYPES.has(s.type)) fail('unsupported-schema-type');
  for (const key of Object.keys(s)) if (!KEYS[s.type].includes(key)) fail('unsupported-keyword:' + key);
  if (own(s, 'enum') && (!Array.isArray(s.enum) || s.enum.length === 0)) fail('invalid-enum');
  const pairs = s.type === 'object' ? [['minProperties', 'maxProperties']]
    : s.type === 'array' ? [['minItems', 'maxItems']]
      : s.type === 'string' ? [['minLength', 'maxLength']] : [];
  for (const [min, max] of pairs) {
    if ((own(s, min) && !nonnegativeInt(s[min])) || (own(s, max) && !nonnegativeInt(s[max])) ||
        (own(s, min) && own(s, max) && s[min] > s[max])) fail('invalid-bound');
  }
  if (s.type === 'number' || s.type === 'integer') {
    for (const k of ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum']) {
      if (own(s, k) && typeof s[k] !== 'number') fail('invalid-bound');
    }
    if ((own(s, 'minimum') && own(s, 'exclusiveMinimum')) || (own(s, 'maximum') && own(s, 'exclusiveMaximum'))) fail('ambiguous-bound');
    const lo = own(s, 'minimum') ? s.minimum : s.exclusiveMinimum;
    const hi = own(s, 'maximum') ? s.maximum : s.exclusiveMaximum;
    if (lo !== undefined && hi !== undefined && (lo > hi || (lo === hi && (own(s, 'exclusiveMinimum') || own(s, 'exclusiveMaximum'))))) fail('invalid-bound');
  }
  if (s.type === 'array') {
    if (!own(s, 'items')) fail('missing-items');
    inspectSchema(s.items);
  }
  if (s.type === 'object') {
    if (s.additionalProperties !== false) fail('additional-properties-must-be-false');
    if (own(s, 'properties') && !isObject(s.properties)) fail('invalid-properties');
    const props = s.properties || Object.create(null);
    if (own(s, 'required')) {
      if (!Array.isArray(s.required) || s.required.some(k => typeof k !== 'string' || UNSAFE.has(k) || !own(props, k)) || new Set(s.required).size !== s.required.length) fail('invalid-required');
    }
    for (const child of Object.values(props)) inspectSchema(child);
  }
}
function equalJson(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ak = Object.keys(a), bk = Object.keys(b);
  return ak.length === bk.length && ak.every(k => own(b, k) && equalJson(a[k], b[k]));
}
function matches(s, v) {
  const typeOk = s.type === 'null' ? v === null : s.type === 'object' ? isObject(v)
    : s.type === 'array' ? Array.isArray(v) : s.type === 'integer' ? Number.isSafeInteger(v)
      : s.type === 'number' ? typeof v === 'number' : typeof v === s.type;
  if (!typeOk || (own(s, 'enum') && !s.enum.some(x => equalJson(x, v)))) return false;
  if (s.type === 'object') {
    const keys = Object.keys(v), props = s.properties || Object.create(null);
    if ((own(s, 'minProperties') && keys.length < s.minProperties) || (own(s, 'maxProperties') && keys.length > s.maxProperties)) return false;
    if ((s.required || []).some(k => !own(v, k))) return false;
    return keys.every(k => own(props, k) && matches(props[k], v[k]));
  }
  if (s.type === 'array') return (!own(s, 'minItems') || v.length >= s.minItems) && (!own(s, 'maxItems') || v.length <= s.maxItems) && v.every(x => matches(s.items, x));
  if (s.type === 'string') {
    const length = [...v].length;
    return (!own(s, 'minLength') || length >= s.minLength) && (!own(s, 'maxLength') || length <= s.maxLength);
  }
  if (s.type === 'number' || s.type === 'integer') return (!own(s, 'minimum') || v >= s.minimum) && (!own(s, 'maximum') || v <= s.maximum) && (!own(s, 'exclusiveMinimum') || v > s.exclusiveMinimum) && (!own(s, 'exclusiveMaximum') || v < s.exclusiveMaximum);
  return true;
}

/** Returns {ok:true} only for a valid schema AND matching inert JSON argument.
 * Rejections return {ok:false, reason}; never invoke a tool based on this alone. */
export function validateMcpArguments(schema, argument) {
  try {
    const safeSchema = copyJson(schema);
    inspectSchema(safeSchema); // inspect every branch, even absent optional properties
    const safeArgument = copyJson(argument);
    return matches(safeSchema, safeArgument) ? { ok: true } : { ok: false, reason: 'argument-mismatch' };
  } catch (error) {
    // Proxies may throw arbitrary values; do not leak input or propagate exceptions.
    const reason = error instanceof Error && typeof error.message === 'string' ? error.message : 'invalid-input';
    return { ok: false, reason: /^(?:size-or-depth-limit|invalid-number|non-json-value|recursive-value|non-json-object|non-json-key|invalid-array|unsafe-key|non-json-property|unsupported-schema-type|unsupported-keyword:[A-Za-z0-9_$-]{1,80}|invalid-enum|invalid-bound|ambiguous-bound|missing-items|additional-properties-must-be-false|invalid-properties|invalid-required)$/.test(reason) ? reason : 'invalid-input' };
  }
}
