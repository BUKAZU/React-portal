export type CostType = {
  on_site: boolean;
  gl: string;
  method: string;
  id: number;
  amount: number;
  name: string;
  nr_of_items?: number;
};

export type PricesType = {
  total_costs: {
    sub_total: number;
    total_price: number;
    insurances: {
      cancel_insurance: number;
      insurance_costs: number;
    };
    required_costs: {
      not_on_site: CostType[];
      on_site: CostType[];
    };
    optional_costs: {
      not_on_site: CostType[];
      on_site: CostType[];
    };
  };
  optional_house_costs: CostType[];
  required_house_costs: CostType[];
  rent_price: number;
  discount: number;
  discounted_price: number;
  /** Total_price plus the costs left out of it (e.g. a deposit). Absent on older backends. */
  amount_due?: number;
  /** Calendar nights of the stay; returned by the REST price endpoint. */
  nights?: number;
  /** Present when the price request carried articles. */
  article_costs?: {
    code: string;
    name: string;
    quantity: number;
    /** The price, without the deposit. */
    amount: number;
    deposit: number;
    /** Price and deposit are paid at the location. */
    on_site: boolean;
    /** One unit; for a whole-stay article, one unit for the whole stay. */
    unit_price?: number;
    /** Null for products. */
    starts_at?: string | null;
    ends_at?: string | null;
  }[];
  /** ISO 4217 currency code, e.g. "EUR". Returned by the REST price endpoint. */
  currency: string;
};
