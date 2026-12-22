import { Fragment } from 'react';

export type CellKind = 'yes' | 'no' | 'partial' | 'na' | 'text';

export interface ComparisonCell {
  kind: CellKind;
  /** Short visible explanation; also what screen readers announce. */
  text: string;
}

export interface ComparisonColumn {
  key: string;
  label: string;
  /** Visually emphasise this column (Buaze). */
  highlight?: boolean;
}

export interface ComparisonRow {
  label: string;
  cells: Record<string, ComparisonCell>;
}

/**
 * Comparison table. Every cell carries a mark AND a short text, so the
 * meaning never depends on colour or on the mark alone and the nuance
 * ("Elle girilir", "Tek bağlantı") stays visible.
 *
 * Narrow screens: two compared columns put the row label on its own line
 * above the cells; more columns scroll inside the table's own box with the
 * first column pinned. The page itself never scrolls sideways.
 */
export default function ComparisonTable({
  caption,
  featureLabel,
  columns,
  rows,
  minWidth = 640,
}: {
  caption: string;
  featureLabel: string;
  columns: readonly ComparisonColumn[];
  rows: readonly ComparisonRow[];
  /** Table min width in px before it starts to scroll inside its box. */
  minWidth?: number;
}) {
  const stack = columns.length <= 2;
  const labelCol = stack ? 'hidden sm:table-cell' : '';
  return (
    <div className="rt-table-wrap" tabIndex={0} role="group" aria-label={caption}>
      <table className="rt-table" style={minWidth > 0 ? { minWidth } : undefined}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={labelCol}>
              <span className="sr-only">{featureLabel}</span>
            </th>
            {columns.map((col) => (
              <th key={col.key} scope="col" data-on={col.highlight ? 'true' : undefined}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Fragment key={row.label}>
              {stack ? (
                <tr className="sm:hidden">
                  <td colSpan={columns.length} className="font-medium">
                    {row.label}
                  </td>
                </tr>
              ) : null}
              <tr>
                <th scope="row" className={labelCol}>
                  {row.label}
                </th>
                {columns.map((col) => {
                  const cell = row.cells[col.key];
                  return (
                    <td key={col.key} data-on={col.highlight ? 'true' : undefined}>
                      {cell ? (
                        <span className="rt-cell" data-kind={cell.kind}>
                          {cell.text}
                        </span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
