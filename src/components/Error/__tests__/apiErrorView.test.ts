import { reportError } from '../../../_lib/sentry';
import {
  createApiError,
  createCrashError,
  mountApiError
} from '../apiErrorView';

jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

describe('createApiError', () => {
  it('lists the messages as text and reports the error once', () => {
    const error = Object.assign(new Error('First'), {
      messages: ['First', '<b>Second</b>']
    });
    createApiError(error);
    const node = createApiError(error);

    expect(node.className).toBe('bukazu-error-message');
    expect(node.querySelector('h2')!.textContent).not.toBe('');
    expect(
      Array.from(node.querySelectorAll('li'), (item) => item.textContent)
    ).toEqual(['First', '<b>Second</b>']);
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(new Error('First\n<b>Second</b>'));
  });
});

describe('createCrashError', () => {
  it('reports the error without showing its message', () => {
    const error = new Error('x is undefined');
    const node = createCrashError(error);

    expect(reportError).toHaveBeenCalledWith(error);
    expect(node.className).toBe('bukazu-error-message');
    expect(node.querySelector('h2')!.textContent).not.toBe('');
    expect(node.textContent).not.toContain('x is undefined');
  });
});

describe('mountApiError', () => {
  it('shows the error and replaces it only by another one', () => {
    const container = document.createElement('div');
    const error = new Error('Offline');
    const view = mountApiError(container, { error });
    const shown = container.firstChild;
    expect(container.querySelector('li')!.textContent).toBe('Offline');

    view.update({ error });
    expect(container.firstChild).toBe(shown);

    view.update({ error: new Error('Gone') });
    expect(container.childNodes).toHaveLength(1);
    expect(container.querySelector('li')!.textContent).toBe('Gone');

    view.destroy();
    expect(container.childNodes).toHaveLength(0);
  });
});
