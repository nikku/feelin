import { normalizeContextKey } from 'lezer-feel';

import { getType } from './types.js';


export function notImplemented(thing) {
  return new Error(`not implemented: ${thing}`);
}

export function isNotImplemented(err) {
  return /^not implemented/.test(err.message);
}

/**
 * Set a context entry. Treats `__proto__` as plain data rather
 * than invoking the prototype setter, which would make `context`
 * inherit from `value`.
 *
 * @param {Record<string, any>} context
 * @param {string} key
 * @param {any} value
 */
export function setEntry(context, key, value) {

  if (key === '__proto__') {
    Object.defineProperty(context, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true
    });
  } else {
    context[key] = value;
  }
}

/**
 * Whether `context` exposes `name` to FEEL: an own property, or a
 * prototype getter (read-only view).
 *
 * @param {Record<string, any>} context
 * @param {string} name
 *
 * @return {boolean}
 */
export function has(context, name) {

  if (Object.hasOwn(context, name)) {
    return true;
  }

  // walk the prototype chain, stopping before `Object.prototype`
  // (its `__proto__` accessor must not become visible)
  for (let proto = Object.getPrototypeOf(context); proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);

    if (descriptor) {
      return typeof descriptor.get === 'function';
    }
  }

  return false;
}

/**
 * A context entry computed on first read.
 */
export class LazyValue<T> {
  private computed = false;
  private value: T;

  constructor(private compute: () => T) {}

  get(): T {
    if (!this.computed) {
      this.value = this.compute();
      this.computed = true;
    }

    return this.value;
  }
}

function resolve(value) {
  return value instanceof LazyValue ? value.get() : value;
}

/**
 * Returns a name from context or undefined if it does not exist.
 *
 * @param {string} name
 * @param {Record<string, any>} context
 *
 * @return {any|undefined}
 */
const NON_CONTEXT_TYPES = new Set([ 'nil', 'boolean', 'number', 'string' ]);

export function getFromContext(name, context) {

  if (NON_CONTEXT_TYPES.has(getType(context))) {
    return undefined;
  }

  // fast path: exact own entry, no normalization needed
  if (has(context, name)) {
    return resolve(context[name]);
  }

  const normalizedName = normalizeContextKey(name);

  if (has(context, normalizedName)) {
    return resolve(context[normalizedName]);
  }

  const entry = Object.entries(context).find(
    ([ key ]) => normalizedName === normalizeContextKey(key)
  );

  if (entry) {
    return resolve(entry[1]);
  }

  return undefined;
}


export function parseString(str: string) {

  if (str.startsWith('"')) {
    str = str.slice(1);
  }

  if (str.endsWith('"')) {
    str = str.slice(0, -1);
  }

  return str.replace(/(\\")|(\\\\)|(\\n)|(\\r)|(\\t)|(\\u[a-fA-F0-9]{5,6})|((?:\\u[a-fA-F0-9]{1,4})+)/ig, function(substring: string, ...groups: any[]) {

    const [
      quotes,
      backslash,
      newline,
      carriageReturn,
      tab,
      codePoint,
      charCodes
    ] = groups;

    if (quotes) {
      return '"';
    }

    if (newline) {
      return '\n';
    }

    if (carriageReturn) {
      return '\r';
    }

    if (tab) {
      return '\t';
    }

    if (backslash) {
      return '\\';
    }

    const escapePattern = /\\u([a-fA-F0-9]+)/ig;

    if (codePoint) {
      const codePointMatch = escapePattern.exec(codePoint);

      return String.fromCodePoint(parseInt(codePointMatch[1], 16));
    }

    if (charCodes) {
      const chars = [];

      let charCodeMatch;

      while ((charCodeMatch = escapePattern.exec(substring)) !== null) {
        chars.push(parseInt(charCodeMatch[1], 16));
      }

      return String.fromCharCode(...chars);
    }

    throw new Error('illegal match');
  });
}
