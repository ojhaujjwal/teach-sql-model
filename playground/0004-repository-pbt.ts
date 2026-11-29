/**
 * Lesson 0004 — Property-based repository tests.
 *
 * Run me:  pnpm 0004        (or: pnpm test — the vitest suite)
 *
 * Does Arbitrary work with Model.Class, and can a repository be tested
 * against a real db with generated values? Yes — `testRepository` in
 * repositoryPbt.ts runs a canary plus the CRUD lifecycle, one fresh
 * in-memory database per property run, and reports what it checked.
 * The vitest suite in test/ holds the same properties as real tests.
 */
import { Effect } from "effect"
import { SqlClient, SqlModel } from "effect/sql"
import { proved, render, testRepository } from "./repositoryPbt.js"
import { Group } from "./group.js"

const spec = {
  Model: Group,
  idColumn: "id",
  build: (sql: SqlClient.SqlClient) =>
    SqlModel.makeRepository(Group, {
      tableName: "groups",
      spanPrefix: "Groups",
      idColumn: "id"
    }).pipe(Effect.provideService(SqlClient.SqlClient, sql)),
  migrate: (sql: SqlClient.SqlClient) => Effect.asVoid(sql`
    CREATE TABLE groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      memberCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    )
  `), 
  runs: 100
} as const

const results = await Effect.runPromise(testRepository(spec))
console.log(render(results, "Group"))
process.exitCode = proved(results) ? 0 : 1
