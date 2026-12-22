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
 * Below 1024 px the same table is laid out as one block per question with the
 * methods under each other (`rt-table--stack` in ritim.css), so it never
 * scrolls sideways. The roles are written out because some browsers drop a
 * table's meaning when CSS changes its display.
 */
export default function ComparisonTable({
  caption,
  featureLabel,
  columns,
  rows,
}: {
  caption: string;
  featureLabel: string;
  columns: readonly ComparisonColumn[];
  rows: readonly ComparisonRow[];
}) {
  return (
    <div className="rt-table-wrap rt-table-wrap--stack">
      <table role="table" className="rt-table rt-table--stack">
        <caption className="sr-only">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              <span className="sr-only">{featureLabel}</span>
            </th>
            {columns.map((col) => (
              <th key={col.key} scope="col" role="columnheader" data-on={col.highlight ? 'true' : undefined}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={row.label} role="row">
              <th scope="row" role="rowheader">
                {row.label}
              </th>
              {columns.map((col) => {
                const cell = row.cells[col.key];
                return (
                  <td key={col.key} role="cell" data-on={col.highlight ? 'true' : undefined}>
                    {/* Shown below 1024 px; screen readers already announce the column header. */}
                    <span className="rt-table__col" aria-hidden="true">
                      {col.label}
                    </span>
                    {cell ? (
                      <span className="rt-cell" data-kind={cell.kind}>
                        {cell.text}
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
