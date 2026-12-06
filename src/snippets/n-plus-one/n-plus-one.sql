-- N+1 queries in PostgreSQL 17, and the two ways to load the same data in one or two queries.
-- The recorded runs on this page ran this file with psql -v ON_ERROR_STOP=1 -f n-plus-one.sql
-- on a server started with shared_preload_libraries = 'pg_stat_statements'.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

CREATE TABLE authors (id integer PRIMARY KEY, name text NOT NULL);
CREATE TABLE posts (
    id        integer PRIMARY KEY,
    author_id integer NOT NULL REFERENCES authors (id),
    title     text    NOT NULL
);
CREATE INDEX posts_author_id ON posts (author_id);
INSERT INTO authors SELECT g, 'author ' || g FROM generate_series(1, 3) g;
INSERT INTO posts SELECT g, g % 3 + 1, 'post ' || g FROM generate_series(1, 6) g;

SELECT pg_stat_statements_reset() IS NOT NULL AS reset;

-- N+1: one query for the page, then one per post for its author.
SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT 3;
SELECT id, name FROM authors WHERE id = 1;
SELECT id, name FROM authors WHERE id = 3;
SELECT id, name FROM authors WHERE id = 2;

-- One query: a JOIN carries the author's columns on every post row.
SELECT p.id, p.title, a.name AS author_name
  FROM (SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT 3) p
  JOIN authors a ON a.id = p.author_id
 ORDER BY p.id DESC;

-- Two queries: the page, then every author it needs at once.
SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT 3;
SELECT id, name FROM authors WHERE id IN (1, 3, 2);

-- pg_stat_statements groups queries that differ only in constants: the per-post query shows
-- up once with calls = 3. A high calls count on a lookup by id is how N+1 looks from the server.
SELECT calls, query
  FROM pg_stat_statements
 WHERE query LIKE 'SELECT id, name FROM authors%'
 ORDER BY calls DESC;
