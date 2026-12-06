// Package nplusone loads a page of posts with their authors in two queries instead of 1 + N.
//
// LazyPostsWithAuthors is the N+1 shape: one query for the posts, then one per post for its
// author, each a round trip. PostsWithAuthors asks for the posts, then for every author they
// need in one IN query, so the query count stays at two whatever the page size. That is what
// Rails preload and Django prefetch_related do.
package nplusone

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

// Querier runs a query; *sql.DB, *sql.Conn and *sql.Tx satisfy it.
type Querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

type Author struct {
	ID   int64
	Name string
}

type Post struct {
	ID     int64
	Title  string
	Author Author
}

const postsSQL = "SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT $1"

type postRow struct {
	id, authorID int64
	title        string
}

func loadPosts(ctx context.Context, db Querier, limit int) ([]postRow, error) {
	rows, err := db.QueryContext(ctx, postsSQL, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var posts []postRow
	for rows.Next() {
		var p postRow
		if err := rows.Scan(&p.id, &p.authorID, &p.title); err != nil {
			return nil, err
		}
		posts = append(posts, p)
	}
	return posts, rows.Err()
}

// LazyPostsWithAuthors shows the N+1 shape for comparison: 1 + len(posts) queries.
func LazyPostsWithAuthors(ctx context.Context, db Querier, limit int) ([]Post, error) {
	posts, err := loadPosts(ctx, db, limit)
	if err != nil {
		return nil, err
	}
	result := make([]Post, 0, len(posts))
	for _, p := range posts {
		authors, err := loadAuthors(ctx, db, []int64{p.authorID})
		if err != nil {
			return nil, err
		}
		result = append(result, Post{ID: p.id, Title: p.title, Author: authors[p.authorID]})
	}
	return result, nil
}

// PostsWithAuthors loads the newest posts and their authors in two queries.
func PostsWithAuthors(ctx context.Context, db Querier, limit int) ([]Post, error) {
	posts, err := loadPosts(ctx, db, limit)
	if err != nil || len(posts) == 0 {
		return nil, err
	}
	seen := make(map[int64]bool)
	var ids []int64
	for _, p := range posts {
		if !seen[p.authorID] {
			seen[p.authorID] = true
			ids = append(ids, p.authorID)
		}
	}
	authors, err := loadAuthors(ctx, db, ids)
	if err != nil {
		return nil, err
	}
	result := make([]Post, len(posts))
	for i, p := range posts {
		author, ok := authors[p.authorID]
		if !ok {
			return nil, fmt.Errorf("nplusone: no author %d for post %d", p.authorID, p.id)
		}
		result[i] = Post{ID: p.id, Title: p.title, Author: author}
	}
	return result, nil
}

// loadAuthors runs one "WHERE id IN ($1, $2, ...)" query for ids.
func loadAuthors(ctx context.Context, db Querier, ids []int64) (map[int64]Author, error) {
	args := make([]any, len(ids))
	for i, id := range ids {
		args[i] = id
	}
	rows, err := db.QueryContext(ctx, "SELECT id, name FROM authors WHERE id IN ("+Placeholders(len(ids))+")", args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	authors := make(map[int64]Author, len(ids))
	for rows.Next() {
		var a Author
		if err := rows.Scan(&a.ID, &a.Name); err != nil {
			return nil, err
		}
		authors[a.ID] = a
	}
	return authors, rows.Err()
}

// Placeholders returns "$1, $2, ..., $n" for PostgreSQL drivers.
func Placeholders(n int) string {
	parts := make([]string, n)
	for i := range parts {
		parts[i] = fmt.Sprintf("$%d", i+1)
	}
	return strings.Join(parts, ", ")
}
