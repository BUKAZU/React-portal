import { el, setText } from '../../_lib/dom';
import { whenChanged } from '../../_lib/when_changed';
import { t } from '../../intl';
import type { PortalConfig } from '../../types';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { createCrashError, reportedMessages } from '../Error/apiErrorView';
import { loadingIcon } from '../icons/plain';
import createNote from './note';
import {
  loadReviewsHouse,
  type LoadReviewsResult,
  type ReviewsHouse
} from './ReviewsPage';
import { appendReviews, createReviewsPageView } from './ReviewsPageView';

export interface ReviewsPageProps {
  config: Pick<PortalConfig, 'portalCode' | 'objectCode' | 'apiUrl' | 'locale'>;
}

/** The reviews on screen. */
interface ShownReviews {
  house: ReviewsHouse;
  view: HTMLElement;
  note: HTMLElement;
}

/**
 * The reviews of one accommodation, with a button for the next ones as long as
 * there are more.
 */
export function mountReviewsPage(
  container: HTMLElement,
  initial: ReviewsPageProps
): PlainView<ReviewsPageProps> {
  let props = initial;
  /** Null while the first reviews load and after a failure. */
  let shown: ShownReviews | null = null;
  let failed = false;
  /** Where the next reviews start; undefined when there are none. */
  let nextCursor: string | undefined;
  let loadingMore = false;
  /** Counts the requests; the answer to an earlier one is ignored. */
  let run = 0;
  const whenAccommodationChanged = whenChanged();
  const whenLanguageChanged = whenChanged();

  const spinner = el('div', {}, loadingIcon());
  const button = el('button', {
    type: 'button',
    class: 'bu_load_more bu-button-ghost'
  });
  const more = el('div', { class: 'bu-reviews-more' }, button);
  /** Shown above the button when the next reviews did not load. */
  const moreError = el('div', { class: 'bukazu-error-message', role: 'alert' });

  /** The button stays while more reviews load, so that it keeps the focus. */
  function setLoadingMore(loading: boolean): void {
    loadingMore = loading;
    moreError.remove();
    if (loading) {
      button.setAttribute('aria-disabled', 'true');
      more.before(spinner);
    } else {
      button.removeAttribute('aria-disabled');
      spinner.remove();
    }
  }

  function showReviews({ house, pageInfo }: LoadReviewsResult): void {
    setLoadingMore(false);
    let added: HTMLElement[] = [];
    if (shown) {
      shown.house = {
        ...shown.house,
        reviews: [...shown.house.reviews, ...house.reviews]
      };
      added = appendReviews(shown.view, shown.house, house.reviews);
    } else {
      shown = { house, view: createReviewsPageView(house), note: createNote() };
      container.replaceChildren(shown.view, more, shown.note);
    }
    // Without a cursor the first reviews would be loaded again.
    nextCursor = (pageInfo.has_next_page && pageInfo.end_cursor) || undefined;
    if (nextCursor) return;
    const hadFocus = document.activeElement === button;
    more.remove();
    // Otherwise a keyboard user starts again at the top of the website.
    if (hadFocus && added.length > 0) {
      added[0].tabIndex = -1;
      added[0].focus();
    }
  }

  function showError(error: HTMLElement): void {
    shown = null;
    failed = true;
    container.replaceChildren(error);
  }

  function request(after?: string): void {
    const mine = ++run;
    const { portalCode, objectCode, apiUrl } = props.config;
    loadReviewsHouse({ portalCode, objectCode, apiUrl, after }).then(
      (result) => {
        if (mine !== run) return;
        try {
          showReviews(result);
        } catch (reason) {
          // Reviews that cannot be drawn. No error boundary sees this one.
          showError(createCrashError(reason));
        }
      },
      (reason: unknown) => {
        if (mine !== run) return;
        reportedMessages(
          reason instanceof Error ? reason : new Error(String(reason))
        );
        if (shown) {
          // The reviews that are there stay, and the button tries again.
          setLoadingMore(false);
          moreError.textContent = t('something_went_wrong_please_try_again');
          more.before(moreError);
          return;
        }
        showError(
          el(
            'div',
            { class: 'bukazu-error-message' },
            el('h2', {}, t('something_went_wrong_please_try_again'))
          )
        );
      }
    );
  }

  function load(): void {
    shown = null;
    failed = false;
    setLoadingMore(false);
    container.replaceChildren(spinner);
    request();
  }

  /** The reviews do not depend on the language, only the texts around them. */
  function translate(): void {
    setText(button, t('load_more_reviews'));
    setText(moreError, t('something_went_wrong_please_try_again'));
    if (!shown) return;
    const view = createReviewsPageView(shown.house);
    const note = createNote();
    shown.view.replaceWith(view);
    shown.note.replaceWith(note);
    shown = { house: shown.house, view, note };
  }

  function sync(): void {
    const { portalCode, objectCode, apiUrl, locale } = props.config;
    whenAccommodationChanged([portalCode, objectCode, apiUrl], load);
    whenLanguageChanged([locale], () => {
      translate();
      // A failed request is tried again in another language.
      if (failed) load();
    });
  }

  button.addEventListener('click', () => {
    if (loadingMore) return;
    setLoadingMore(true);
    request(nextCursor);
  });
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      run++;
      container.replaceChildren();
    }
  };
}
