import React, { useContext, useEffect, useRef } from 'react';
import type { Article } from '../../../_lib/articles';
import type {
  BookingArticleLine,
  RefusedLine
} from '../../../_lib/article_extras';
import { AppContext } from '../../AppContext';
import {
  createExtrasView,
  type ExtrasView
} from '../../ArticlesPage/extrasView';

/** Why the section needs the guest. */
export type Refusal =
  /** The API refused these lines. */
  | { by: 'booking' | 'price'; lines: RefusedLine[] }
  /** An added line cannot be booked as chosen. */
  | { by: 'incomplete' }
  /** The booking failed, maybe because something was just taken. */
  | { by: 'clash' };

interface Props {
  articles: Article[];
  arrival: string;
  departure: string;
  currency?: string;
  onChange: (lines: BookingArticleLine[], incomplete: string[]) => void;
  /** A new object each time articles are in the way. */
  refusal: Refusal | null;
}

/** Thin React wrapper around the plain TypeScript extras section. */
function ArticleExtras({
  articles,
  arrival,
  departure,
  currency,
  onChange,
  refusal
}: Props): JSX.Element {
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<ExtrasView | null>(null);
  // Refetched with the house on every date change; only the codes matter.
  const codes = articles.map((article) => article.code).join();

  useEffect(() => {
    const view = createExtrasView({
      config: { apiUrl, locale, portalCode },
      objectCode,
      articles,
      currency,
      onChange
    });
    viewRef.current = view;
    containerRef.current!.replaceChildren(view.element);
    return () => {
      view.dispose();
      view.element.remove();
      // What was added goes with the section.
      onChange([], []);
    };
  }, [apiUrl, locale, portalCode, objectCode, codes, currency, onChange]);

  useEffect(() => {
    viewRef.current!.setStay(arrival, departure);
  }, [arrival, departure, codes, currency]);

  useEffect(() => {
    if (!refusal) return;
    const view = viewRef.current!;
    if (refusal.by === 'booking') view.refuse(refusal.lines);
    else if (refusal.by === 'price') view.refusePrice(refusal.lines);
    else if (refusal.by === 'incomplete') view.showIncomplete();
    else view.recheck();
  }, [refusal]);

  return <div ref={containerRef} />;
}

export default ArticleExtras;
