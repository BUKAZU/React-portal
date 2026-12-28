import { article } from '../../../../__mocks__/articleFixtures';
import {
  createExtrasMemory,
  createExtrasView
} from '../../../ArticlesPage/extrasView';
import {
  mountArticleExtras,
  type ArticleExtrasProps
} from '../articleExtrasView';

jest.mock('../../../ArticlesPage/extrasView', () => ({
  ...jest.requireActual('../../../ArticlesPage/extrasView'),
  createExtrasView: jest.fn()
}));
const mockCreate = createExtrasView as jest.Mock;

const createView = () => ({
  element: document.createElement('section'),
  setArticles: jest.fn(),
  setStay: jest.fn(),
  refuse: jest.fn(),
  refusePrice: jest.fn(),
  showIncomplete: jest.fn(),
  recheck: jest.fn(),
  dispose: jest.fn()
});

function setup(patch: Partial<ArticleExtrasProps> = {}) {
  const view = createView();
  mockCreate.mockReset().mockReturnValue(view);
  const container = document.createElement('div');
  const props: ArticleExtrasProps = {
    articles: [article()],
    config: { apiUrl: 'https://a.test', locale: 'en', portalCode: 'P' },
    objectCode: 'H',
    arrival: '2026-07-10',
    departure: '2026-07-12',
    currency: undefined,
    onChange: jest.fn(),
    ...patch
  };
  const section = mountArticleExtras(container, props);
  return { view, container, props, section };
}

describe('mountArticleExtras', () => {
  it('keeps the section while the dates change', () => {
    const { view, container, props, section } = setup();
    expect(container.querySelector('section')).toBe(view.element);
    expect(view.setStay).toHaveBeenCalledWith('2026-07-10', '2026-07-12');

    // The house comes with new article objects for every stay.
    section.update({
      ...props,
      articles: [article()],
      departure: '2026-07-13'
    });
    section.update({
      ...props,
      articles: [article()],
      departure: '2026-07-13'
    });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(view.setStay).toHaveBeenCalledTimes(2);
    expect(view.setStay).toHaveBeenLastCalledWith('2026-07-10', '2026-07-13');
  });

  it('reports what was added to the latest callback', () => {
    const { props, section } = setup();
    const onChange = jest.fn();
    section.update({ ...props, onChange });
    mockCreate.mock.calls[0][0].onChange([{ code: 'boat' }], ['bike']);

    expect(onChange).toHaveBeenCalledWith([{ code: 'boat' }], ['bike']);
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('starts anew for other articles, without what was added', () => {
    const { view, container, props, section } = setup();
    const next = createView();
    mockCreate.mockReturnValue(next);
    section.update({ ...props, articles: [article({ code: 'other' })] });

    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(props.onChange).toHaveBeenCalledWith([], []);
    expect(container.querySelector('section')).toBe(next.element);
    expect(next.setStay).toHaveBeenCalledTimes(1);
  });

  it('forgets what was added only when the offer of this form changes', () => {
    const memory = createExtrasMemory();
    memory.picks.set('boat', []);
    const { props, section } = setup({ memory });
    expect(memory.picks.size).toBe(1);

    section.update({ ...props, articles: [article({ code: 'other' })] });
    expect(memory.picks.size).toBe(0);
  });

  it('takes other texts and another order without starting anew', () => {
    const bike = article({ code: 'bike' });
    const { view, props, section } = setup({
      articles: [article(), bike]
    });
    const renamed = [bike, article({ name: 'Boot' })];
    section.update({ ...props, articles: renamed });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(view.setArticles).toHaveBeenLastCalledWith(renamed);
  });

  it('passes each refusal on', () => {
    const { view, section } = setup();
    const lines = [{ code: 'boat' }];
    section.refuse({ by: 'booking', lines });
    expect(view.refuse).toHaveBeenCalledWith(lines);
    expect(view.refusePrice).not.toHaveBeenCalled();
    section.refuse({ by: 'price', lines });
    expect(view.refusePrice).toHaveBeenCalledWith(lines);
    section.refuse({ by: 'incomplete' });
    expect(view.showIncomplete).toHaveBeenCalledTimes(1);
    expect(view.recheck).not.toHaveBeenCalled();
    section.refuse({ by: 'clash' });
    expect(view.recheck).toHaveBeenCalledTimes(1);
  });

  it('is empty without articles', () => {
    const { container, props, section } = setup({ articles: [] });
    expect(container.childElementCount).toBe(0);
    expect(mockCreate).not.toHaveBeenCalled();
    (['booking', 'price', 'incomplete', 'clash'] as const).forEach((by) =>
      expect(() => section.refuse({ by, lines: [] })).not.toThrow()
    );
    section.destroy();
    expect(props.onChange).not.toHaveBeenCalled();
  });

  it('cleans up', () => {
    const { view, container, section } = setup();
    section.destroy();
    expect(view.dispose).toHaveBeenCalledTimes(1);
    expect(container.childElementCount).toBe(0);
  });
});
