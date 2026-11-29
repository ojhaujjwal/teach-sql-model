/**
 * Lesson 0003 — Fragments compose.
 *
 * Run me:  pnpm 0003
 *
 * In TypeORM the query builder takes strings: `where("task.title = :t", { t })`.
 * Fragments take structure. Values become parameters, names become escaped
 * identifiers, and fragments nest inside other fragments. This file prints
 * the compiled SQL at each step, so nothing is hidden.
 */
import { Effect, Schema } from "effect"
import { SqlClient, SqlSchema } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Model } from "effect/schema"

const GroupId = Schema.String.pipe(Schema.brand("GroupId"))

export class Group extends Model.Class<Group>("Group")({
  id: Model.UuidV4Insert(GroupId),
  name: Schema.NonEmptyString,
  memberCount: Model.Field({ select: Schema.Int }),
  createdAt: Model.DateTimeInsert
}) {}

const program = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  yield* sql`CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    memberCount INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  )`

  // Seed data. Interpolated values become bound parameters, never raw SQL.
  const createdAt = new Date().toISOString()
  yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${"Engineering"}, ${5}, ${createdAt})`
  yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${"Design"}, ${2}, ${createdAt})`
  yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${"Operations"}, ${0}, ${createdAt})`

  // 1. A fragment is a value. It compiles to text plus parameters.
  const name = "Engineering"
  const clause = sql`name = ${name}`
  console.log("\nsql`name = ${name}` compiles to:")
  console.log("   ", sql`${clause}`.compile())

  // 2. Fragments nest. `sql("name")` is an escaped identifier.
  //    `sql.in(titles)` is a parameter list.
  const titles = ["Engineering", "Design"]
  const minCount = 2
  const where = sql.and([
    sql`${sql("name")} in ${sql.in(titles)}`,
    sql`memberCount >= ${minCount}`
  ])
  console.log("\nsql.and([name in ?, memberCount >= ?]) compiles to:")
  console.log("   ", sql`select * from ${sql("groups")} where ${where}`.compile())

  const search = SqlSchema.findAll({
    Request: Schema.Struct({
      titles: Schema.Array(Schema.String),
      minCount: Schema.Int
    }),
    Result: Group,
    execute: ({ titles: t, minCount: m }) => sql`
      select * from ${sql("groups")}
      where ${sql.and([
        sql`${sql("name")} in ${sql.in(t)}`,
        sql`memberCount >= ${m}`
      ])}`
  })

  const rows = yield* search({ titles, minCount })
  console.log("\nsearch({ titles, minCount }) decoded rows:")
  console.log(rows)

  // 3. Empty edge cases are safe by design. Predict both lines, then run.
  console.log("\nsql.and([]) compiles to:")
  console.log("   ", sql`${sql.and([])}`.compile())
  console.log("sql.in(\"name\", []) compiles to:")
  console.log("   ", sql`${sql.in("name", [])}`.compile())

  // 4. Dialects: the lesson 02 repository used `onDialectOrElse` to pick
  //    `returning *` on sqlite and a two-statement trick on mysql.
  const branch = sql.onDialectOrElse({
    sqlite: () => "sqlite branch: `returning *`",
    orElse: () => "orElse branch: portable SQL"
  })
  console.log("\nonDialectOrElse picked:", branch)
  console.log("\nConditions are values now. Compose them, print them, ship them.\n")
})

await Effect.runPromise(
  program.pipe(Effect.provide(SqliteClient.layer({ filename: ":memory:" })))
)
