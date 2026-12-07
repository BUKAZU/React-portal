import { t } from '../../intl';
import type { Article } from '../../_lib/articles';
import { el } from '../../_lib/dom';

/** Main photo with a thumbnail row when the article has more than one. */
export function createGallery(article: Article): HTMLElement | null {
  const images = article.images?.length
    ? article.images
    : article.image_url
      ? [
          {
            url: article.image_url,
            thumbnail_url: null,
            preview_url: null,
            alt: null
          }
        ]
      : [];
  if (!images.length) return null;

  const main = el('img', { class: 'bu-article-photo' });
  const thumbnails = images.map((image, index) =>
    el(
      'button',
      {
        type: 'button',
        class: 'bu-article-thumbnail',
        'aria-label': t('show_photo', { number: index + 1 })
      },
      el('img', { src: image.thumbnail_url || image.url, alt: '' })
    )
  );

  function show(index: number): void {
    const image = images[index];
    main.src = image.preview_url || image.url;
    main.alt = image.alt || article.name;
    thumbnails.forEach((thumbnail, i) =>
      thumbnail.setAttribute('aria-pressed', String(i === index))
    );
  }
  thumbnails.forEach((thumbnail, index) =>
    thumbnail.addEventListener('click', () => show(index))
  );
  show(0);

  return el(
    'div',
    { class: 'bu-article-gallery' },
    main,
    images.length > 1
      ? el('div', { class: 'bu-article-thumbnails' }, ...thumbnails)
      : null
  );
}
