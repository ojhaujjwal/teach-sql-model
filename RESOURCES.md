# Effect SQL / ORM Resources

## Knowledge

- [Source: `packages/effect/src/schema/Model.ts`](../repos/effect/packages/effect/src/schema/Model.ts)
  The authoritative definition of `Model.Class` and every field helper. Use for: exact variant membership, defaults, UUID/date handling.
- [Source: `packages/effect/src/schema/VariantSchema.ts`](../repos/effect/packages/effect/src/schema/VariantSchema.ts)
  The machinery behind variants: how fields resolve into per-variant structs. Use for: understanding why a field is absent, or designing your own variant system.
- [Source: `packages/effect/src/sql/SqlModel.ts`](../repos/effect/packages/effect/src/sql/SqlModel.ts)
  The generated repository: insert/update/find/delete SQL, soft deletes, and the id/update constraint. Use for: rebuilding or extending the repository.
- [Source: `packages/effect/src/sql/SqlSchema.ts`](../repos/effect/packages/effect/src/sql/SqlSchema.ts)
  Encodes requests and decodes rows for arbitrary queries. Use for: custom reads that the repository does not cover.
- [Source: `packages/effect/src/sql/Statement.ts`](../repos/effect/packages/effect/src/sql/Statement.ts)
  The fragment/statement primitives behind the `sql` tag. Use for: building a type-safe query builder on top of `Fragment`.
- [Example: `ai-docs/src/40_sql/10_basics.ts`](../repos/effect/ai-docs/src/40_sql/10_basics.ts)
  End-to-end model, migration, repository, service, and query. Use for: a pattern to copy when wiring your own ORM.
- [Test: `packages/sql/sqlite-node/test/SqlModelServices.test.ts`](../repos/effect/packages/sql/sqlite-node/test/SqlModelServices.test.ts)
  Exercises repositories and resolvers with separate encode/decode services. Use for: edge cases around encoding, defaults, and errors.
- [API reference: Model](https://effect.website/docs/v4/api/effect/schema/Model) and [SqlModel](https://effect.website/docs/v4/api/effect/sql/SqlModel)
  Generated API docs. Use for: quick signature lookup. May track a newer branch than the vendored 4.1.7 source.

## Wisdom (Communities)

- [Effect Discord](https://discord.gg/effect-ts)
  The highest-signal place to ask about unstable `effect/sql` APIs. Use for: design review of your ORM, migration questions, and confirming whether an unstable API is safe to depend on.
- [Effect community hub](https://effect.website/community-hub)
  Meetups and events. Use for: finding local practitioners if you want in-person feedback.

## Gaps

- No prose guide dedicated to designing an ORM on top of `effect/sql`; the repository and resolver behavior has to be read from source and tests.
- The official docs sometimes use `effect/unstable/schema` / `effect/unstable/sql` import paths that differ from the 4.1.7 packages vendored here. Treat the vendored source as authoritative.
- No high-quality writeup on composing `Fragment` values into a custom typed builder; `Statement.ts` plus the driver tests are the best available reference.
