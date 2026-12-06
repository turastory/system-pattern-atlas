/**
 * Monthly range partitions for PostgreSQL declarative partitioning.
 *
 * - `monthlyPartitions` names one partition per month. PostgreSQL treats a range bound as
 *   inclusive at the lower end and exclusive at the upper end, so March is
 *   FROM ('2026-03-01') TO ('2026-04-01') and a row at exactly 2026-04-01 belongs to April.
 * - `createPartitionSql` writes the DDL. The partitioned table itself has no storage; each
 *   partition is an ordinary table that PostgreSQL routes rows to by the partition key.
 * - `partitionsTouched` is the rule partition pruning applies to a range condition on the key:
 *   only partitions whose bounds overlap [from, to) can hold matching rows. A query without a
 *   condition on the key touches every partition.
 *
 * The recorded table-partitioning runs on this page create their partitions with this file.
 */
export interface MonthPartition {
  /** Table name, e.g. events_2026_03. */
  readonly name: string;
  /** Inclusive lower bound, YYYY-MM-DD. */
  readonly from: string;
  /** Exclusive upper bound, YYYY-MM-DD. */
  readonly to: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** The first day of the month `offset` months after `year`-`month` (month 1 to 12). */
function monthStart(year: number, month: number, offset: number) {
  const index = year * 12 + (month - 1) + offset;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** `count` consecutive monthly partitions of `table`, starting at `firstMonth` (YYYY-MM). */
export function monthlyPartitions(
  table: string,
  firstMonth: string,
  count: number,
): MonthPartition[] {
  const match = /^(\d{4})-(\d{2})$/.exec(firstMonth);
  if (!match) throw new Error(`firstMonth must be YYYY-MM, got ${firstMonth}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) throw new Error(`no month ${month}`);
  return Array.from({ length: count }, (_, i) => {
    const start = monthStart(year, month, i);
    const end = monthStart(year, month, i + 1);
    return {
      name: `${table}_${start.year}_${pad(start.month)}`,
      from: `${start.year}-${pad(start.month)}-01`,
      to: `${end.year}-${pad(end.month)}-01`,
    };
  });
}

/** CREATE TABLE ... PARTITION OF for one partition. */
export function createPartitionSql(table: string, partition: MonthPartition): string {
  return `CREATE TABLE ${partition.name} PARTITION OF ${table} FOR VALUES FROM ('${partition.from}') TO ('${partition.to}')`;
}

/**
 * Partitions a condition `key >= from AND key < to` can read, by comparing bounds. Dates in
 * YYYY-MM-DD (or full ISO timestamps in the same zone) compare correctly as strings. Leave both
 * out for a query with no condition on the key: every partition is read.
 */
export function partitionsTouched(
  partitions: readonly MonthPartition[],
  from?: string,
  to?: string,
): MonthPartition[] {
  return partitions.filter(
    (partition) =>
      (to === undefined || partition.from < to) && (from === undefined || partition.to > from),
  );
}
