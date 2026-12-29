import { mountPortal } from './src/portal';

function runApp(element: Element): void {
  const filters = element.getAttribute('filters');

  mountPortal(element as HTMLElement, {
    portalCode: element.getAttribute('portal-code') ?? '',
    objectCode: element.getAttribute('object-code') ?? '',
    pageType: element.getAttribute('page') ?? undefined,
    locale: element.getAttribute('language') ?? undefined,
    filters: filters ? JSON.parse(filters) : {},
    api_url: 'https://api.bukazu.com/graphql'
  });
}

const elements = document.getElementsByClassName('bukazu-app');
const byId = document.getElementById('bukazu-app');
if (elements.length > 0) Array.from(elements).forEach(runApp);
else if (byId) runApp(byId);
