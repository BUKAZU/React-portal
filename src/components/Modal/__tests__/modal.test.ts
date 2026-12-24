import { createModal } from '../modal';

let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

function setup(onClose?: () => void) {
  container.append(createModal({ trigger: 'Info', content: 'Body', onClose }));
  return {
    trigger: container.querySelector('.info-button') as HTMLButtonElement,
    dialog: container.querySelector('dialog') as HTMLDialogElement,
    close: container.querySelector(
      '.bukazu-modal-footer button'
    ) as HTMLButtonElement
  };
}

describe('createModal', () => {
  it('renders a closed dialog with its trigger', () => {
    const { trigger, dialog, close } = setup();
    expect(trigger.textContent).toBe('Info');
    expect(trigger.type).toBe('button');
    expect(dialog.className).toBe('bukazu-modal');
    expect(dialog.open).toBe(false);
    expect(dialog.querySelector('.bukazu-modal-content')?.textContent).toBe(
      'Body'
    );
    expect(close.textContent).toBe('Close');
  });

  it('opens on the trigger, which stays in place', () => {
    const onClose = jest.fn();
    const { trigger, dialog, close } = setup(onClose);
    trigger.click();
    expect(dialog.open).toBe(true);
    expect(trigger.hidden).toBe(false);

    close.click();
    expect(dialog.open).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);

    trigger.click();
    expect(dialog.open).toBe(true);
  });

  it('closes on a backdrop click but not on a click inside', () => {
    const { trigger, dialog } = setup();
    trigger.click();
    (dialog.querySelector('.bukazu-modal-content') as HTMLElement).click();
    expect(dialog.open).toBe(true);
    dialog.click();
    expect(dialog.open).toBe(false);
  });

  it('closes on cancel (Escape) without onClose', () => {
    const { trigger, dialog } = setup();
    trigger.click();
    dialog.dispatchEvent(new Event('cancel'));
    expect(dialog.open).toBe(false);
  });

  it('reports the closing when the dialog was already closed', () => {
    const onClose = jest.fn();
    const { trigger, dialog } = setup(onClose);
    trigger.click();
    dialog.close();
    dialog.dispatchEvent(new Event('cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
