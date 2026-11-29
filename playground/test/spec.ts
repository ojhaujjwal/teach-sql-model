/**
 * The GroupRepository under test: one spec shared by every suite.
 *
 * `build` is the seam — point it at your own repository and the same
 * properties run against it. `findAll` and `invariants` are the history
 * runner's read-back seam and the rules the table must keep.
 */
import { Effect, Schema } from "effect"
import { SqlClient, SqlModel, SqlSchema } from "effect/sql"
import type { HistorySpec } from "../repositoryPbt.js"
import { Group } from "../group.js"

export const spec: HistorySpec<typeof Group, "id"> = {
  Model: Group,
  idColumn: "id",
  build: (sql) =>
    SqlModel.makeRepository(Group, {
      tableName: "groups",
      spanPrefix: "Groups",
      idColumn: "id"
    }).pipe(Effect.provideService(SqlClient.SqlClient, sql)),
  migrate: (sql) =>
    Effect.asVoid(sql`
      CREATE TABLE groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        memberCount INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL
      )
    `),
  findAll: (sql) =>
    SqlSchema.findAll({
      Request: Schema.Void,
      Result: Group,
      execute: () => sql`select * from groups`
    })(),
  invariants: [
    {
      // The PRIMARY KEY is the model's own guarantee. Ids are client-supplied
      // on insert (the uuid constructor default fires only via makeEffect),
      // so uuid-shape is NOT an invariant — uniqueness is.
      name: "ids are unique",
      check: (rows) => new Set(rows.map((row) => row.id)).size === rows.length
    },
    {
      name: "memberCount is never negative",
      // Guaranteed by the model — memberCount is select-only, so no command
      // can write it. Declared anyway: an assumption worth writing down.
      check: (rows) => rows.every((row) => Number(row.memberCount) >= 0)
    },
    {
      name: "no name outgrows the sanitizer's 128 characters",
      // Same idea: the sanitizer is an assumption of the harness. Here it is,
      // executable, where a violation would name itself.
      check: (rows) => rows.every((row) => String(row.name).length <= 128)
    }
  ],
  runs: 10
}
