package semanticversioning

import "testing"

func TestNext(t *testing.T) {
	cases := []struct {
		from string
		c    Change
		want string
	}{
		{"v1.3.0", Fix, "v1.3.1"},
		{"v1.3.1", Feature, "v1.4.0"},
		{"v1.3.1", Breaking, "v2.0.0"},
		{"v0.2.1", Breaking, "v0.3.0"},
	}
	for _, tc := range cases {
		v, err := Parse(tc.from)
		if err != nil {
			t.Fatal(err)
		}
		if got := v.Next(tc.c).String(); got != tc.want {
			t.Errorf("%s.Next(%d) = %s, want %s", tc.from, tc.c, got, tc.want)
		}
	}
}

func TestParseRejects(t *testing.T) {
	for _, s := range []string{"1.2.3", "v1.2", "v01.2.3", "v1.2.3-rc.1"} {
		if _, err := Parse(s); err == nil {
			t.Errorf("Parse(%q) accepted", s)
		}
	}
}

func TestModulePath(t *testing.T) {
	if got := ModulePath("example.com/money", 1); got != "example.com/money" {
		t.Errorf("v1 path = %s", got)
	}
	if got := ModulePath("example.com/money", 2); got != "example.com/money/v2" {
		t.Errorf("v2 path = %s", got)
	}
}

// The cases of the recorded Go run: v2.0.0 under the v1 path was refused by the go command.
func TestCheckModulePath(t *testing.T) {
	ok := [][2]string{
		{"example.com/money", "v1.4.0"},
		{"example.com/money/v2", "v2.0.0"},
		{"example.com/money", "v0.3.0"},
	}
	for _, c := range ok {
		if err := CheckModulePath(c[0], c[1]); err != nil {
			t.Errorf("CheckModulePath(%s, %s) = %v", c[0], c[1], err)
		}
	}
	bad := [][2]string{
		{"example.com/money", "v2.0.0"},
		{"example.com/money/v2", "v1.3.1"},
		{"example.com/money/v2", "v3.0.0"},
	}
	for _, c := range bad {
		if err := CheckModulePath(c[0], c[1]); err == nil {
			t.Errorf("CheckModulePath(%s, %s) accepted", c[0], c[1])
		}
	}
}
