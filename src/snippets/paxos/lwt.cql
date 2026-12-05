-- Claim a username once with Cassandra lightweight transactions (cqlsh -f lwt.cql).
-- A statement with IF runs Paxos among the partition's replicas, so of two clients that claim
-- the same name only one gets [applied] True. Use them sparingly: each one costs extra round trips.
CREATE KEYSPACE IF NOT EXISTS atlas
  WITH replication = {'class': 'SimpleStrategy', 'replication_factor': 1};

CREATE TABLE IF NOT EXISTS atlas.usernames (
  name text PRIMARY KEY,
  owner text
);

-- The first claim applies; the second returns [applied] False with the row that won.
INSERT INTO atlas.usernames (name, owner) VALUES ('alice', 'client-1') IF NOT EXISTS;
INSERT INTO atlas.usernames (name, owner) VALUES ('alice', 'client-2') IF NOT EXISTS;

-- Compare-and-set: hand the name over only while client-1 still owns it.
UPDATE atlas.usernames SET owner = 'client-2' WHERE name = 'alice' IF owner = 'client-1';
UPDATE atlas.usernames SET owner = 'client-3' WHERE name = 'alice' IF owner = 'client-1';

SELECT name, owner FROM atlas.usernames WHERE name = 'alice';
