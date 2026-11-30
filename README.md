# System Pattern Atlas

A bilingual (Korean and English) dictionary of development and infrastructure patterns: resilience, data consistency, database internals and failure modes first, with more groups on the roadmap.

Each entry has:

- a looping card preview and a **simulation you can control** (change the failure rate, the isolation level, the retry policy and watch what happens),
- when to use it, when not to, trade-offs and common mistakes,
- **real cases with sources** (engineering blogs, official docs, open-source code),
- examples in **TypeScript, Go and one config format**, all compiled, tested or validated,
- links both ways between patterns and the failures they prevent.

## How content is checked

- Every factual claim cites a primary or well-known secondary source and goes through a separate review against that source (`research/claims/` in the working folder).
- TypeScript examples pass `tsc` and Vitest, Go examples pass `go vet` and `go test`, config examples pass a validator.
- Database behavior is reproduced on real MySQL and PostgreSQL in Docker before it is described.
- Simulations are pure models pinned by golden tests; the card preview and the detail simulation replay the same model.

## Development

Requires Node 24 and pnpm 11.

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # Vitest
pnpm typecheck
pnpm lint
cd src/snippets && go vet ./... && go test ./...
```

Keyword lists, categories and relations are generated from the research tables; don't edit `src/entities/pattern/catalog/generated/` by hand.

## Credits

Forked from [UI Pattern Atlas](https://github.com/ydj515/ui-pattern-atlas) by ydj515 (MIT). The site structure, search, theming and page layout come from it; the content and simulations are new.

## License

MIT. See [LICENSE](LICENSE).
