/**
 * Property names a Debezium PostgreSQL connector with the Outbox Event Router accepts, for the
 * key check in debezium-outbox-connector.test.ts. Kafka Connect does not reject unknown keys
 * (a typo is silently ignored), so the check compares against the documented names.
 *
 * Sources (read 2026-11-30):
 * - Debezium 3.7 PostgreSQL connector properties:
 *   https://debezium.io/documentation/reference/3.7/connectors/postgresql.html#postgresql-connector-properties
 * - Debezium 3.7 Outbox Event Router options:
 *   https://debezium.io/documentation/reference/3.7/transformations/outbox-event-router.html
 *   and EventRouterConfigDefinition.java at tag v3.7.1.Final
 * - Kafka Connect connector-level names, ConnectorConfig.java at Kafka 4.1.1:
 *   https://github.com/apache/kafka/blob/4.1.1/connect/runtime/src/main/java/org/apache/kafka/connect/runtime/ConnectorConfig.java
 */

/** Connector-level names every Kafka Connect connector takes (`transforms.<alias>.*` checked separately). */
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

/** JsonConverter options, passed as `value.converter.<name>` (JsonConverterConfig.java, Kafka 4.1.1). */
export const JSON_CONVERTER_KEYS: ReadonlySet<string> = new Set([
  "schemas.enable",
  "schemas.cache.size",
  "decimal.format",
  "replace.null.with.default",
]);

/** Debezium 3.7 PostgreSQL connector properties, as listed in its documentation. */
export const POSTGRES_CONNECTOR_KEYS: ReadonlySet<string> = new Set([
  "binary.handling.mode",
  "column.exclude.list",
  "column.include.list",
  "column.propagate.source.type",
  "connector.class",
  "converters",
  "custom.metric.tags",
  "custom.sanitize.pattern",
  "database.connection.factory.class",
  "database.dbname",
  "database.hostname",
  "database.initial.statements",
  "database.password",
  "database.port",
  "database.query.timeout.ms",
  "database.sslcert",
  "database.sslfactory",
  "database.sslkey",
  "database.sslmode",
  "database.sslpassword",
  "database.sslrootcert",
  "database.tcpKeepAlive",
  "database.user",
  "datatype.propagate.source.type",
  "decimal.handling.mode",
  "errors.max.retries",
  "event.processing.failure.handling.mode",
  "extended.headers.enabled",
  "field.name.adjustment.mode",
  "flush.lsn.source",
  "guardrail.collections.limit.action",
  "guardrail.collections.max",
  "heartbeat.action.query",
  "heartbeat.interval.ms",
  "hstore.handling.mode",
  "include.unknown.datatypes",
  "incremental.snapshot.chunk.size",
  "incremental.snapshot.watermarking.strategy",
  "interval.handling.mode",
  "legacy.snapshot.max.threads",
  "lsn.flush.mode",
  "lsn.flush.timeout.action",
  "lsn.flush.timeout.ms",
  "max.batch.size",
  "max.queue.size",
  "max.queue.size.in.bytes",
  "message.key.columns",
  "message.prefix.exclude.list",
  "message.prefix.include.list",
  "money.fraction.digits",
  "name",
  "notification.enabled.channels",
  "notification.sink.topic.name",
  "offset.mismatch.strategy",
  "plugin.name",
  "poll.dispatch.interval.ms",
  "poll.interval.ms",
  "provide.transaction.metadata",
  "publication.autocreate.mode",
  "publication.name",
  "publish.via.partition.root",
  "read.only",
  "replica.identity.autoset.values",
  "retriable.restart.connector.wait.ms",
  "schema.exclude.list",
  "schema.include.list",
  "schema.name.adjustment.mode",
  "schema.refresh.mode",
  "signal.data.collection",
  "signal.enabled.channels",
  "signal.kafka.bootstrap.servers",
  "signal.kafka.groupId",
  "signal.kafka.poll.timeout.ms",
  "signal.kafka.topic",
  "skip.messages.without.change",
  "skipped.operations",
  "slot.drop.on.stop",
  "slot.failover",
  "slot.max.retries",
  "slot.name",
  "slot.retry.delay.ms",
  "slot.stream.params",
  "snapshot.delay.ms",
  "snapshot.fetch.size",
  "snapshot.include.collection.list",
  "snapshot.isolation.mode",
  "snapshot.lock.timeout.ms",
  "snapshot.locking.mode",
  "snapshot.locking.mode.custom.name",
  "snapshot.max.threads",
  "snapshot.max.threads.multiplier",
  "snapshot.mode",
  "snapshot.mode.custom.name",
  "snapshot.query.mode",
  "snapshot.select.statement.overrides",
  "statistics.metrics.enabled",
  "status.update.interval.ms",
  "streaming.delay.ms",
  "table.exclude.list",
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
  "unavailable.value.placeholder",
  "xmin.fetch.interval.ms",
]);

/** Outbox Event Router options (`transforms.<alias>.<name>`), Debezium 3.7. */
export const OUTBOX_EVENT_ROUTER_KEYS: ReadonlySet<string> = new Set([
  "type",
  "table.op.invalid.behavior",
  "table.field.event.id",
  "table.field.event.key",
  "table.field.event.payload",
  "table.field.event.timestamp",
  "table.field.event.schema.version",
  "table.expand.json.payload",
  "table.json.payload.null.behavior",
  "table.json.payload.empty.array.behavior",
  "table.fields.additional.placement",
  "table.field.additional.missing",
  "route.by.field",
  "route.topic.regex",
  "route.topic.replacement",
  "route.tombstone.on.empty.payload",
  "tracing.span.context.field",
  "tracing.operation.name",
  "tracing.with.context.field.only",
]);

/** Keys of a connector config that none of the lists above accept. */
export function unknownKeys(config: Record<string, unknown>): string[] {
  const aliases = String(config.transforms ?? "")
    .split(",")
    .map((alias) => alias.trim())
    .filter(Boolean);
  return Object.keys(config).filter((key) => {
    if (KAFKA_CONNECT_KEYS.has(key) || POSTGRES_CONNECTOR_KEYS.has(key)) return false;
    if (key.startsWith("value.converter."))
      return !JSON_CONVERTER_KEYS.has(key.slice("value.converter.".length));
    const alias = aliases.find((name) => key.startsWith(`transforms.${name}.`));
    if (alias) return !OUTBOX_EVENT_ROUTER_KEYS.has(key.slice(`transforms.${alias}.`.length));
    return true;
  });
}
