import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import ArticlesPageMount from '../ArticlesPageMount';
import { mountArticlesPage } from '../articlesPage';
import { reportError } from '../../../_lib/sentry';

jest.mock('../articlesPage', () => ({ mountArticlesPage: jest.fn() }));

jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('ArticlesPageMount', () => {
  it('mounts the plain page and cleans up', () => {
    const unmount = jest.fn();
    (mountArticlesPage as jest.Mock).mockReturnValue(unmount);
    const root = createRoot(document.createElement('div'));

    act(() =>
      root.render(
        <ArticlesPageMount portalCode="P" apiUrl="https://a.test" locale="en" />
      )
    );
    expect(mountArticlesPage).toHaveBeenCalledWith(
      expect.any(HTMLDivElement),
      {
        portalCode: 'P',
        apiUrl: 'https://a.test',
        locale: 'en'
      },
      undefined
    );

    act(() => root.unmount());
    expect(unmount).toHaveBeenCalled();
  });

  it('shows a crash, and tries again in another language', () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const error = new Error('broken page');
    (mountArticlesPage as jest.Mock)
      .mockReturnValue(jest.fn())
      .mockImplementationOnce(() => {
        throw error;
      });
    const container = document.createElement('div');
    const root = createRoot(container);
    const render = (locale: string) =>
      act(() =>
        root.render(
          <ArticlesPageMount
            portalCode="P"
            apiUrl="https://a.test"
            locale={locale}
          />
        )
      );

    render('en');
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();
    expect(reportError).toHaveBeenCalledWith(error);

    render('nl');
    expect(container.querySelector('.bukazu-error-message')).toBeNull();
    act(() => root.unmount());
    consoleError.mockRestore();
  });
});
