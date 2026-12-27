/**
 * This module lets callers keep track of an ongoing evaluation: Work that
 * may repeat calls {@link runCheck}, and the caller-supplied check may throw
 * to stop it.
 *
 * Evaluation is synchronous, so the active check does not need to be
 * passed around.
 */

type Check = () => void;

let activeCheck: Check | undefined;

export function runCheck(): void {
  if (activeCheck) {
    activeCheck();
  }
}

/**
 * Execute the function with a check. Without one, an already active
 * check continues to apply.
 */
export function withCheck<T>(check: Check | undefined, fn: () => T): T {

  if (!check) {
    return fn();
  }

  const outerCheck = activeCheck;

  activeCheck = check;

  try {
    return fn();
  } finally {
    activeCheck = outerCheck;
  }
}
