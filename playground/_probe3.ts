/**
 * Falsification probe — the harness must catch broken repositories.
 *
 * The repo under test is the real makeRepository, except `delete` silently
 * does nothing. Expected: P3 comes back Violated, everything else Proved.
 */
import { Effect } from "effect"
import { SqlClient, SqlModel } from "effect/sql"
import { render, testRepository } from "./repositoryPbt.js"
import { Group } from "./group.js"

const spec = {
  Model: Group,
  idColumn: "id",
  build: (sql: SqlClient.SqlClient) =>
    SqlModel.makeRepository(Group, {
      tableName: "groups",
      spanPrefix: "Broken",
      idColumn: "id"
    }).pipe(
      Effect.provideService(SqlClient.SqlClient, sql),
      Effect.map((repo) => ({
        ...repo,
        delete: () => Effect.void
      }))
    ),
  migrate: (sql: SqlClient.SqlClient) => Effect.asVoid(sql`
    CREATE TABLE groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      memberCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    )
  `), 
  runs: 5
} as const

const results = await Effect.runPromise(testRepository(spec))
console.log(render(results, "Group (delete does nothing)"))
const broken = results.find((r) => r.name === "no delete is silent")
console.log(`\nharness caught the broken delete: ${broken?.verdict._tag === "Violated"}`)
