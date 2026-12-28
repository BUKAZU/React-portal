import { mountViewToggle } from '../viewToggleView';

let container: HTMLDivElement;

function buttons(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll('.bu-view-toggle button'));
}

function pressed(): (string | null)[] {
  return buttons().map((button) => button.getAttribute('aria-pressed'));
}

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

describe('mountViewToggle', () => {
  it('marks the active mode as pressed', () => {
    mountViewToggle(container, { mode: 'list', onChange: jest.fn() });

    expect(pressed()).toEqual(['false', 'true']);
    expect(
      buttons().map((button) => button.getAttribute('aria-label'))
    ).toEqual(['Grid view', 'List view']);
    expect(
      container.querySelector('[role="group"]')?.getAttribute('aria-label')
    ).toBe('View');
    expect(container.querySelectorAll('button svg')).toHaveLength(2);
  });

  it('reports the clicked mode', () => {
    const onChange = jest.fn();
    mountViewToggle(container, { mode: 'grid', onChange });

    const [grid, list] = buttons();
    list.click();
    grid.click();

    expect(onChange.mock.calls).toEqual([['list'], ['grid']]);
  });

  it('keeps the focused button when the mode changes', () => {
    const first = jest.fn();
    const latest = jest.fn();
    const view = mountViewToggle(container, { mode: 'grid', onChange: first });
    const list = buttons()[1];
    list.focus();

    view.update({ mode: 'list', onChange: latest });

    expect(pressed()).toEqual(['false', 'true']);
    expect(document.activeElement).toBe(list);
    list.click();
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith('list');
  });

  it('leaves an empty container behind', () => {
    mountViewToggle(container, { mode: 'grid', onChange: jest.fn() }).destroy();

    expect(container.innerHTML).toBe('');
  });
});
