import { reportError } from '../../../_lib/sentry';
import { mountReviewsPage, type ReviewsPageProps } from '../mountReviewsPage';
import { loadReviewsHouse, type LoadReviewsResult } from '../ReviewsPage';
import type { Review } from '../SingleReview';

let mockLanguage = 'en';
jest.mock('../../../intl', () => ({
  t: (id: string) => `${mockLanguage}:${id}`
}));
jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));
jest.mock('../ReviewsPage', () => ({ loadReviewsHouse: jest.fn() }));

const load = jest.mocked(loadReviewsHouse);

const config: ReviewsPageProps['config'] = {
  portalCode: 'PORTAL1',
  objectCode: 'HOUSE1',
  apiUrl: 'https://api.example.com',
  locale: 'en'
};

function review(name: string, score = 8): Review {
  return {
    id: '',
    name,
    review: `Review of ${name}`,
    score,
    createdAt: '2024-01-15',
    sourceName: '',
    reviewResponses: [],
    reviewCriteria: [{ id: 0, name: 'Cleanliness', score }]
  };
}

function answer(
  reviews: Review[],
  next: { cursor: string | null } | null = null
): LoadReviewsResult {
  return {
    house: {
      id: '',
      name: 'Chalet',
      rating: 8.5,
      scoreAmount: 42,
      reviews
    },
    pageInfo: {
      start_cursor: null,
      end_cursor: next?.cursor ?? null,
      has_next_page: next !== null,
      has_previous_page: false
    }
  };
}

const firstPage = () => answer([review('Alice')], { cursor: 'cursor2' });

