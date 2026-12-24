import { mountKeyedView } from '../keyedView';

interface Props {
  options: string[];
  text: string;
}

function mount(container: HTMLElement, props: Props, onClick = jest.fn()) {
  return mountKeyedView(
    container,
    props,
    ({ options }) => [options],
    (latest) => {
      const button = document.createElement('button');
      button.addEventListener('click', () => onClick(latest().text));
      return {
        nodes: [button],
        sync: ({ text }) => {
          button.textContent = `${text} ${latest().options.length}`;
        }
      };
    }
  );
}

describe('mountKeyedView', () => {
  it('updates in place while the structure stays the same', () => {
    const container = document.createElement('div');
    const onClick = jest.fn();
    const view = mount(container, { options: ['a'], text: 'one' }, onClick);
    const button = container.querySelector('button')!;
    expect(button.textContent).toBe('one 1');

    view.update({ options: ['a'], text: 'two' });
    expect(container.querySelector('button')).toBe(button);
    expect(button.textContent).toBe('two 1');
    button.click();
    expect(onClick).toHaveBeenCalledWith('two');
  });

  it('builds again when the structure changes', () => {
    const container = document.createElement('div');
    const onClick = jest.fn();
    const view = mount(container, { options: ['a'], text: 'one' }, onClick);
    const button = container.querySelector('button')!;

    view.update({ options: ['a', 'b'], text: 'two' });
    const rebuilt = container.querySelector('button')!;
    expect(rebuilt).not.toBe(button);
    expect(container.children).toHaveLength(1);
    expect(rebuilt.textContent).toBe('two 2');

    view.update({ options: ['a', 'b'], text: 'three' });
    rebuilt.click();
    expect(onClick).toHaveBeenCalledWith('three');
  });

  it('empties the container when destroyed', () => {
    const container = document.createElement('div');
    mount(container, { options: [], text: '' }).destroy();
    expect(container.childNodes).toHaveLength(0);
  });
});
