import { t } from '../../intl';
import { el } from '../../_lib/dom';

interface DialogOptions {
  /** Content of the dialog. */
  content: Node | string;
  onClose?: () => void;
}

interface ModalOptions extends DialogOptions {
  /** Content of the button that opens the dialog. */
  trigger: Node | string;
}

/** The dialog itself; `showModal()` opens it once it is in the document. */
export function createDialog({
  content,
  onClose
}: DialogOptions): HTMLDialogElement {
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

  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', close);
  dialog.addEventListener('click', (event) => {
    // Only a click on the backdrop targets the dialog itself.
    if (event.target === dialog) close();
  });
  return dialog;
}

/**
 * A trigger button and its dialog. The trigger stays in place behind the
 * dialog, so the browser can give it the focus back on closing.
 */
export function createModal({
  trigger,
  ...options
}: ModalOptions): DocumentFragment {
  const button = el(
    'button',
    { type: 'button', class: 'info-button' },
    trigger
  );
  const dialog = createDialog(options);
  button.addEventListener('click', () => dialog.showModal());

  const fragment = document.createDocumentFragment();
  fragment.append(button, dialog);
  return fragment;
}
