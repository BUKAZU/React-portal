import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import { checkIcon } from '../../icons/plain';
import type { LocaleType } from '../../../types';

/** Confirmation after booking; `toMap` when the guest came from the map. */
export function createSuccessMessage(toMap: boolean): HTMLElement {
  return el(
    'div',
    { class: 'success-message bu-success' },
    el('div', { class: 'bu-success-icon' }, checkIcon(28)),
    el('h3', {}, t('thank_you_for_your_request')),
    el('p', {}, t('we_sent_confirmation_check_email')),
    el(
      'p',
      { class: 'bu-success-hint' },
      t(toMap ? 'returning_to_map' : 'returning_to_calendar')
    )
  );
}

const FAQ_EN =
  'https://recreatieverzekeringen.nl/en/frequently-asked-questions';
const FAQ_LINKS: Record<LocaleType, string> = {
  nl: 'https://recreatieverzekeringen.nl/veelgestelde-vragen',
  de: 'https://recreatieverzekeringen.nl/de/haufig-gestellte-fragen',
  en: FAQ_EN,
  fr: FAQ_EN,
  es: FAQ_EN,
  it: FAQ_EN
};

/** The explanation of the cancellation insurance, shown in a dialog. */
export function createCancelInsuranceText(
  locale: LocaleType
): DocumentFragment {
  const link = (href: string, text: string): HTMLElement =>
    el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

  const fragment = document.createDocumentFragment();
  fragment.append(
    el('h2', {}, t('cancel_insurance_normal_long')),
    el('p', {}, t('cancel_insurance_normal_desc')),
    el('h3', {}, t('cancel_insurance_more_insured')),
    el('p', {}, t('cancel_insurance_more_insured_desc')),
    el('h3', {}, t('cancel_insurance_important')),
    el('p', {}, t('cancel_insurance_important_message')),
    el('h3', {}, t('cancel_insurance_for_whom')),
    el('p', {}, t('cancel_insurance_for_whom_explain')),
    el('h3', {}, t('cancel_insurance_questions')),
    el(
      'p',
      {},
      t('cancel_insurance_questions_explain_1'),
      link(FAQ_LINKS[locale], t('cancel_insurance_questions_explain_link')),
      t('cancel_insurance_questions_explain_2')
    ),
    el('h3', {}, t('terms')),
    link(
      `https://api.bukazu.com/files/${locale}/insurance.pdf`,
      t('show_terms')
    )
  );
  return fragment;
}
