import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import ArticlesPageMount from '../ArticlesPageMount';
import { mountArticlesPage } from '../articlesPage';

jest.mock('../articlesPage', () => ({ mountArticlesPage: jest.fn() }));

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
      undefined,
      []
    );
    const cart = (mountArticlesPage as jest.Mock).mock.calls[0][3];

    // Another language builds the page anew, with what was added.
    act(() =>
      root.render(
        <ArticlesPageMount portalCode="P" apiUrl="https://a.test" locale="nl" />
      )
    );
    expect((mountArticlesPage as jest.Mock).mock.calls[1][3]).toBe(cart);

    act(() => root.unmount());
    expect(unmount).toHaveBeenCalled();
  });
});
