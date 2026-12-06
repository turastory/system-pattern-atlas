package schemamigration

import (
	"reflect"
	"testing"
)

func files(t *testing.T) []File {
	t.Helper()
	var out []File
	for _, f := range []struct{ name, sql string }{
		{"V2__add_email.sql", "ALTER TABLE accounts ADD COLUMN email text;"},
		{"V1__create_accounts.sql", "CREATE TABLE accounts (id bigint);"},
	} {
		parsed, err := ParseFile(f.name, f.sql)
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, parsed)
	}
	return out
}

func applied(fs []File, versions ...int) []Applied {
	var out []Applied
	for _, v := range versions {
		for _, f := range fs {
			if f.Version == v {
				out = append(out, Applied{f.Version, f.Name, Checksum(f.SQL)})
			}
		}
	}
	return out
}

func TestParseFile(t *testing.T) {
	f, err := ParseFile("V3__add_plan.sql", "")
	if err != nil || f.Version != 3 || f.Name != "add_plan" {
		t.Fatalf("got %+v, %v", f, err)
	}
	if _, err := ParseFile("3_add_plan.sql", ""); err == nil {
		t.Fatal("want an error for a bad name")
	}
}

func TestPlanPendingInOrder(t *testing.T) {
	fs := files(t)
	pending, problems := Plan(fs, applied(fs, 1))
	if problems != nil || len(pending) != 1 || pending[0].Version != 2 {
		t.Fatalf("got %+v, %v", pending, problems)
	}
	pending, problems = Plan(fs, nil)
	if problems != nil || pending[0].Version != 1 || pending[1].Version != 2 {
		t.Fatalf("got %+v, %v", pending, problems)
	}
}

func TestPlanRefuses(t *testing.T) {
	fs := files(t)
	edited := append([]File(nil), fs...)
	for i := range edited {
		if edited[i].Version == 1 {
			edited[i].SQL = "CREATE TABLE accounts (id int);"
		}
	}
	cases := map[string]struct {
		files   []File
		applied []Applied
		want    []string
	}{
		"edited":    {edited, applied(fs, 1, 2), []string{"checksum mismatch V1"}},
		"missing":   {fs[:1], applied(fs, 1, 2), []string{"applied V1 is missing"}},
		"duplicate": {append(fs, fs[0]), nil, []string{"duplicate version V2"}},
		"late": {
			append(fs, File{3, "c", "SELECT 1;"}),
			append(applied(fs, 1), Applied{3, "c", Checksum("SELECT 1;")}),
			[]string{"V2 is older than applied V3"},
		},
	}
	for name, c := range cases {
		pending, problems := Plan(c.files, c.applied)
		if pending != nil || !reflect.DeepEqual(problems, c.want) {
			t.Errorf("%s: got %+v, %v; want %v", name, pending, problems, c.want)
		}
	}
}
