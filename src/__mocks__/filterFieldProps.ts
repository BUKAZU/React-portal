import type { AppPortalSite } from '../components/loadPortalSite';
import type { FieldProps } from '../components/SearchPage/filters/filter_types';

type Overrides = Partial<Omit<FieldProps, 'field' | 'onChange'>> & {
  field: Partial<FieldProps['field']>;
  onChange?: jest.Mock;
};

/** Props for a filter control, with defaults for what a test leaves out. */
export function filterFieldProps({
  field,
  onChange = jest.fn(),
  ...rest
}: Overrides): FieldProps & { onChange: jest.Mock } {
  return {
    PortalSite: { max_persons: 10, max_bedrooms: 5 } as AppPortalSite,
    filters: {},
    value: '',
    ...rest,
    onChange,
    field: { id: 'countries', type: 'text', label: null, options: [], ...field }
  };
}
