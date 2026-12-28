import type { ApiConfig, Article } from '../../../_lib/articles';
import type {
  BookingArticleLine,
  RefusedLine
} from '../../../_lib/article_extras';
import { el } from '../../../_lib/dom';
import { whenChanged } from '../../../_lib/when_changed';
import {
  createExtrasView,
  type ExtrasMemory,
  type ExtrasView
} from '../../ArticlesPage/extrasView';
import type { PlainView } from './keyedView';

/** Why the section needs the guest. */
export type Refusal =
  /** The API refused these lines. */
  | { by: 'booking' | 'price'; lines: RefusedLine[] }
  /** An added line cannot be booked as chosen. */
  | { by: 'incomplete' }
  /** The booking failed, maybe because something was just taken. */
  | { by: 'clash' };

export interface ArticleExtrasProps {
  /** Without any there is no section. */
  articles: Article[];
  config: ApiConfig;
  objectCode: string;
  arrival: string;
  departure: string;
  currency: string | undefined;
  /** Keeps what was added when this section is replaced. */
  memory?: ExtrasMemory;
  onChange: (lines: BookingArticleLine[], incomplete: string[]) => void;
}

export interface ArticleExtrasSection extends PlainView<ArticleExtrasProps> {
  refuse: (refusal: Refusal) => void;
}

/** The section with articles to book along with the stay. */
export function mountArticleExtras(
  container: HTMLElement,
  initial: ArticleExtrasProps
): ArticleExtrasSection {
  let props = initial;
  let view: ExtrasView | null = null;
  const whenOfferChanged = whenChanged();
  const whenStayChanged = whenChanged();
  const whenTextsChanged = whenChanged();

  function drop(): void {
    if (!view) return;
    view.dispose();
    view = null;
    container.replaceChildren();
    // What was added goes with the section.
    props.onChange([], []);
  }

  function sync(): void {
    const { articles, objectCode, arrival, departure, currency } = props;
    const { apiUrl, locale, portalCode } = props.config;
    // Refetched with the house on every date change; only the codes matter,
    // whatever their order, which may differ by language.
    const codes = articles
      .map(({ code }) => code)
      .sort()
      .join();
    const offer = [apiUrl, locale, portalCode, objectCode, codes, currency];

    whenOfferChanged(offer, () => {
      // Another offer on this form starts over; a new form takes the memory.
      if (view) {
        drop();
        props.memory?.picks.clear();
        props.memory?.opened.clear();
      }
      if (!articles.length) return;
      view = createExtrasView({
        config: { apiUrl, locale, portalCode },
        objectCode,
        articles,
        currency,
        memory: props.memory,
        onChange: (lines, incomplete) => props.onChange(lines, incomplete)
      });
      container.replaceChildren(el('div', {}, view.element));
    });
    whenTextsChanged([JSON.stringify(articles)], () =>
      view?.setArticles(articles)
    );
    whenStayChanged([arrival, departure, ...offer], () =>
      view?.setStay(arrival, departure)
    );
  }
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    refuse(refusal) {
      if (refusal.by === 'booking') view?.refuse(refusal.lines);
      else if (refusal.by === 'price') view?.refusePrice(refusal.lines);
      else if (refusal.by === 'incomplete') view?.showIncomplete();
      else view?.recheck();
    },
    destroy: drop
  };
}
