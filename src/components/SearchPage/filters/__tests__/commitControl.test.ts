import { commitControl } from '../commitControl';

let input: HTMLInputElement;

beforeEach(() => {
  input = document.createElement('input');
});

describe('commitControl', () => {
  it('reports a value once, also when a blur follows', () => {
    const onCommit = jest.fn();
    commitControl(input, ['change', 'blur'], onCommit).show('');

    input.value = 'pool';
    input.dispatchEvent(new Event('change'));
    input.dispatchEvent(new FocusEvent('blur'));

    expect(onCommit.mock.calls).toEqual([['pool']]);
  });

  it('does not report again when the report itself causes a blur', () => {
    const onCommit = jest.fn(() => {
      input.dispatchEvent(new FocusEvent('blur'));
    });
    const { commit } = commitControl(input, ['blur'], onCommit);

    input.value = 'pool';
    commit();

    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it('keeps what is being entered until the props bring a new value', () => {
    const { show } = commitControl(input, ['blur'], jest.fn());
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
    commitControl(input, ['blur'], onCommit).show('many');

    input.dispatchEvent(new FocusEvent('blur'));

    expect(input.value).toBe('');
    expect(onCommit).not.toHaveBeenCalled();
  });
});