/** A request that is answered when the test says so. */
function pending() {
  let resolve!: (result: LoadReviewsResult) => void;
  let reject!: (reason: unknown) => void;
  load.mockReturnValueOnce(
    new Promise<LoadReviewsResult>((onResult, onError) => {
      resolve = onResult;
      reject = onError;
    })
  );
  return { resolve, reject };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

let container: HTMLElement;

const moreButton = () =>
  container.querySelector<HTMLButtonElement>('.bu_load_more');
const spinner = () => container.querySelector('svg');
const names = () =>
  Array.from(
    container.querySelectorAll('.bu_review_summary__name'),
    (node) => node.textContent
  );
const error = () => container.querySelector('.bukazu-error-message');

async function mount() {
  const view = mountReviewsPage(container, { config });
  await settle();
  return view;
}

beforeEach(() => {
  mockLanguage = 'en';
  load.mockReset();
  jest.mocked(reportError).mockClear();
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => container.remove());

describe('mountReviewsPage', () => {
  it('shows the reviews of the accommodation once they are in', async () => {
    const request = pending();
    await mount();
    expect(spinner()).not.toBeNull();
    expect(load).toHaveBeenCalledWith({
      portalCode: 'PORTAL1',
      objectCode: 'HOUSE1',
      apiUrl: 'https://api.example.com',
      after: undefined
    });

    request.resolve(answer([review('Alice'), review('Bob')]));
    await settle();

    expect(spinner()).toBeNull();
    expect(names()).toEqual(['Alice', 'Bob']);
    expect(container.textContent).toContain('42 en:reviews · Chalet');
    expect(container.querySelector('.bu_reviews__note a')!.textContent).toBe(
      'en:reviews_note_link'
    );
    expect(moreButton()).toBeNull();
  });

  it('adds the next reviews and leaves those that are there alone', async () => {
    load.mockResolvedValueOnce(firstPage());
    await mount();
    const card = container.querySelector('.bu_single_review');
    const average = () =>
      container.querySelector('.bu-criteria-average-value')!.textContent;
    expect(average()).toBe('8');

    load.mockResolvedValueOnce(
      answer([review('Bob', 9)], { cursor: 'cursor3' })
    );
    moreButton()!.click();
    await settle();

    expect(load.mock.lastCall![0].after).toBe('cursor2');
    expect(names()).toEqual(['Alice', 'Bob']);
    expect(container.querySelector('.bu_single_review')).toBe(card);
    expect(average()).toBe('8.5');

    load.mockResolvedValueOnce(answer([review('Carol')]));
    moreButton()!.click();
    await settle();

    expect(load.mock.lastCall![0].after).toBe('cursor3');
    expect(names()).toEqual(['Alice', 'Bob', 'Carol']);
    expect(moreButton()).toBeNull();
  });

  it('keeps the focus on the button and asks once while more load', async () => {
    load.mockResolvedValueOnce(firstPage());
    await mount();
    const button = moreButton()!;
    const request = pending();
    button.focus();
    button.click();
    button.click();

    expect(load).toHaveBeenCalledTimes(2);
    expect(spinner()).not.toBeNull();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(button);

    request.resolve(answer([review('Bob')], { cursor: 'cursor3' }));
    await settle();

    expect(spinner()).toBeNull();
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('has no button when the next page comes without a cursor', async () => {
    load.mockResolvedValueOnce(answer([review('Alice')], { cursor: null }));
    await mount();
    expect(names()).toEqual(['Alice']);
    expect(moreButton()).toBeNull();
  });

  it('moves the focus to the first new review when the button goes', async () => {
    load.mockResolvedValueOnce(firstPage());
    await mount();
    load.mockResolvedValueOnce(answer([review('Bob'), review('Carol')]));
    moreButton()!.focus();
    moreButton()!.click();
    await settle();

    expect(moreButton()).toBeNull();
    expect(document.activeElement).toBe(
      container.querySelectorAll('.bu_single_review')[1]
    );
  });

  it('has nothing to focus when the last page is empty', async () => {
    load.mockResolvedValueOnce(firstPage());
    await mount();
    load.mockResolvedValueOnce(answer([]));
    moreButton()!.focus();
    moreButton()!.click();
    await settle();

    expect(names()).toEqual(['Alice']);
    expect(moreButton()).toBeNull();
  });

  it.each([new Error('offline'), 'offline'])(
    'shows and reports an error when the first reviews fail with %p',
    async (reason) => {
      load.mockRejectedValueOnce(reason);
      await mount();

      expect(error()!.textContent).toBe(
        'en:something_went_wrong_please_try_again'
      );
      expect(container.children).toHaveLength(1);
      expect(reportError).toHaveBeenCalledTimes(1);
      expect(reportError).toHaveBeenCalledWith(new Error('offline'));
    }
  );

  it('keeps the reviews when the next ones fail, to try again', async () => {
    load.mockResolvedValueOnce(firstPage());
    const view = await mount();
    load.mockRejectedValueOnce(new Error('offline'));
    moreButton()!.click();
    await settle();

    expect(names()).toEqual(['Alice']);
    expect(spinner()).toBeNull();
    expect(reportError).toHaveBeenCalledTimes(1);

    mockLanguage = 'nl';
    view.update({ config: { ...config, locale: 'nl' } });
    expect(error()!.textContent).toBe(
      'nl:something_went_wrong_please_try_again'
    );
    expect(load).toHaveBeenCalledTimes(2);

    load.mockResolvedValueOnce(answer([review('Bob')]));
    moreButton()!.click();
    expect(error()).toBeNull();
    await settle();

    expect(load.mock.lastCall![0].after).toBe('cursor2');
    expect(names()).toEqual(['Alice', 'Bob']);
  });

  it('shows and reports an error for reviews it cannot draw', async () => {
    const broken = { ...review('Alice'), reviewCriteria: null };
    load.mockResolvedValueOnce(answer([broken as unknown as Review]));
    await mount();

    expect(error()).not.toBeNull();
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('translates the texts without asking for the reviews again', async () => {
    load.mockResolvedValueOnce(firstPage());
    const view = await mount();
    const button = moreButton()!;
    button.focus();

    mockLanguage = 'nl';
    view.update({ config: { ...config, locale: 'nl' } });

    expect(load).toHaveBeenCalledTimes(1);
    expect(names()).toEqual(['Alice']);
    expect(container.textContent).not.toContain('en:');
    expect(button.textContent).toBe('nl:load_more_reviews');
    expect(document.activeElement).toBe(button);

    load.mockResolvedValueOnce(answer([review('Bob')]));
    button.click();
    await settle();
    expect(names()).toEqual(['Alice', 'Bob']);
  });

  it('leaves the page alone when nothing changed', async () => {
    load.mockResolvedValueOnce(firstPage());
    const view = await mount();
    const page = container.firstChild;

    view.update({ config: { ...config } });

    expect(container.firstChild).toBe(page);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries a failed request again in another language', async () => {
    load.mockRejectedValueOnce(new Error('offline'));
    const view = await mount();
    load.mockResolvedValueOnce(firstPage());
    view.update({ config: { ...config, locale: 'nl' } });
    await settle();

    expect(error()).toBeNull();
    expect(names()).toEqual(['Alice']);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it.each(['success', 'failure'])(
    'ignores a late %s for the previous accommodation',
    async (outcome) => {
      load.mockResolvedValueOnce(firstPage());
      const view = await mount();
      const late = pending();
      moreButton()!.click();

      load.mockResolvedValueOnce(answer([review('Zoe')], { cursor: 'z' }));
      view.update({ config: { ...config, objectCode: 'HOUSE2' } });
      if (outcome === 'success') late.resolve(answer([review('Bob')]));
      else late.reject(new Error('late'));
      await settle();

      expect(load.mock.lastCall![0].objectCode).toBe('HOUSE2');
      expect(names()).toEqual(['Zoe']);
      expect(spinner()).toBeNull();
      expect(moreButton()!.hasAttribute('aria-disabled')).toBe(false);
    }
  );

  it('ignores an answer after it was destroyed', async () => {
    const request = pending();
    const view = await mount();
    view.destroy();
    request.resolve(firstPage());
    await settle();

    expect(container.innerHTML).toBe('');
  });
});
