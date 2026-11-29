# Mission: Effect Schema-backed ORM for a real project

## Why

You are building a small, type-safe ORM as a real dependency for a project. You already know Effect Schema well; the gaps are `Model.Class`, `SqlModel`, and how the `sql` fragment builder turns schemas into typed repositories and queries.

## Success looks like

- Define a `Model.Class` and predict, without running code, which fields appear in `select`, `insert`, `update`, and the three JSON variants.
- Build a working repository over SQLite using `SqlModel.makeRepository`, knowing exactly which SQL and schemas it generates.
- Compose `sql` fragments (`sql.insert`, `sql.update`, `sql.and`, `sql.in`, `onDialectOrElse`) safely, and decode rows with `SqlSchema`.
- Decide, with evidence, which parts of your ORM to reuse from `SqlModel` and which to write yourself.

## Constraints

- Database: SQLite first, via `@effect/sql-sqlite-node` (in-memory for fast feedback).
- Effect version: 4.1.7, matching the vendored source in `repos/effect`.
- Strong prior experience with Effect Schema; no need to re-teach `Schema.Struct`, decoding, or branded types.
- Lessons must be short and completable in one sitting.

## Out of scope

- A full Kysely-style query DSL, joins, relations, and migrations.
- Postgres/MySQL dialect support (revisit only after the SQLite model is solid).
- General Effect fundamentals (services, layers, error handling) beyond what the ORM needs.
