import type { MapAccommodation } from '../../../_lib/camping_map';
import { createMapFilters, fittingTypes, NO_FILTERS } from '../mapFiltersView';

const NAMES: Record<number, string> = {
  1: 'Water',
  2: 'Electricity',
  3: 'Wifi',
  4: 'Size',
  5: 'Shade'
};
const accommodation = (
  code: string,
  values: Record<number, string>
): MapAccommodation => ({
  object_code: code,
  name: `Type ${code}`,
  properties: Object.entries(values).map(([id, value]) => ({
    id: Number(id),
    name: NAMES[Number(id)],
    value
  }))
});
const all = [
  accommodation('A', { 1: 'y', 2: 'y', 3: 'y', 4: '80', 5: 'n' }),
  accommodation('B', { 2: 'y', 3: 'y' }),
  accommodation('C', { 1: 'n', 3: 'y' })
];

describe('fittingTypes', () => {
  it.each([
    [NO_FILTERS, ['A', 'B', 'C']],
    [{ types: ['A', 'C'], properties: [] }, ['A', 'C']],
    [{ types: [], properties: [2] }, ['A', 'B']],
    [{ types: [], properties: [1, 2] }, ['A']],
    [{ types: ['C'], properties: [1] }, []]
  ])('with %j gives %j', (filters, codes) => {
    expect([...fittingTypes(all, filters)]).toEqual(codes);
  });
});

describe('createMapFilters', () => {
  const onChange = jest.fn();
  const texts = (node: HTMLElement, selector: string) =>
    Array.from(node.querySelectorAll(selector)).map((one) => one.textContent);

  beforeEach(() => onChange.mockClear());

  it('offers the types, and the properties that tell them apart', () => {
    const node = createMapFilters(all, NO_FILTERS, onChange)!;
    expect(texts(node, 'legend')).toEqual(['Type of pitch', 'Features']);
    expect(texts(node, 'label')).toEqual([
      'Type A',
      'Type B',
      'Type C',
      'Electricity',
      'Water'
    ]);
    expect((node as HTMLDetailsElement).open).toBe(false);
  });

  it('leaves out the features when none tells the types apart', () => {
    const same = [
      accommodation('A', { 3: 'y' }),
      accommodation('B', { 3: 'y' })
    ];
    const node = createMapFilters(same, NO_FILTERS, onChange)!;
    expect(texts(node, 'legend')).toEqual(['Type of pitch']);
  });

  it('is not there with a single type', () => {
    expect(createMapFilters([all[0]], NO_FILTERS, onChange)).toBeNull();
  });

  it('counts and clears what is chosen', () => {
    const node = createMapFilters(
      all,
      { types: ['A'], properties: [1] },
      onChange
    ) as HTMLDetailsElement;
    document.body.append(node);
    const summary = node.querySelector('summary')!;
    const clear = node.querySelector('button')!;
    expect(node.open).toBe(true);
    expect(summary.textContent).toBe('Filters (2)');

    node.querySelectorAll('input')[1].click();
    expect(onChange).toHaveBeenLastCalledWith({
      types: ['A', 'B'],
      properties: [1]
    });
    expect(summary.textContent).toBe('Filters (3)');

    clear.click();
    expect(onChange).toHaveBeenLastCalledWith(NO_FILTERS);
    expect(summary.textContent).toBe('Filters');
    expect(clear.hidden).toBe(true);
    node.remove();
  });
});
