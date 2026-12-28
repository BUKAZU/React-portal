import { commitControl } from '../commitControl';

let input: HTMLInputElement;

/** Leaving a control is handled a moment later. */
const settle = () => Promise.resolve();

beforeEach(() => {
  input = document.createElement('input');
  document.body.append(input);
  input.focus();
});

afterEach(() => {
  input.remove();
});

describe('commitControl', () => {
  it('reports a value once, also when a blur follows', async () => {
    const onCommit = jest.fn();
    const { commit } = commitControl(input, onCommit);

    input.value = 'pool';
    commit();
    input.blur();
    await settle();

    expect(onCommit.mock.calls).toEqual([['pool']]);
  });

  it('reports the value when the visitor leaves the control', async () => {
    const onCommit = jest.fn();
    commitControl(input, onCommit);

    input.value = 'pool';
    input.blur();
    await settle();

    expect(onCommit.mock.calls).toEqual([['pool']]);
  });

  it('does not report a draft when the control is removed', async () => {
    const onCommit = jest.fn();
    commitControl(input, onCommit);

    input.value = 'poo';
    // Chrome sends this blur just before the control is gone.
    input.dispatchEvent(new FocusEvent('blur'));
    input.remove();
    await settle();

    expect(onCommit).not.toHaveBeenCalled();
  });

  it('does not report an invalid value', () => {
    const onCommit = jest.fn();
    input.type = 'number';
    input.min = '0';
    const { commit } = commitControl(input, onCommit);

    ['-3', '2.5'].forEach((value) => {
      input.value = value;
      commit();
    });
    expect(onCommit).not.toHaveBeenCalled();

    input.value = '3';
    commit();
    expect(onCommit).toHaveBeenCalledWith('3');
  });

  it('keeps what is being entered until the props bring a new value', () => {
    const { show } = commitControl(input, jest.fn());
    show('a');
    input.value = 'draft';

    show('a');
    expect(input.value).toBe('draft');

    show('b');
    expect(input.value).toBe('b');
  });

  it('does not report the loss of a value the control does not accept', () => {
    const onCommit = jest.fn();
    input.type = 'number';
    const { commit, show } = commitControl(input, onCommit);
    show('many');

    commit();

    expect(input.value).toBe('');
    expect(onCommit).not.toHaveBeenCalled();
  });
});
