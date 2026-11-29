/**
 * Scratch for the next lesson: a type-safe query builder over sql fragments.
 *
 * TypeORM:  repo.find({ where: { memberCount: MoreThan(5) }, order: {...}, take: 2 })
 * Here:     the model is the field registry. Field names are checked against the
 *           model's decoded keys, values are checked against the model's decoded
 *           field types and encoded through the field's own schema (the lesson 02
 *           boundary, per column), conditions are Fragments, and find decodes rows
 *           back through the model.
 *
 * Run me:  npx tsx query-builder.ts
 */
import { Arbitrary, Effect, Schema } from "effect"
import type { Model } from "effect/schema"
import { SqlClient, SqlSchema, Statement } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { Group } from "./group.js"
import { sanitizeValue } from "./repositoryPbt.js"

/**
 * The builder: one object per (client, model, table).
 *
 * Field names are checked against `keyof S["Type"]` — the model's decoded
 * keys — so a typo is a compile error. Values are checked against the model's
 * decoded field types, then encoded through the field's own schema before
 * binding: parameters cross the lesson 02 boundary too.
 */
export const builder = <S extends Model.Any & {
  readonly fields: { readonly [x: PropertyKey]: Schema.ConstraintEncoder<unknown, never> }
}>(sql: SqlClient.SqlClient, model: S, tableName: string) => ({
  eq: <K extends keyof S["Type"] & string>(field: K, value: S["Type"][K]): Statement.Fragment =>
    sql`${sql(field)} = ${Schema.encodeSync(model.fields[field])(value)}`,

  gt: <K extends keyof S["Type"] & string>(field: K, value: S["Type"][K]): Statement.Fragment =>
    sql`${sql(field)} > ${Schema.encodeSync(model.fields[field])(value)}`,

  in: <K extends keyof S["Type"] & string>(field: K, values: ReadonlyArray<S["Type"][K]>): Statement.Fragment =>
    sql.in(field, values.map((value) => Schema.encodeSync(model.fields[field])(value))),

  /**
   * Typed find: conditions compose as fragments (lesson 03), rows decode
   * through the model — `Result: model` is the whole decode step.
   */
  find: (options: {
    readonly where?: ReadonlyArray<Statement.Fragment>
    readonly order?: { readonly field: keyof S["Type"] & string; readonly direction?: "ASC" | "DESC" }
    readonly limit?: number
  }) => {
    const where = options.where !== undefined && options.where.length > 0 ? sql`where ${sql.and(options.where)}` : sql``
    const order = options.order !== undefined
      ? sql`order by ${sql(options.order.field)} ${options.order.direction === "DESC" ? sql`desc` : sql`asc`}`
      : sql``
    const limit = options.limit !== undefined ? sql`limit ${options.limit}` : sql``
    return SqlSchema.findAll({
      Request: Schema.Struct({}),
      Result: model,
      execute: () => sql`select * from ${sql(tableName)} ${where} ${order} ${limit}`
    })({})
  }
})

const program = Effect.gen(function*() {
  const sql = yield* SqlClient.SqlClient

  yield* sql`CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    memberCount INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  )`

  const createdAt = new Date().toISOString()
  for (const [name, count] of [["Engineering", 5], ["Design", 2], ["Operations", 0]] as const) {
    yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${name}, ${count}, ${createdAt})`
  }

  const q = builder(sql, Group, "groups")

  // Compile-time proofs — type errors only, never run (pnpm check enforces them):
  const typeChecks = () => {
    // @ts-expect-error — the model has no "nmae" field
    const oops = q.eq("nmae", "x")
    // @ts-expect-error — memberCount is a number
    const oops2 = q.eq("memberCount", "five")
    return [oops, oops2]
  }
  void typeChecks

  // Conditions are values (lesson 03), now with checked names and encoded values.
  // A bare Fragment has no .compile — embed it in a statement first.
  console.log("eq compiles to:", sql`select * from groups where ${q.eq("name", "Engineering")}`.compile())

  const engineering = yield* q.find({ where: [q.eq("name", "Engineering")] })
  console.log("\nfind({ where: [eq(name, Engineering)] }) ->", engineering.map((r) => r.name))

  const big = yield* q.find({
    where: [q.gt("memberCount", 0)],
    order: { field: "memberCount", direction: "DESC" },
    limit: 2
  })
  console.log("gt + order + limit ->", big.map((r) => [r.name, r.memberCount]))

  const picked = yield* q.find({ where: [q.in("name", ["Engineering", "Design", "nobody"])] })
  console.log("in(...) ->", picked.map((r) => r.name))

  // The lesson 04 move applies to the builder: find is a where-compiler, and
  // the oracle is plain filter over the drafts.
  const drafts = yield* Effect.orDie(Arbitrary.sampleEffect(
    Arbitrary.map(Arbitrary.schema(Group.insert), sanitizeValue),
    { count: 12 }
  ))
  const inserted: Array<{ readonly id: string; readonly name: string }> = []
  for (const draft of drafts) {
    const row = yield* Effect.orDie(Schema.encodeEffect(Group.insert)(draft))
    // A fresh id per insert: the generator's ids shrink to degenerate values
    // ("", "-1", "??") that collide on the primary key — the draft's id is
    // setup, not something under test. Same move as the harness's newId.
    // memberCount is select-only: the insert encoding does not carry it, the
    // table default fills it with 0.
    const id = crypto.randomUUID()
    inserted.push({ id, name: String(row.name) })
    yield* sql`insert into groups (id, name, memberCount, createdAt) values (${id}, ${row.name}, 0, ${row.createdAt})`
  }
  const probe = inserted[3]
  const found = yield* q.find({ where: [q.eq("name", probe.name)] })
  const expected = inserted.filter((d) => d.name === probe.name).map((d) => d.id).sort()
  const actual = found.map((r) => r.id).sort()
  console.log("\nP7 (eq round-trip over 12 generated drafts):", JSON.stringify(actual) === JSON.stringify(expected) ? "held" : "FAILED")
})

await Effect.runPromise(
  program.pipe(Effect.provide(SqliteClient.layer({ filename: ":memory:" })))
)
