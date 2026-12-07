import { el } from '../dom';

describe('el', () => {
  it('sets attributes and appends children as text', () => {
    const node = el(
      'button',
      { type: 'button', disabled: true, hidden: false, title: undefined },
      '<b>x</b>',
      null,
      false,
      undefined,
      el('span')
    );
    expect(node.outerHTML).toBe(
      '<button type="button" disabled="">&lt;b&gt;x&lt;/b&gt;<span></span></button>'
    );
    expect(el('div').outerHTML).toBe('<div></div>');
  });
});
