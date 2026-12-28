import { formatReviewDate } from '../../_lib/date_helper';
import { el } from '../../_lib/dom';
import { t } from '../../intl';
import { getScore } from './Score';
import { getScoreColor, getScoreLabelKey } from './getScoreColor';
import type { ReviewsHouse } from './ReviewsPage';
import { houseCriteriaAverages, type CriterionAverage } from './review_stats';
import {
  processReview,
  type ProcessedReview,
  type Review,
  type ReviewResponse
} from './SingleReview';

/** The coloured score square; `large` is the 64px house score. */
function scoreBadge(
  formatted: string,
  color: string,
  large = false
): HTMLElement {
  return el(
    'div',
    { class: `bu_score__rating ${color}${large ? ' bu-score-lg' : ''}` },
    formatted
  );
}

/** One criterion of the house: its name, a bar and the score. */
function createAverage({ name, score }: CriterionAverage): HTMLElement {
  return el(
    'div',
    { class: 'bu-criteria-average' },
    el('span', { class: 'bu-criteria-average-name' }, name),
    el(
      'div',
      { class: 'bu-criteria-bar' },
      el('span', {
        class: getScoreColor(score),
        style: `width: ${Math.min(100, score * 10)}%`
      })
    ),
    el(
      'span',
      { class: 'bu-criteria-average-value' },
      getScore(score).formatted
    )
  );
}

/** House score, band label, count and the criteria averages as bars. */
function createHeader(house: ReviewsHouse): HTMLElement {
  const score = house.rating ? getScore(house.rating) : null;
  const { averages, count, source } = houseCriteriaAverages(house);

  return el(
    'div',
    { class: 'bu_reviews__overview bu-reviews-header' },
    el(
      'div',
      { class: 'bu_score bu-reviews-header-score' },
      score && scoreBadge(score.formatted, score.color, true),
      el(
        'div',
        { class: 'bu-reviews-header-text' },
        score &&
          el(
            'div',
            { class: 'bu-reviews-header-label' },
            t(getScoreLabelKey(house.rating))
          ),
        el(
          'div',
          { class: 'bu_reviews__overview__number' },
          `${house.scoreAmount} ${t('reviews')}${house.name ? ` · ${house.name}` : ''}`
        )
      )
    ),
    averages.length > 0 &&
      el(
        'div',
        { class: 'bu-criteria-averages' },
        ...averages.map(createAverage),
        el(
          'div',
          { class: 'bu-criteria-averages-hint' },
          t(source === 'api' ? 'based_on_reviews' : 'based_on_last_reviews', {
            count
          })
        )
      )
  );
}

/** Badge, name and date on the left, source on the right. */
function createSummary(review: ProcessedReview, scored: boolean): HTMLElement {
  const date = formatReviewDate(review.createdAt);
  return el(
    'div',
    { class: 'bu_review_summary bu-review-head' },
    el(
      'div',
      { class: 'bu_score' },
      scored && scoreBadge(review.formatted, review.color),
      el(
        'div',
        { class: 'bu_review_summary__date_name bu-review-who' },
        el('div', { class: 'bu_review_summary__name' }, review.name),
        el(
          'div',
          { class: 'bu_review_summary__date' },
          review.review.trim() ? date : `${date} · ${t('score_only')}`
        )
      )
    ),
    !!review.sourceName &&
      el(
        'div',
        { class: 'bu_review_summary__source' },
        t('via_source', { source: review.sourceName })
      )
  );
}

function createCriterion({
  name,
  score,
  color,
  formatted
}: ProcessedReview['criteria'][number]): HTMLElement {
  return el(
    'span',
    { class: 'bu-criterion' },
    !!score && el('span', { class: `bu-criterion-dot ${color}` }),
    el('span', { class: 'bu-criterion-name' }, name),
    !!score && el('span', { class: 'bu-criterion-score' }, formatted)
  );
}

function createResponse({
  sender,
  created_at,
  message
}: ReviewResponse): HTMLElement {
  return el(
    'div',
    { class: 'bu_review_response' },
    el(
      'div',
      { class: 'bu_review_response__header' },
      el('span', { class: 'bu-review-response-avatar' }, sender.charAt(0)),
      el('div', { class: 'bu_review_response__sender' }, sender),
      el(
        'div',
        { class: 'bu_review_response__label' },
        t('review_response_label')
      ),
      el(
        'div',
        { class: 'bu_review_response__date' },
        formatReviewDate(created_at)
      )
    ),
    el('p', { class: 'bu_review_response__message' }, message)
  );
}

function createReviewCard(review: Review): HTMLElement {
  const processed = processReview(review);
  const { criteria, reviewResponses } = processed;
  const hasText = processed.review.trim() !== '';

  return el(
    'div',
    {
      class: `bu_single_review bu-review-card${hasText ? '' : ' bu-review-card-slim'}`
    },
    createSummary(processed, !!review.score),
    hasText && el('p', { class: 'bu_review bu-review-text' }, processed.review),
    criteria.length > 0 &&
      el(
        'div',
        { class: 'bu_criteria bu-criteria-pills' },
        ...criteria.map(createCriterion)
      ),
    reviewResponses.length > 0 &&
      el(
        'div',
        { class: 'bu_review_responses' },
        ...reviewResponses.map(createResponse)
      )
  );
}

/** The header of the house, followed by a card for each review. */
export function createReviewsPageView(house: ReviewsHouse): HTMLElement {
  return el(
    'div',
    { class: 'bu_reviews bu-reviews' },
    createHeader(house),
    ...house.reviews.map(createReviewCard)
  );
}

/**
 * Adds the next reviews to a view of `createReviewsPageView`, leaving the cards
 * that are there alone. `house` has all reviews, as the averages in the header
 * can rest on them. Gives the new cards.
 */
export function appendReviews(
  view: HTMLElement,
  house: ReviewsHouse,
  added: Review[]
): HTMLElement[] {
  const header = createHeader(house);
  const current = view.firstElementChild!;
  if (!header.isEqualNode(current)) current.replaceWith(header);
  const cards = added.map(createReviewCard);
  view.append(...cards);
  return cards;
}
