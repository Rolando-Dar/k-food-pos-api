import { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL `decimal`/`numeric` columns are returned as strings by the
 * `pg` driver. This transformer converts them to JS numbers on read and
 * leaves them untouched on write, so prices/totals behave numerically.
 */
export class DecimalTransformer implements ValueTransformer {
  to(value: number | null): number | null {
    return value;
  }

  from(value: string | null): number | null {
    if (value === null || value === undefined) {
      return null;
    }
    return parseFloat(value);
  }
}

export const decimalTransformer = new DecimalTransformer();
