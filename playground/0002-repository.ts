/**
 * Lesson 0002 — The repository is not magic.
 *
 * Run me:  pnpm 0002
 *
 * `makeRepository` builds four operations. Each one does three steps:
 * encode the request, run a SQL fragment, decode the rows.
 * This file runs all four, prints a compiled fragment,
 * then builds a fifth query by hand with the same three steps.
 */
import { Effect, Schema } from "effect"
import { SqlClient, SqlModel, SqlSchema } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Model } from "effect/schema"

const GroupId = Schema.String.pipe(Schema.brand("GroupId"))

export class Group extends Model.Class<Group>("Group")({
  // TypeORM: @PrimaryGeneratedColumn("uuid")
  id: Model.UuidV4Insert(GroupId),

  // TypeORM: @Column()
  name: Schema.NonEmptyString,

  // TypeORM: a column with DEFAULT 0, filled by the database.
  // select-only: the model can read it, never write it.
  memberCount: Model.Field({ select: Schema.Int }),

  // TypeORM: @CreateDateColumn()
  createdAt: Model.DateTimeInsert
}) {}

const program = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  // Migrations are out of scope. One raw fragment creates the table.
  yield* sql`CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    memberCount INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  )`

  const repo = yield* SqlModel.makeRepository(Group, {
    tableName: "groups",
    spanPrefix: "Groups",
    idColumn: "id"
  })

  // 1. insert — Request: Group.insert, Result: Group.
  //    `makeEffect` fills id and createdAt. The DB default fills memberCount.
  const draft = yield* Group.insert.makeEffect({ name: "Engineering" })
  const saved = yield* repo.insert(draft)
  console.log("\nrepo.insert(draft) returned the decoded row:")
  console.log(saved)

  // 2. update — Request: Group.update. `id` rides in WHERE, never in SET.
  const patch = yield* Group.update.makeEffect({ id: saved.id, name: "Platform" })
  const updated = yield* repo.update(patch)
  console.log("\nrepo.update(patch) returned:")
  console.log(updated)

  // 3. findById — Request: the id field schema.
  const found = yield* repo.findById(saved.id)
  console.log("\nrepo.findById(id) returned:")
  console.log(found)

  // A fragment compiles to parameterized text. Print it when in doubt.
  const name = "Platform"
  const [text, params] = sql`select * from groups where name = ${name}`.compile()
  console.log("\nA fragment is just parameterized text:")
  console.log("    " + text)
  console.log("    params:", params)

  // 4. Yours now: any query the repository does not cover.
  //    Same three steps `makeRepository` uses inside.
  const findByName = SqlSchema.findAll({
    Request: Schema.String,
    Result: Group,
    execute: (n) => sql`select * from groups where name = ${n}`
  })
  const rows = yield* findByName(name)
  console.log("\nHand-rolled findByName decoded the rows into Group:")
  console.log(rows)

  // 5. delete, then watch findById fail with a typed error, not null.
  yield* repo.delete(saved.id)
  const after = yield* repo.findById(saved.id).pipe(
    Effect.catchTag("NoSuchElementError", () => Effect.succeed("NoSuchElementError — the row is gone"))
  )
  console.log("\nAfter repo.delete, findById produces:")
  console.log(after)

  console.log("\nFour fragments and one you wrote. That is the whole magic.\n")
})

await Effect.runPromise(
  program.pipe(Effect.provide(SqliteClient.layer({ filename: ":memory:" })))
)
