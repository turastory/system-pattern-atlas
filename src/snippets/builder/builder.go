// Package builder builds one HTTP client two ways that Go code commonly uses for many optional
// settings: a builder whose Build checks the whole combination, and functional options. Both
// start from the defaults, so an explicit 0 is kept, and both return an error instead of an
// invalid client. Adding a setting adds one method or one option; existing callers compile.
package builder

import (
	"errors"
	"time"
)

// Client is the product. Its fields are set once, when it is built.
type Client struct {
	baseURL   string
	timeout   time.Duration
	retries   int
	userAgent string
	certFile  string
	keyFile   string
}

func (c *Client) Timeout() time.Duration { return c.timeout }
func (c *Client) Retries() int           { return c.retries }
func (c *Client) UserAgent() string      { return c.userAgent }

func defaults(baseURL string) Client {
	return Client{baseURL: baseURL, timeout: 10 * time.Second, retries: 3, userAgent: "shop/1.0"}
}

func (c *Client) validate() error {
	switch {
	case c.baseURL == "":
		return errors.New("base URL is required")
	case c.timeout <= 0:
		return errors.New("timeout must be positive")
	case c.retries < 0:
		return errors.New("retries must be 0 or more")
	case (c.certFile == "") != (c.keyFile == ""):
		return errors.New("cert file and key file go together")
	}
	return nil
}

// Builder collects settings step by step. It is not safe for concurrent use.
type Builder struct{ c Client }

// New starts a builder from the defaults.
func New(baseURL string) *Builder { return &Builder{c: defaults(baseURL)} }

func (b *Builder) Timeout(d time.Duration) *Builder { b.c.timeout = d; return b }
func (b *Builder) Retries(n int) *Builder           { b.c.retries = n; return b }
func (b *Builder) UserAgent(s string) *Builder      { b.c.userAgent = s; return b }

// TLS sets the client certificate and its key.
func (b *Builder) TLS(certFile, keyFile string) *Builder {
	b.c.certFile, b.c.keyFile = certFile, keyFile
	return b
}

// Build checks the combination and returns a copy, so later builder calls don't change it.
func (b *Builder) Build() (*Client, error) {
	c := b.c
	if err := c.validate(); err != nil {
		return nil, err
	}
	return &c, nil
}

// Option sets one setting on the client being built.
type Option func(*Client)

func WithTimeout(d time.Duration) Option { return func(c *Client) { c.timeout = d } }
func WithRetries(n int) Option           { return func(c *Client) { c.retries = n } }
func WithUserAgent(s string) Option      { return func(c *Client) { c.userAgent = s } }

// WithTLS sets the client certificate and its key.
func WithTLS(certFile, keyFile string) Option {
	return func(c *Client) { c.certFile, c.keyFile = certFile, keyFile }
}

// NewClient starts from the defaults, applies the options in order, then checks the result.
func NewClient(baseURL string, opts ...Option) (*Client, error) {
	c := defaults(baseURL)
	for _, opt := range opts {
		opt(&c)
	}
	if err := c.validate(); err != nil {
		return nil, err
	}
	return &c, nil
}
