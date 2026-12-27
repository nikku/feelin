import { isArray, isNil } from './types.js';

import { isRange } from './range.js';

import { runCheck } from './check.js';

/**
 * This module is the single place in the code base that deals with FEEL
 * <function> values.
 *
 * A {@link FeelFunction} is pure data (its wrapped implementation and the
 * names of its parameters) plus the {@link FeelFunction#invoke} behavior
 * that binds positional or named arguments to those parameters. Coercion of
 * arbitrary values into functions — including the range-as-membership-test
 * shortcut — is centralized in {@link wrapFunction}, and the parameter names
 * of a plain JS function are recovered through {@link parseParameterNames}.
 */

/**
 * Signal returned in place of a result when a function invocation fails.
 *
 * It carries the {@link InvocationFailure#warning} type to emit plus the
 * message template and interpolation values; the interpreter surfaces it
 * as the corresponding warning and evaluates the invocation to `null`, so
 * the signal never leaks into an enclosing expression.
 *
 * Two flavors exist: a structural {@link parameterMismatch} (wrong
 * parameter count or names, raised by {@link FeelFunction#invoke}) and a
 * semantic {@link invalidArguments} (well-typed but unusable input, raised
 * by a builtin body).
 */
export class InvocationFailure {
  constructor(
    readonly warning: string,
    readonly template: string,
    readonly values: Record<string, unknown> = {}
  ) {}
}

/**
 * Create an {@link InvocationFailure} for a builtin to return when it
 * rejects otherwise well-typed input.
 */
export function invalidArguments(
    template: string,
    values: Record<string, unknown> = {}
) {
  return new InvocationFailure('INVALID_ARGUMENTS', template, values);
}

/**
 * Create an {@link InvocationFailure} for an invocation whose arguments do
 * not match the target's parameters (wrong count or unknown names).
 */
export function parameterMismatch(target: unknown, params: unknown) {
  return new InvocationFailure(
    'FUNCTION_INVOCATION_FAILURE',
    'Cannot invoke {target} with parameters {params}',
    { target, params }
  );
}

/**
 * Whether the value is an {@link InvocationFailure} signal.
 */
export function isInvocationFailure(value: unknown): value is InvocationFailure {
  return value instanceof InvocationFailure;
}


export class FeelFunction {

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fn: (...args) => any;
  parameterNames: string[];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(fn: (...args) => any, parameterNames: string[]) {

    this.fn = fn;
    this.parameterNames = parameterNames;

    // the wrapped implementation is an internal detail; keep it
    // non-enumerable so serialization and structural comparison rely on
    // the public parameter names rather than the opaque closure
    Object.defineProperty(this, 'fn', { enumerable: false });
  }

  invoke(contextOrArgs) {

    let params;

    if (isArray(contextOrArgs)) {
      params = contextOrArgs;

      // reject
      if (params.length > this.parameterNames.length) {

        const lastParam = this.parameterNames[this.parameterNames.length - 1];

        // strictly check for parameter count provided
        // for non var-args functions
        if (!lastParam || !lastParam.startsWith('...')) {
          return parameterMismatch(this, contextOrArgs);
        }
      }
    } else {

      // strictly check for required parameter names,
      // and fail on wrong parameter name
      for (const key of Object.keys(contextOrArgs)) {
        if (!this.parameterNames.includes(key) && !this.parameterNames.includes(`...${key}`)) {
          return parameterMismatch(this, contextOrArgs);
        }
      }

      params = [];

      for (let name of this.parameterNames) {

        if (name.startsWith('...')) {
          name = name.slice(3);

          const value = getNamedArg(contextOrArgs, name);

          if (isNil(value)) {
            continue;
          }

          // ensure that single arg provided for var args named
          // parameter is wrapped in a list
          if (isArray(value)) {
            for (const v of value) {
              params.push(v);
            }
          } else {
            params.push(value);
          }

          continue;
        }

        params.push(getNamedArg(contextOrArgs, name));
      }
    }

    runCheck();

    return this.fn.call(null, ...params);
  }
}

/**
 * Get a named argument; inherited properties (i.e. `__proto__`)
 * must not be bound to an omitted parameter.
 */
function getNamedArg(namedArgs, name) {
  return Object.hasOwn(namedArgs, name) ? namedArgs[name] : undefined;
}

/**
 * Whether the value is a FEEL <function>.
 */
export function isFunction(obj) : obj is FeelFunction {
  return obj instanceof FeelFunction;
}

/**
 * Recover the parameter names of a plain JS function, either from an
 * explicit `$args` annotation or by parsing its source.
 */
export function parseParameterNames(fn) {

  if (Array.isArray(fn.$args)) {
    return fn.$args;
  }

  const code = fn.toString();

  const match = /^(?:[^(]*\s*)?\(([^)]+)?\)/.exec(code);

  if (!match) {
    throw new Error('failed to parse params: ' + code);
  }

  const [ _, params ] = match;

  if (!params) {
    return [];
  }

  return params.split(',').map(p => p.trim());
}

/**
 * Coerce a value into a {@link FeelFunction}.
 *
 * Passes through existing functions, turns a {@link FeelRange} into a
 * membership test and wraps a plain JS function (recovering its parameter
 * names when not given). Returns `null` for anything that cannot be
 * invoked.
 *
 * @param {Function} fn
 * @param {string[]} [parameterNames]
 *
 * @return {FeelFunction}
 */
export function wrapFunction(fn, parameterNames = null) {

  if (!fn) {
    return null;
  }

  if (fn instanceof FeelFunction) {
    return fn;
  }

  if (isRange(fn)) {
    return new FeelFunction((value) => fn.includes(value), [ 'value' ]);
  }

  if (typeof fn !== 'function') {
    return null;
  }

  return new FeelFunction(fn, parameterNames || parseParameterNames(fn));
}
