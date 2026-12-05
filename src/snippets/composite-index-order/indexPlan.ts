/**
 * Reads a query's conditions against a composite B-tree index's column order and says which
 * conditions bound the scanned range, which only filter entries inside it, and whether the index
 * order can replace a sort. Use it in a review or a test next to the EXPLAIN check.
 *
 * The rules are the ones the MySQL and PostgreSQL manuals give for B-tree indexes:
 * - Equality conditions on leading columns, plus a range condition on the first column without
 *   an equality condition, bound the range. Columns after that range are checked inside it but
 *   don't shrink it (MySQL "considers no more key parts"; PostgreSQL "do not reduce the portion
 *   of the index that has to be scanned").
 * - IN (...) counts as equalities. MySQL calls it "equality range comparisons" and builds one
 *   range per value; this code also lets later columns keep bounding each of those ranges, as an
 *   equality does. That last part is a reading of the equality rule, not a recorded result.
 *   IN still needs a sort for ORDER BY on the next column (recorded on MySQL and PostgreSQL).
 * - With no condition on the first column, no range is bounded: the database reads the whole
 *   index, or uses skip scan (MySQL 8.0.13+, PostgreSQL 18+) when it estimates that cheaper.
 * - ORDER BY needs no sort when, after leading columns fixed by single-value equalities, the
 *   ORDER BY columns are the next index columns in order, all in one direction.
 *
 * It doesn't predict the planner's choice (an index can be skipped for a table scan) and doesn't
 * model skip scan. EXPLAIN is the final answer.
 */

export type Condition = "eq" | "in" | "range";

export interface IndexPlan {
  /** Columns whose conditions bound the range of index entries read, in index order. */
  readonly accessColumns: readonly string[];
  /** Columns with conditions that only filter entries inside that range, or rows after it. */
  readonly filterColumns: readonly string[];
  /** No condition on the first index column: the whole index or a skip scan. */
  readonly isLeadingColumnMissing: boolean;
  /** The index order already satisfies ORDER BY (no "Using filesort", no Sort node). */
  readonly isSortAvoided: boolean;
}

export function planIndexScan(
  index: readonly string[],
  where: Readonly<Record<string, Condition>>,
  orderBy: readonly string[] = [],
): IndexPlan {
  const accessColumns: string[] = [];
  for (const column of index) {
    const condition = where[column];
    if (!condition) break;
    accessColumns.push(column);
    if (condition === "range") break;
  }
  const filterColumns = index.filter((column) => where[column] && !accessColumns.includes(column));
  // Conditions on columns outside the index are filters too.
  for (const column of Object.keys(where)) {
    if (!index.includes(column)) filterColumns.push(column);
  }

  let next = 0;
  for (const column of index) {
    if (next === orderBy.length) break;
    if (column === orderBy[next]) next += 1;
    else if (where[column] !== "eq") break;
  }

  return {
    accessColumns,
    filterColumns,
    isLeadingColumnMissing: index.length > 0 && !where[index[0]!],
    isSortAvoided: orderBy.length === 0 || next === orderBy.length,
  };
}
