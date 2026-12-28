import { jest } from '@jest/globals';
import type { FieldProps } from '../components/SearchPage/filters/filter_types';

type OnChangeMock = jest.Mock<FieldProps['onChange']>;

type Overrides = Partial<Omit<FieldProps, 'field' | 'onChange'>> & {
  field: Partial<FieldProps['field']>;
  onChange?: OnChangeMock;
};

/** Props for a filter control, with defaults for what a test leaves out. */
export function filterFieldProps({
  field,
  onChange = jest.fn<FieldProps['onChange']>(),
  ...rest
}: Overrides): FieldProps & { onChange: OnChangeMock } {
  return {
    filters: {},
    value: '',
    ...rest,
    onChange,
    field: { id: 'countries', type: 'text', label: null, options: [], ...field }
  };
}
