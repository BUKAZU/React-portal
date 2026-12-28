import React, { useEffect, useRef, useState } from 'react';
import { t } from '../../intl';
import { mountPlainNode } from '../../_lib/plain_mount';
import Loading from '../icons/loading.svg';
import { loadReviewsHouse, type ReviewsHouse } from './ReviewsPage';
import { createReviewsPageView } from './ReviewsPageView';

interface Props {
  objectCode: string;
  portalCode: string;
  apiUrl?: string;
  /** The language the view is built in. */
  locale?: string;
}

type ReviewsPageState =
  | { status: 'loading' }
  | { status: 'error'; error: Error }
  | {
      status: 'ready';
      house: ReviewsHouse;
      endCursor: string | null;
      hasNextPage: boolean;
    }
  | { status: 'loading_more'; house: ReviewsHouse; endCursor: string | null };

function ReviewsPageDom({
  house,
  locale
}: {
  house: ReviewsHouse;
  locale?: string;
}): JSX.Element {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return mountPlainNode(containerRef.current!, () =>
      createReviewsPageView(house)
    );
    // The texts are translated when the view is built.
  }, [house, locale]);

  return <div ref={containerRef} />;
}

function ReviewsPageMount({
  objectCode,
  portalCode,
  apiUrl,
  locale
}: Props): JSX.Element {
  const [state, setState] = useState<ReviewsPageState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // A failed request is tried again in another language.
  useEffect(() => {
    if (state.status === 'error') setAttempt((previous) => previous + 1);
  }, [locale]);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    setState({ status: 'loading' });

    void loadReviewsHouse({ portalCode, objectCode, apiUrl })
      .then(({ house, pageInfo }) => {
        if (!isMounted) return;
        setState({
          status: 'ready',
          house,
          endCursor: pageInfo.end_cursor,
          hasNextPage: pageInfo.has_next_page
        });
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        setState({
          status: 'error',
          error: error instanceof Error ? error : new Error(String(error))
        });
      });

    return () => {
      isMounted = false;
    };
  }, [portalCode, objectCode, apiUrl, attempt]);

  function handleLoadMore() {
    if (state.status !== 'ready') return;
    const currentHouse = state.house;
    const cursor = state.endCursor;
    setState({
      status: 'loading_more',
      house: currentHouse,
      endCursor: cursor
    });

    void loadReviewsHouse({
      portalCode,
      objectCode,
      apiUrl,
      after: cursor ?? undefined
    })
      .then(({ house: nextPage, pageInfo }) => {
        if (!mountedRef.current) return;
        setState({
          status: 'ready',
          house: {
            ...currentHouse,
            reviews: [...currentHouse.reviews, ...nextPage.reviews]
          },
          endCursor: pageInfo.end_cursor,
          hasNextPage: pageInfo.has_next_page
        });
      })
      .catch((error: unknown) => {
        if (!mountedRef.current) return;
        setState({
          status: 'error',
          error: error instanceof Error ? error : new Error(String(error))
        });
      });
  }

  if (state.status === 'loading') {
    return (
      <div>
        <Loading />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <div className="bukazu-error-message" data-testid="error">
        <h2>{t('something_went_wrong_please_try_again')}</h2>
      </div>
    );
  }

  const house = state.house;
  const hasNextPage = state.status === 'ready' ? state.hasNextPage : false;
  const isLoadingMore = state.status === 'loading_more';

  return (
    <>
      <ReviewsPageDom house={house} locale={locale} />
      {isLoadingMore && (
        <div>
          <Loading />
        </div>
      )}
      {!isLoadingMore && hasNextPage && (
        <div className="bu-reviews-more">
          <button
            type="button"
            className="bu_load_more bu-button-ghost"
            onClick={handleLoadMore}
          >
            {t('load_more_reviews')}
          </button>
        </div>
      )}
      <div className="bu_reviews__note">
        <a
          href="https://www.bukazu.com"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('reviews_note_link')}
        </a>
      </div>
    </>
  );
}

export default ReviewsPageMount;
