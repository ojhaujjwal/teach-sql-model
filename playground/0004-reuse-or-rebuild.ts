/**
 * Lesson 0004 — Reuse or rebuild.
 *
 * Run me:  pnpm 0004
 *
 * The decision in miniature: keep `makeRepository` for CRUD, write your own
 * queries for everything else, and expose both through one service shape.
 * The new piece is a projection: the `Result` schema can be smaller than
 * the model. That seam is where your own ORM begins.
 */
import { Effect, Schema } from "effect"
import { SqlClient, SqlModel, SqlSchema } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Model } from "effect/schema"

const GroupId = Schema.String.pipe(Schema.brand("GroupId"))

export class Group extends Model.Class<Group>("Group")({
  id: Model.UuidV4Insert(GroupId),
  name: Schema.NonEmptyString,
  memberCount: Model.Field({ select: Schema.Int }),
  createdAt: Model.DateTimeInsert
}) {}

// A projection: three of four columns, decoded into a smaller type.
// This is not a Model.Class. Any schema can be a `Result`.
export class GroupSummary extends Schema.Class<GroupSummary>("GroupSummary")({
  id: GroupId,
  name: Schema.String,
  memberCount: Schema.Int
}) {}

const program = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  yield* sql`CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    memberCount INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  )`

  // REUSE: CRUD comes from makeRepository. Lesson 02 read all of it.
  const repo = yield* SqlModel.makeRepository(Group, {
    tableName: "groups",
    spanPrefix: "Groups",
    idColumn: "id"
  })

  const draft = yield* Group.insert.makeEffect({ name: "Engineering" })
  const saved = yield* repo.insert(draft)
  yield* repo.insert(yield* Group.insert.makeEffect({ name: "Design" }))
  yield* repo.insert(yield* Group.insert.makeEffect({ name: "Operations" }))

  // The void twin: update without decoding the returned row.
  yield* repo.updateVoid(yield* Group.update.makeEffect({ id: saved.id, name: "Platform" }))
  console.log("\nrepo.updateVoid(patch) returned void. CRUD was free.")

  // REBUILD: a projection the repository does not cover.
  // Same three steps as always: encode request, run fragment, decode rows.
  const listSummaries = SqlSchema.findAll({
    Request: Schema.Void,
    Result: GroupSummary,
    execute: () => sql`select id, name, memberCount from groups order by name`
  })

  const summaries = yield* listSummaries()
  console.log("\nlistSummaries() decoded rows into GroupSummary:")
  console.log(summaries)

  // Mixed use: the hand-written query composes with repo results.
  const renamed = yield* repo.findById(saved.id)
  console.log("\nrepo.findById after updateVoid shows the rename:")
  console.log(renamed)

  console.log("\nReuse the CRUD. Rebuild the surface. One service hides the split.\n")
})

await Effect.runPromise(
  program.pipe(Effect.provide(SqliteClient.layer({ filename: ":memory:" })))
)
