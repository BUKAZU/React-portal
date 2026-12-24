import { t } from '../../intl';
import { el } from '../../_lib/dom';

interface ModalOptions {
  /** Content of the button that opens the dialog. */
  trigger: Node | string;
  /** Content of the dialog. */
  content: Node | string;
  onClose?: () => void;
}

/**
 * Plain-DOM version of the React `Modal`: a trigger button and a native
 * `<dialog>` with the same markup and class names. The trigger stays in place
 * behind the dialog, so the browser can give it the focus back on closing.
 */
export function createModal({
  trigger,
  content,
  onClose
}: ModalOptions): DocumentFragment {
  const button = el(
    'button',
    { type: 'button', class: 'info-button' },
    trigger
  );
  const closeButton = el('button', { type: 'button' }, t('close'));
  const dialog = el(
    'dialog',
    { class: 'bukazu-modal' },
    el('div', { class: 'bukazu-modal-content' }, content),
    el('div', { class: 'bukazu-modal-footer' }, closeButton)
  );

  function close(): void {
    if (dialog.open) dialog.close();
    onClose?.();
  }

  button.addEventListener('click', () => dialog.showModal());
  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', close);
  dialog.addEventListener('click', (event) => {
    // Only a click on the backdrop targets the dialog itself.
    if (event.target === dialog) close();
  });

  const fragment = document.createDocumentFragment();
  fragment.append(button, dialog);
  return fragment;
}
