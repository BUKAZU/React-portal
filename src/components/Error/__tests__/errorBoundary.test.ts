import { reportError } from '../../../_lib/sentry';
import { withErrorBoundary } from '../errorBoundary';

jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));

interface Props {
  code: string;
  text: string;
}

const update = jest.fn();
const destroy = jest.fn();
const mount = jest.fn();
const guarded = withErrorBoundary<Props>(mount, ({ code }) => code);

let container: HTMLElement;
const crashed = () => container.querySelector('.bukazu-error-message');

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  container = document.createElement('div');
  mount.mockImplementation((node: HTMLElement, { text }: Props) => {
    node.append(text);
    return { update, destroy };
  });
});

afterEach(() => jest.restoreAllMocks());

describe('withErrorBoundary', () => {
  it('passes everything on to a view that works', () => {
    const view = guarded(container, { code: 'A', text: 'one' });
    expect(container.textContent).toBe('one');

    view.update({ code: 'B', text: 'two' });
    expect(update).toHaveBeenCalledWith({ code: 'B', text: 'two' });
    expect(mount).toHaveBeenCalledTimes(1);

    view.destroy();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('shows and reports a crash while mounting, without what was drawn', () => {
    const error = new Error('x is undefined');
    mount.mockImplementation((node: HTMLElement) => {
      node.append('half a page');
      throw error;
    });
    const view = guarded(container, { code: 'A', text: 'one' });

    expect(crashed()).not.toBeNull();
    expect(container.textContent).not.toContain('half a page');
    expect(container.textContent).not.toContain('x is undefined');
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(error);

    view.destroy();
    expect(container.childNodes).toHaveLength(0);
  });

  it('takes away a view that crashes on new props', () => {
    const view = guarded(container, { code: 'A', text: 'one' });
    const error = new Error('broken update');
    update.mockImplementation(() => {
      throw error;
    });
    view.update({ code: 'A', text: 'two' });

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(crashed()).not.toBeNull();
    expect(container.textContent).not.toContain('one');
    expect(reportError).toHaveBeenCalledWith(error);
  });

  it('tries again only when the reset key changes', () => {
    const view = guarded(container, { code: 'A', text: 'one' });
    update.mockImplementation(() => {
      throw new Error('broken update');
    });
    // The new key caused this crash, so it is no reason to try again.
    view.update({ code: 'B', text: 'two' });
    view.update({ code: 'B', text: 'three' });
    expect(mount).toHaveBeenCalledTimes(1);
    expect(crashed()).not.toBeNull();

    view.update({ code: 'C', text: 'four' });
    expect(mount).toHaveBeenCalledTimes(2);
    expect(crashed()).toBeNull();
    expect(container.textContent).toBe('four');
  });

  it('empties the container when the view fails to clean up', () => {
    destroy.mockImplementation(() => {
      throw new Error('broken destroy');
    });
    const view = guarded(container, { code: 'A', text: 'one' });

    expect(() => view.destroy()).not.toThrow();
    expect(container.childNodes).toHaveLength(0);
    expect(console.error).toHaveBeenCalled();
  });
});
