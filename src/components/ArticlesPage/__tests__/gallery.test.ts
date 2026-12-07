import { createGallery } from '../gallery';
import { article } from '../../../__mocks__/articleFixtures';

describe('article gallery', () => {
  it('is absent without any photo', () => {
    expect(createGallery(article({ image_url: null, images: [] }))).toBeNull();
  });

  it('shows the single main image without thumbnails', () => {
    const gallery = createGallery(article())!;
    const photo = gallery.querySelector('img')!;
    expect(photo.src).toBe('https://img.test/boat.jpg');
    expect(photo.alt).toBe('Boat');
    expect(gallery.querySelector('button')).toBeNull();
  });

  it('switches photos through the thumbnails', () => {
    const gallery = createGallery(
      article({
        images: [
          {
            url: 'https://img.test/1.jpg',
            thumbnail_url: 'https://img.test/1t.jpg',
            preview_url: 'https://img.test/1p.jpg',
            alt: 'Front'
          },
          {
            url: 'https://img.test/2.jpg',
            thumbnail_url: null,
            preview_url: null,
            alt: null
          }
        ]
      })
    )!;
    const photo = gallery.querySelector('img')!;
    const [first, second] = gallery.querySelectorAll('button');
    expect(photo.src).toBe('https://img.test/1p.jpg');
    expect(first.querySelector('img')!.src).toBe('https://img.test/1t.jpg');

    second.click();
    expect(photo.src).toBe('https://img.test/2.jpg');
    expect(photo.alt).toBe('Boat');
    expect(second.getAttribute('aria-pressed')).toBe('true');
    expect(first.getAttribute('aria-pressed')).toBe('false');
  });
});
