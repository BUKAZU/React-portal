import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ArticleExtras, { type Refusal } from '../ArticleExtras';
import { AppContext } from '../../../AppContext';
import { createExtrasView } from '../../../ArticlesPage/extrasView';
import { article } from '../../../../__mocks__/articleFixtures';

jest.mock('../../../ArticlesPage/extrasView', () => ({
  createExtrasView: jest.fn()
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('ArticleExtras', () => {
  it('mounts the plain section and forwards dates and refusals', () => {
    const view = {
      element: document.createElement('section'),
      setStay: jest.fn(),
      refuse: jest.fn(),
      refusePrice: jest.fn(),
      showIncomplete: jest.fn(),
      recheck: jest.fn(),
      dispose: jest.fn()
    };
    (createExtrasView as jest.Mock).mockReturnValue(view);
    const container = document.createElement('div');
    const root = createRoot(container);
    const onChange = jest.fn();
    const articles = [article()];
    const render = (departure: string, refusal: Refusal | null) =>
      act(() =>
        root.render(
          <AppContext.Provider
            value={{
              portalCode: 'P',
              objectCode: 'H',
              locale: 'en',
              apiUrl: 'https://a.test'
            }}
          >
            <ArticleExtras
              articles={[...articles]}
              arrival="2026-07-10"
              departure={departure}
              onChange={onChange}
              refusal={refusal}
            />
          </AppContext.Provider>
        )
      );

    render('2026-07-12', null);
    render('2026-07-13', { by: 'booking', lines: [{ code: 'boat' }] });
    expect(createExtrasView).toHaveBeenCalledTimes(1);
    expect(view.setStay).toHaveBeenLastCalledWith('2026-07-10', '2026-07-13');
    expect(view.refuse).toHaveBeenCalledWith([{ code: 'boat' }]);
    expect(view.refusePrice).not.toHaveBeenCalled();
    render('2026-07-13', { by: 'price', lines: [{ code: 'bike' }] });
    expect(view.refusePrice).toHaveBeenCalledWith([{ code: 'bike' }]);
    render('2026-07-13', { by: 'incomplete' });
    expect(view.showIncomplete).toHaveBeenCalledTimes(1);
    expect(view.recheck).not.toHaveBeenCalled();
    render('2026-07-13', { by: 'clash' });
    expect(view.recheck).toHaveBeenCalledTimes(1);
    expect(container.querySelector('section')).not.toBeNull();
    act(() => root.unmount());
    expect(view.dispose).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith([], []);
  });
});
