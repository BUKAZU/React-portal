import React, { Component } from 'react';
import PlainViewHost from '../PlainViewHost';
import { mountFilters } from './filtersView';
import Results from './Results';
import type { PortalConfig, PortalOptions } from '../../types';
import { FiltersType } from './filters/filter_types';
import { parseFiltersFromUrl } from '../../_lib/url_filters';
import { TrackEvent } from '../../_lib/Tracking';
import {
  readStoredViewMode,
  storeViewMode,
  type ViewMode
} from '../../_lib/view_mode';
import {
  readStoredFilters,
  readStoredPage,
  storeFilters,
  storePage
} from '../../_lib/search_storage';
import type { CurrencyChoice } from '../../_lib/currencies';
import type { AppPortalSite } from '../loadPortalSite';

type MyProps = {
  options: PortalOptions;
  filters?: FiltersType;
  PortalSite: AppPortalSite;
  config: PortalConfig;
  currency: CurrencyChoice;
};

type MyState = {
  filters: FiltersType;
  /** Counted from 0. */
  activePage: number;
  limit: number;
  skip: number;
  viewMode: ViewMode;
};

class SearchPage extends Component<MyProps, MyState> {
  private readonly hasUrlFilters: boolean;

  constructor(props: MyProps) {
    super(props);
    let limit = Number(this.props.options.filtersForm.no_results);
    const prefillFromUrl =
      this.props.options.filtersForm.prefill_filters_from_url ?? true;
    const urlFilters =
      prefillFromUrl && typeof window !== 'undefined'
        ? parseFiltersFromUrl(window.location.search)
        : {};
    this.hasUrlFilters = Object.keys(urlFilters).length > 0;
    this.state = {
      filters: { ...(this.props.filters || {}), ...urlFilters },
      activePage: 0,
      limit,
      skip: 0,
      // The visitor's remembered layout beats the portal's configured default.
      viewMode:
        readStoredViewMode() ?? this.props.options.filtersForm.mode ?? 'grid'
    };
    this.onFilterChange = this.onFilterChange.bind(this);
    this.onViewModeChange = this.onViewModeChange.bind(this);
    this.pageChange = this.pageChange.bind(this);
  }

  componentDidMount() {
    TrackEvent({
      portal_code: this.props.PortalSite.portal_code,
      interaction_type: 'search_view',
      locale: this.props.config.locale,
      interaction_info: {}
    });

    // Filters on the URL are an explicit deep link and beat any state
    // remembered from a previous visit.
    if (this.hasUrlFilters) {
      return;
    }

    const filters = readStoredFilters();
    if (filters) {
      this.setState({ filters });
    }
    this.pageChange(readStoredPage());
  }

  onFilterChange(data: FiltersType) {
    let filters = data;
    this.setState({
      filters
    });

    storeFilters(filters);
    this.pageChange(0);
  }

  onViewModeChange(viewMode: ViewMode) {
    this.setState({ viewMode });
    storeViewMode(viewMode);
  }

  pageChange(pageNumber: number) {
    const { limit } = this.state;
    let newSkip = pageNumber * limit;

    storePage(pageNumber);
    this.setState({
      activePage: pageNumber,
      skip: newSkip
    });
  }

  render() {
    const { filters, activePage, limit, skip, viewMode } = this.state;
    const { options, PortalSite, config, currency } = this.props;

    return (
      <div
        id="search-page"
        className={
          options.filtersForm.location === 'right'
            ? 'bu-reverse'
            : options.filtersForm.location === 'top'
              ? 'bu-column'
              : ''
        }
      >
        <PlainViewHost
          mount={mountFilters}
          props={{
            PortalSite,
            filters,
            onFilterChange: this.onFilterChange,
            options
          }}
        />
        <Results
          PortalSite={PortalSite}
          config={config}
          currency={currency}
          filters={filters}
          activePage={activePage}
          onPageChange={this.pageChange}
          skip={skip}
          limit={limit}
          viewMode={viewMode}
          onViewModeChange={this.onViewModeChange}
        />
      </div>
    );
  }
}

export default SearchPage;
