import { t } from '../../intl';
import { el, setText } from '../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../_lib/keyed_children';
import type { PlainView } from '../CalendarPage/formParts/keyedView';

export interface PaginatorProps {
  onPageChange: (page: number) => void;
  /** Number of matching accommodations, from the search response meta. */
  totalCount: number;
  /** Counted from 0. */
  activePage: number;
  limit: number;
}

/** What is in the list: a page, a step to the one next to it, or a gap. */
type ItemKey = number | 'previous' | 'next' | 'gap-start' | 'gap-end';

interface PageState {
  activePage: number;
  pageCount: number;
}

const PAGE_RANGE = 5;

export function buildPageRange(
  activePage: number,
  pageCount: number
): (number | '...')[] {
  if (pageCount <= PAGE_RANGE + 2) {
    return Array.from({ length: pageCount }, (_, i) => i);
  }

  const half = Math.floor(PAGE_RANGE / 2);
  let start = Math.max(1, activePage - half);
  let end = start + PAGE_RANGE - 1;

  if (end >= pageCount - 1) {
    end = pageCount - 2;
    start = end - PAGE_RANGE + 1;
  }

  const pages: (number | '...')[] = [0];

  if (start > 1) {
    pages.push('...');
  }

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (end < pageCount - 2) {
    pages.push('...');
  }

  pages.push(pageCount - 1);

  return pages;
}

function itemKeys(activePage: number, pageCount: number): ItemKey[] {
  const pages = buildPageRange(activePage, pageCount).map((page, index) => {
    if (page !== '...') return page;
    // A gap at the start always comes right after the first page.
    return index === 1 ? 'gap-start' : 'gap-end';
  });
  return ['previous', ...pages, 'next'];
}

/** The number of results, with buttons for the pages if there are several. */
export function mountPaginator(
  container: HTMLElement,
  initial: PaginatorProps
): PlainView<PaginatorProps> {
  let props = initial;

  function createStep(key: 'previous' | 'next'): KeyedChild<PageState> {
    const step = key === 'previous' ? -1 : 1;
    const button = el('button', { type: 'button' }, step < 0 ? '<' : '>');
    button.addEventListener('click', () =>
      props.onPageChange(props.activePage + step)
    );
    const node = el('li', {}, button);
    return {
      node,
      sync({ activePage, pageCount }) {
        const disabled = activePage === (step < 0 ? 0 : pageCount - 1);
        node.className = disabled ? 'disabled' : '';
        button.disabled = disabled;
        button.setAttribute('aria-label', t(key));
      }
    };
  }

  function createPage(page: number): KeyedChild<PageState> {
    const button = el(
      'button',
      { type: 'button', 'data-page-button': true },
      String(page + 1)
    );
    button.addEventListener('click', () => props.onPageChange(page));
    const node = el('li', {}, button);
    return {
      node,
      sync({ activePage }) {
        const selected = page === activePage;
        node.className = selected ? 'selected' : '';
        if (selected) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
    };
  }

  function createItem(key: ItemKey): KeyedChild<PageState> {
    if (typeof key === 'number') return createPage(key);
    if (key === 'previous' || key === 'next') return createStep(key);
    return {
      node: el('li', {}, el('span', { 'aria-label': 'More pages' }, '...')),
      sync: () => undefined
    };
  }

  const count = el('div');
  const list = el('ul', { class: 'bu-pagination' });
  const showItems = keyedChildren(list, createItem);
  const root = el('div', { class: 'bu-paginator' }, count);

  function sync(): void {
    const { totalCount, activePage, limit } = props;
    const pageCount = limit > 0 ? Math.ceil(totalCount / limit) : 0;

    setText(count, `${totalCount} ${t('results')}`);
    if (pageCount <= 1) {
      list.remove();
      return;
    }
    showItems(itemKeys(activePage, pageCount)).forEach((item) =>
      item.sync({ activePage, pageCount })
    );
    // Only when it is not there yet: adding it again would take the focus away.
    if (!list.parentNode) root.append(list);
  }

  sync();
  container.replaceChildren(root);

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      container.replaceChildren();
    }
  };
}
