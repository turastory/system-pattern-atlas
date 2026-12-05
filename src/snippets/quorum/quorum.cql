-- Quorum reads and writes in Cassandra 5.0, run with cqlsh -f quorum.cql against any node.
-- With replication_factor 3, QUORUM needs 3 / 2 + 1 = 2 replicas. Writing and reading at
-- QUORUM makes W + R = 4 > 3, so a read meets at least one replica that took the write.
-- SimpleStrategy keeps the example short; the Cassandra docs recommend
-- NetworkTopologyStrategy for production, even with one data centre, and LOCAL_QUORUM across
-- several.

CREATE KEYSPACE IF NOT EXISTS atlas
  WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 3};

CREATE TABLE IF NOT EXISTS atlas.kv (
  k text PRIMARY KEY,
  v text
);

-- cqlsh sets the level for the statements that follow; drivers set it per statement.
CONSISTENCY QUORUM;

INSERT INTO atlas.kv (k, v) VALUES ('snippet', 'written at QUORUM');

SELECT v FROM atlas.kv WHERE k = 'snippet';
