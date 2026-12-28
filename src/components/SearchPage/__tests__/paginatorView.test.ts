import {
  buildPageRange,
  mountPaginator,
  type PaginatorProps
} from '../paginatorView';

let container: HTMLDivElement;

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
  jest.clearAllMocks();
});

const defaultProps = {
  onPageChange: jest.fn(),
  totalCount: 0,
  activePage: 0,
  limit: 10
};

function renderPaginator(props: Partial<PaginatorProps> = {}) {
  return mountPaginator(container, { ...defaultProps, ...props });
}

function pageButton(text: string): HTMLButtonElement {
  return Array.from(
    container.querySelectorAll<HTMLButtonElement>('[data-page-button]')
  ).find((button) => button.textContent === text)!;
}

describe('buildPageRange', () => {
  it('returns all pages when pageCount <= 7', () => {
    expect(buildPageRange(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(buildPageRange(0, 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('returns first page, ellipsis, range near end when activePage is near end', () => {
    const result = buildPageRange(9, 12);
    expect(result[0]).toBe(0);
    expect(result).toContain('...');
    expect(result[result.length - 1]).toBe(11);
  });

  it('returns first page, range, ellipsis, last page when activePage is near start', () => {
    const result = buildPageRange(1, 12);
    expect(result[0]).toBe(0);
    expect(result).toContain('...');
    expect(result[result.length - 1]).toBe(11);
  });

  it('includes ellipsis on both sides when activePage is in the middle', () => {
    const result = buildPageRange(6, 15);
    expect(result[0]).toBe(0);
    expect(result[result.length - 1]).toBe(14);
    const ellipsisCount = result.filter((p) => p === '...').length;
    expect(ellipsisCount).toBe(2);
  });
});

describe('mountPaginator', () => {
  it('renders the total count it was given', () => {
    renderPaginator({ totalCount: 25 });

    expect(container.textContent).toContain('25');
  });

  it('does not render pagination when there is only a single page', () => {
    renderPaginator({ totalCount: 5, limit: 10 });

    expect(container.querySelector('.bu-pagination')).toBeNull();
  });

  it('does not render pagination when limit is zero', () => {
    renderPaginator({ totalCount: 30, limit: 0 });

    expect(container.querySelector('.bu-pagination')).toBeNull();
    expect(container.textContent).not.toContain('Infinity');
  });

  it('does not render pagination when there are no results', () => {
    renderPaginator({ totalCount: 0 });

    expect(container.querySelector('.bu-pagination')).toBeNull();
  });

  it('renders pagination buttons', () => {
    renderPaginator({ totalCount: 30 });

    const buttons = container.querySelectorAll('.bu-pagination button');
    expect(buttons.length).toBeGreaterThan(2); // prev + pages + next
  });

  it('disables previous button on first page', () => {
    renderPaginator({ totalCount: 30, activePage: 0 });

    const prevBtn = container.querySelector<HTMLButtonElement>(
      '.bu-pagination li:first-child button'
    );
    expect(prevBtn?.disabled).toBe(true);
  });

  it('disables next button on last page', () => {
    // 30 results / 10 per page = 3 pages (0, 1, 2). Last page = 2.
    renderPaginator({ totalCount: 30, activePage: 2 });

    const nextBtn = container.querySelector<HTMLButtonElement>(
      '.bu-pagination li:last-child button'
    );
    expect(nextBtn?.disabled).toBe(true);
  });

  it('calls onPageChange with the correct page when a page button is clicked', () => {
    const onPageChange = jest.fn();
    renderPaginator({ totalCount: 30, activePage: 0, onPageChange });

    // Click on page "2" button (index 1 in page buttons, skipping prev)
    const pageButtons =
      container.querySelectorAll<HTMLButtonElement>('[data-page-button]');
    pageButtons[1].click(); // page index 1 → page 2

    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('calls onPageChange with activePage + 1 when next is clicked', () => {
    const onPageChange = jest.fn();
    renderPaginator({ totalCount: 30, activePage: 0, onPageChange });

    const nextBtn = container.querySelector<HTMLButtonElement>(
      '.bu-pagination li:last-child button'
    );
    nextBtn!.click();

    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('marks the active page with class "selected" and aria-current="page"', () => {
    renderPaginator({ totalCount: 30, activePage: 1 });

    const selectedItem = container.querySelector('.bu-pagination li.selected');
    expect(selectedItem).not.toBeNull();
    const btn = selectedItem?.querySelector('button');
    expect(btn?.getAttribute('aria-current')).toBe('page');
  });

  it('renders ellipsis for large page counts', () => {
    renderPaginator({ totalCount: 200, limit: 10, activePage: 10 });

    expect(container.textContent).toContain('...');
  });

  it('shows no gap when every page fits', () => {
    renderPaginator({ totalCount: 70 });

    expect(container.textContent).toBe('70 results<1234567>');
  });

  it('keeps the focused page button when the range moves', () => {
    const view = renderPaginator({ totalCount: 200, activePage: 5 });
    const button = pageButton('8');
    button.focus();

    view.update({ ...defaultProps, totalCount: 200, activePage: 7 });

    expect(pageButton('8')).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-current')).toBe('page');
    expect(pageButton('6').hasAttribute('aria-current')).toBe(false);
    expect(container.textContent).toBe('200 results<1...678910...20>');
  });

  it('steps from the latest page to the latest handler', () => {
    const view = renderPaginator({ totalCount: 50, activePage: 1 });
    const onPageChange = jest.fn();
    view.update({
      ...defaultProps,
      totalCount: 50,
      activePage: 3,
      onPageChange
    });

    container
      .querySelector<HTMLButtonElement>('[aria-label="Previous"]')!
      .click();
    container.querySelector<HTMLButtonElement>('[aria-label="Next"]')!.click();

    expect(onPageChange.mock.calls).toEqual([[2], [4]]);
    expect(defaultProps.onPageChange).not.toHaveBeenCalled();
  });

  it('adds and removes the pages as the number of results changes', () => {
    const view = renderPaginator({ totalCount: 5 });

    view.update({ ...defaultProps, totalCount: 15 });
    expect(container.textContent).toBe('15 results<12>');

    view.update({ ...defaultProps, totalCount: 3 });
    expect(container.textContent).toBe('3 results');
  });

  it('leaves an empty container behind', () => {
    renderPaginator({ totalCount: 30 }).destroy();

    expect(container.innerHTML).toBe('');
  });
});
