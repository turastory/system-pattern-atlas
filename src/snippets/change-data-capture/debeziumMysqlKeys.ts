/**
 * Property names a Debezium MySQL connector config may use, for the key check in
 * debezium-mysql-connector.test.ts. Kafka Connect does not reject unknown keys (a typo is
 * silently ignored and the default applies), so the check compares against the documented names.
 *
 * Sources (read 2026-12-01):
 * - Debezium 3.7 MySQL connector properties (every property heading in the page):
 *   https://debezium.io/documentation/reference/3.7/connectors/mysql.html#mysql-connector-properties
 * - Kafka Connect connector-level names, ConnectorConfig.java at Kafka 4.1.1:
 *   https://github.com/apache/kafka/blob/4.1.1/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/ConnectorConfig.java
 * - JsonConverter options, JsonConverterConfig.java at Kafka 4.1.1.
 */

/** Connector-level names every Kafka Connect connector takes. */
export const KAFKA_CONNECT_KEYS: ReadonlySet<string> = new Set([
  "name",
  "connector.class",
  "tasks.max",
  "tasks.max.enforce",
  "key.converter",
  "value.converter",
  "header.converter",
  "transforms",
  "predicates",
  "config.action.reload",
  "errors.retry.timeout",
  "errors.retry.delay.max.ms",
  "errors.tolerance",
  "errors.log.enable",
  "errors.log.include.messages",
]);

/** JsonConverter options, passed as `key.converter.<name>` or `value.converter.<name>`. */
export const JSON_CONVERTER_KEYS: ReadonlySet<string> = new Set([
  "schemas.enable",
  "schemas.cache.size",
  "decimal.format",
  "replace.null.with.default",
]);

/** Debezium 3.7 MySQL connector properties, as listed in its documentation. */
export const MYSQL_CONNECTOR_KEYS: ReadonlySet<string> = new Set([
  "bigint.unsigned.handling.mode",
  "binary.handling.mode",
  "binlog.buffer.size",
  "binlog.net.read.timeout",
  "binlog.net.write.timeout",
  "column.exclude.list",
  "column.include.list",
  "column.propagate.source.type",
  "connect.keep.alive",
  "connect.keep.alive.max.reconnect.attempts",
  "connect.timeout.ms",
  "connector.class",
  "converters",
  "custom.metric.tags",
  "custom.sanitize.pattern",
  "database.exclude.list",
  "database.hostname",
  "database.include.list",
  "database.initial.statements",
  "database.jdbc.driver",
  "database.password",
  "database.port",
  "database.protocol",
  "database.query.timeout.ms",
  "database.server.id",
  "database.ssl.keystore",
  "database.ssl.keystore.password",
  "database.ssl.mode",
  "database.ssl.truststore",
  "database.ssl.truststore.password",
  "database.user",
  "ddl.parser.type",
  "decimal.handling.mode",
  "enable.time.adjuster",
  "errors.max.retries",
  "event.converting.failure.handling.mode",
  "event.deserialization.failure.handling.mode",
  "event.processing.failure.handling.mode",
  "field.name.adjustment.mode",
  "gtid.ignore.on.recovery",
  "gtid.source.excludes",
  "gtid.source.includes",
  "guardrail.collections.limit.action",
  "guardrail.collections.max",
  "heartbeat.action.query",
  "heartbeat.interval.ms",
  "include.query",
  "include.schema.changes",
  "include.schema.comments",
  "inconsistent.schema.handling.mode",
  "incremental.snapshot.allow.schema.changes",
  "incremental.snapshot.chunk.size",
  "incremental.snapshot.watermarking.strategy",
  "legacy.snapshot.max.threads",
  "max.batch.size",
  "max.queue.size",
  "max.queue.size.in.bytes",
  "message.key.columns",
  "min.row.count.to.stream.results",
  "name",
  "notification.enabled.channels",
  "notification.sink.topic.name",
  "poll.dispatch.interval.ms",
  "poll.interval.ms",
  "provide.transaction.metadata",
  "read.only",
  "schema.history.internal.kafka.bootstrap.servers",
  "schema.history.internal.kafka.create.timeout.ms",
  "schema.history.internal.kafka.query.timeout.ms",
  "schema.history.internal.kafka.recovery.attempts",
  "schema.history.internal.kafka.recovery.poll.interval.ms",
  "schema.history.internal.kafka.topic",
  "schema.history.internal.memory.optimization",
  "schema.history.internal.skip.unparseable.ddl",
  "schema.history.internal.store.only.captured.databases.ddl",
  "schema.history.internal.store.only.captured.tables.ddl",
  "schema.name.adjustment.mode",
  "signal.data.collection",
  "signal.enabled.channels",
  "signal.kafka.bootstrap.servers",
  "signal.kafka.poll.timeout.ms",
  "signal.kafka.topic",
  "skip.messages.without.change",
  "skipped.operations",
  "snapshot.delay.ms",
  "snapshot.fetch.size",
  "snapshot.include.collection.list",
  "snapshot.lock.timeout.ms",
  "snapshot.locking.mode",
  "snapshot.locking.mode.custom.name",
  "snapshot.max.threads",
  "snapshot.max.threads.multiplier",
  "snapshot.mode",
  "snapshot.mode.configuration.based.snapshot.data",
  "snapshot.mode.configuration.based.snapshot.on.data.error",
  "snapshot.mode.configuration.based.snapshot.on.schema.error",
  "snapshot.mode.configuration.based.snapshot.schema",
  "snapshot.mode.configuration.based.start.stream",
  "snapshot.mode.custom.name",
  "snapshot.query.mode",
  "snapshot.query.mode.custom.name",
  "snapshot.select.statement.overrides",
  "snapshot.tables.order.by.row.count",
  "source.struct.version",
  "statistics.metrics.enabled",
  "streaming.delay.ms",
  "table.exclude.list",
  "table.ignore.builtin",
  "table.include.list",
  "tasks.max",
  "time.precision.mode",
  "tombstones.on.delete",
  "topic.cache.size",
  "topic.delimiter",
  "topic.heartbeat.name",
  "topic.heartbeat.prefix",
  "topic.naming.strategy",
  "topic.prefix",
  "topic.transaction",
  "use.nongraceful.disconnect",
]);

/** Keys of a connector config that none of the lists above accept. */
export function unknownKeys(config: Record<string, string>): string[] {
  return Object.keys(config).filter((key) => {
    if (KAFKA_CONNECT_KEYS.has(key) || MYSQL_CONNECTOR_KEYS.has(key)) return false;
    const converter = /^(key|value)\.converter\.(.+)$/.exec(key);
    if (converter) return !JSON_CONVERTER_KEYS.has(converter[2] ?? "");
    return true;
  });
}
