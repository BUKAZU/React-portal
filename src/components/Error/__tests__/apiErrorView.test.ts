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
