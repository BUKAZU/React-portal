/**
 * Gives a function that runs its second argument the first time, and after
 * that only when one of the values differs from the last call.
 */
export function whenChanged(): (values: unknown[], run: () => void) => void {
  let last: unknown[] | null = null;

  return (values, run) => {
    const same =
      last !== null &&
      values.every((value, index) => Object.is(value, last![index]));
    last = values;
    if (!same) run();
  };
}
