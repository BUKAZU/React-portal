import type { ResolvedField } from '../../../_lib/active_filters';
import type { AppPortalSite } from '../../loadPortalSite';

export type Field = {
  id: string;
  type: string;
  label: string | null;
  max?: number;
  options?: { id: number; name: string }[];
};

export type FiltersType = {
  countries?: any;
  regions?: any;
  properties?: any[];
  departure_date?: string;
  arrival_date?: string;
  cities?: string;
  persons_min?: string;
  persons_max?: string;
  bedrooms_min?: string;
  bathrooms_min?: string;
  weekprice_max?: string;
  extra_search?: string;
};

/** What every filter control gets. */
export type FieldProps = {
  PortalSite: AppPortalSite;
  field: ResolvedField;
  filters: FiltersType;
  value: string;
  onChange: (key: string, value: string | null) => void;
  /** Id of the visible label; names controls a `<label for>` cannot target (chips, radios). */
  labelId?: string;
};
