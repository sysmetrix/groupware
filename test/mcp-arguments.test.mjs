import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMcpArguments as validate } from '../src/live/ext/mcp-arguments.mjs';

const object = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const ok = (s, v) => assert.deepEqual(validate(s, v), { ok: true });
const no = (s, v, reason) => { const r = validate(s, v); assert.equal(r.ok, false, JSON.stringify(r)); if (reason) assert.equal(r.reason, reason); };

test('all supported types and nested arguments', () => {
  const schema = object({ name: { type: 'string', minLength: 1, maxLength: 3 }, count: { type: 'integer', minimum: 0, maximum: 3 }, rate: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 2 }, flags: { type: 'array', items: { type: 'boolean' }, minItems: 1, maxItems: 2 }, none: { type: 'null' }, details: object({ x: { type: 'string' } }) }, ['name', 'count', 'rate', 'flags', 'none']);
  const value = { name: '😀a', count: 3, rate: 1.5, flags: [true, false], none: null, details: { x: 'ok' } };
  ok(schema, value);
  for (const invalid of [{ ...value, extra: 1 }, { ...value, count: 3.1 }, { ...value, rate: 2 }, { ...value, name: '' }, { ...value, flags: [] }, { ...value, none: false }, { ...value, details: { y: 'x' } }]) no(schema, invalid);
  const { name, ...missing } = value; no(schema, missing);
});

test('enum uses JSON structural equality, not identity or key order', () => {
  const s = { ...object({ a: { type: 'integer' }, b: { type: 'array', items: { type: 'boolean' } } }), enum: [{ a: 1, b: [true] }] };
  ok(s, { b: [true], a: 1 }); no(s, { a: 1, b: [false] });
  ok({ type: 'number', enum: [1, 2] }, 1); no({ type: 'number', enum: [1, 2] }, 3);
  no({ type: 'string', enum: [] }, 'x', 'invalid-enum');
});

test('unsupported or ambiguous schemas fail even in unused branches', () => {
  for (const keyword of ['$ref', '$defs', 'anyOf', 'oneOf', 'allOf', 'not', 'pattern', 'format', 'default', 'description', 'nullable', 'if', 'patternProperties', 'unevaluatedProperties']) {
    no({ type: 'string', [keyword]: keyword === '$ref' ? '#' : true }, 'x');
    no(object({ optional: { type: 'string', [keyword]: true } }), {});
  }
  no({}, {}); no(true, {}); no({ type: ['string', 'null'] }, null);
  no({ type: 'array' }, []); no({ type: 'array', items: [{ type: 'string' }] }, []);
  no({ type: 'object' }, {}); no({ type: 'object', additionalProperties: true }, {});
  no({ type: 'object', properties: {}, required: ['x'], additionalProperties: false }, {});
  no(object({ x: { type: 'string' } }, ['x', 'x']), { x: 'a' });
  no({ type: 'integer', minimum: 0, exclusiveMinimum: 1 }, 2);
  no({ type: 'number', minimum: 3, maximum: 2 }, 2);
  no({ type: 'string', minLength: -1 }, 'x');
});

test('bounds and wrong primitive types are enforced', () => {
  for (const [s, good, bad] of [
    [{ type: 'string', minLength: 1, maxLength: 1 }, '😀', 'ab'],
    [{ type: 'number', minimum: -1, maximum: 1 }, -1, 2],
    [{ type: 'integer', exclusiveMinimum: 0, exclusiveMaximum: 2 }, 1, 2],
    [{ type: 'array', items: { type: 'null' }, maxItems: 1 }, [null], [null, null]],
    [{ ...object(), maxProperties: 0 }, {}, { x: 1 }]
  ]) { ok(s, good); no(s, bad); }
  for (const value of [NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '1', null]) no({ type: 'number' }, value);
  for (const value of [undefined, 1n, () => {}, Symbol('x'), new Date(), /x/]) no({ type: 'string' }, value);
});

test('reject prototype pollution, dangerous names and inherited values', () => {
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    const unsafe = JSON.parse(`{"${key}":1}`);
    no(object(), unsafe, 'unsafe-key');
    no({ type: 'object', properties: JSON.parse(`{"${key}":{"type":"string"}}`), additionalProperties: false }, {});
    no({ type: 'string', enum: [unsafe] }, 'x');
  }
  no(object({ x: { type: 'string' } }, ['x']), Object.create({ x: 'inherited' }));
  ok(object({ x: { type: 'string' } }, ['x']), Object.assign(Object.create(null), { x: 'safe' }));
  assert.equal({}.polluted, undefined);
});

test('reject getters, non-enumerable keys, symbols, sparse and decorated arrays', () => {
  let touched = 0;
  const getter = {}; Object.defineProperty(getter, 'x', { enumerable: true, get() { touched++; return 'x'; } });
  no(object({ x: { type: 'string' } }), getter); assert.equal(touched, 0);
  const hidden = {}; Object.defineProperty(hidden, 'x', { value: 1 }); no(object(), hidden);
  const sym = { [Symbol('x')]: 1 }; no(object(), sym);
  const sparse = Array(1); no({ type: 'array', items: { type: 'null' } }, sparse);
  const extra = [null]; extra.evil = 1; no({ type: 'array', items: { type: 'null' } }, extra);
  const badSchema = {}; Object.defineProperty(badSchema, 'type', { enumerable: true, get() { touched++; return 'string'; } });
  no(badSchema, 'x'); assert.equal(touched, 0);
});

test('cycles, oversized structures and hostile proxies fail closed', () => {
  const recursive = {}; recursive.self = recursive; no(object(), recursive, 'recursive-value');
  const schema = object(); schema.properties.self = schema; no(schema, {});
  let deep = null; for (let i = 0; i < 20; i++) deep = [deep]; no({ type: 'null' }, deep);
  no({ type: 'string' }, 'a'.repeat(65537));
  no({ type: 'array', items: { type: 'null' } }, Array(1001).fill(null));
  no(object(), Object.fromEntries(Array.from({ length: 201 }, (_, i) => ['x' + i, i])));
  const hostile = new Proxy({}, { ownKeys() { throw new Error('secret'); } });
  no(object(), hostile, 'invalid-input');
});
