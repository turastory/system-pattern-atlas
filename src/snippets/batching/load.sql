-- Loading many rows into PostgreSQL 17 with fewer statements and commits.
-- The recorded runs on this page ran this file with psql -v ON_ERROR_STOP=1 -f load.sql.
CREATE TABLE events (
    id      integer PRIMARY KEY,
    user_id integer NOT NULL,
    kind    text    NOT NULL
);

-- One statement, many rows: one round trip and, under autocommit, one commit.
INSERT INTO events (id, user_id, kind) VALUES
    (1, 7, 'view'),
    (2, 7, 'click'),
    (3, 9, 'view');

-- Several statements, one commit: each statement is still its own round trip.
BEGIN;
INSERT INTO events (id, user_id, kind) VALUES (4, 9, 'click');
INSERT INTO events (id, user_id, kind) VALUES (5, 11, 'view');
COMMIT;

-- COPY loads every row in one command. By default a bad row fails the whole COPY;
-- ON_ERROR ignore (new in PostgreSQL 17) skips rows whose values fail type conversion.
COPY events (id, user_id, kind) FROM STDIN WITH (FORMAT csv, ON_ERROR ignore, LOG_VERBOSITY verbose);
6,11,click
x,12,view
7,12,view
\.

SELECT count(*) AS loaded FROM events;
