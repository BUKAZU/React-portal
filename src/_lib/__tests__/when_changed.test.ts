import { whenChanged } from '../when_changed';

describe('whenChanged', () => {
  it('runs the first time and after a change only', () => {
    const run = jest.fn();
    const watch = whenChanged();
    const house = {};

    watch([house, 1], run);
    watch([house, 1], run);
    expect(run).toHaveBeenCalledTimes(1);
    watch([{}, 1], run);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('takes NaN for the same value', () => {
    const run = jest.fn();
    const watch = whenChanged();
    watch([NaN], run);
    watch([NaN], run);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
