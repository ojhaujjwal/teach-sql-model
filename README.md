# Effect SQL — a course, built as a project

Six short lessons on Effect SQL — `Model.Class`, `SqlModel`, and `sql` fragments —
taught by building a small type-safe ORM against SQLite. Every lesson anchors new
concepts to TypeORM equivalents, and every claim is verified against the vendored
Effect source before it is taught.

| # | Lesson | Win |
|---|--------|-----|
| 01 | [One entity, six types](lessons/0001-one-entity-six-types.html) | TypeORM hides five types behind one entity class |
| 02 | [The repository is not magic](lessons/0002-repository-not-magic.html) | encode → execute → decode, no magic |
| 03 | [Fragments compose](lessons/0003-fragments-compose.html) | typed SQL fragments compose where strings do not |
| 04 | [The schema is the fixture](lessons/0004-the-schema-is-the-fixture.html) | the model derives the generators; one harness tests any repository |
| 05 | [The report is the contract](lessons/0005-the-report-is-the-contract.html) | verdicts, not booleans; the report is the failure message |
| 06 | [The query builder](lessons/0006-the-query-builder.html) | the model is the field registry; the builder meets the harness |

## The playground

```sh
cd playground
pnpm install
pnpm 0004     # run the property-based repository report
pnpm test     # vitest suite over the same theorems
```

The harness lives in `playground/repositoryPbt.ts`. To test your own repository,
`playground/test/spec.ts` is the only file you change: point `build`, `migrate`,
and the model at your tables.

## Vendored source of truth

- `repos/effect/` — Effect 4.1.7, committed in-tree. Lessons link into it.
- `repos/alchemy/` — not committed (large). Lesson 06 links to the pinned upstream
  commit instead; for local reading:

  ```sh
  git clone https://github.com/alchemy-run/alchemy repos/alchemy
  ```

Vendored repositories are read-only reference material. Application code imports
from normal package dependencies only.
