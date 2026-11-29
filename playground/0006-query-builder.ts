/**
 * Lesson 0006 — A type-safe query builder.
 *
 * Run me:  pnpm 0006        (or: pnpm test — the vitest suite)
 *
 * TypeORM's query builder takes strings and operator objects. Here the model
 * is the field registry: names and values are checked at the call site, values
 * cross the encode boundary per field, and find decodes through the model.
 * Then the lesson 04 move turns on the builder itself:
 *
 *   P7  find(eq) returns exactly the rows whose field equals the value
 *   P8  find(gt) returns exactly the rows whose field exceeds it
 *
 * The oracle is plain filter over the inserted rows — never a second query.
 */
import { Arbitrary, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { builder } from "./queryBuilder.js"
import { Group } from "./group.js"
import { sanitizeValue } from "./repositoryPbt.js"
import { proved, render, type Theorem, type Verdict } from "./repositoryPbt.js"

const intMod = (mod: number) => Arbitrary.map(Arbitrary.schema(Schema.Int), (n) => Math.abs(Math.trunc(n)) % mod)

// A generated table state: names from the model's insert variant (sanitized),
// member counts from a plain int, and which row + operator to probe with.
interface State {
  readonly rows: ReadonlyArray<{ readonly name: string; readonly count: number }>
  readonly pick: number
  readonly op: number
}

const stateGen: Arbitrary.Arbitrary<State> = Arbitrary.map(
  Arbitrary.all({
    rows: Arbitrary.array(
      Arbitrary.map(
        Arbitrary.all({ draft: Arbitrary.map(Arbitrary.schema(Group.insert), sanitizeValue), count: intMod(10) }),
        ({ draft, count }) => ({ name: String(draft.name), count })
      ),
      { minLength: 3, maxLength: 8 }
    ),
    pick: intMod(8),
    op: intMod(2)
  }),
  ({ rows, pick, op }) => ({ rows, pick, op })
)

// The property: a fresh in-memory database per run, the generated state
// inserted with fresh ids, find compared with the filter oracle both ways.
const property = (state: State): Effect.Effect<boolean, unknown, never> =>
  Effect.scoped(Effect.gen(function*() {
    const context = yield* Effect.orDie(Layer.build(SqliteClient.layer({ filename: ":memory:" })))
    const client = Context.get(context, SqlClient.SqlClient)
    yield* Effect.orDie(client`CREATE TABLE groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      memberCount INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    )`)
    const q = builder(client, Group, "groups")

    const inserted: Array<{ readonly id: string; readonly name: string; readonly count: number }> = []
    for (const row of state.rows) {
      const id = crypto.randomUUID()
      inserted.push({ id, name: row.name, count: row.count })
      yield* client`insert into groups (id, name, memberCount, createdAt) values (${id}, ${row.name}, ${row.count}, ${new Date().toISOString()})`
    }

    const target = inserted[state.pick % inserted.length]
    const condition = state.op === 0 ? q.eq("memberCount", target.count) : q.gt("memberCount", target.count)
    const found = yield* q.find({ where: [condition] }).pipe(Effect.provideService(SqlClient.SqlClient, client))
    const predicted = inserted
      .filter((r) => (state.op === 0 ? r.count === target.count : r.count > target.count))
      .map((r) => r.id)
      .sort()
    const actual = found.map((r) => r.id).sort()
    if (JSON.stringify(actual) !== JSON.stringify(predicted)) {
      return yield* Effect.fail(
        `${state.op === 0 ? "eq" : "gt"}(${target.count}): find returned ${actual.length} row(s), the oracle predicts ${predicted.length}`
      )
    }
    return true
  }))

// Score a CheckResult into the report's Theorem shape — the harness's own move.
const describeFailure = (failure: Arbitrary.PropertyFailure<unknown>): string => {
  if (failure._tag === "ReturnedFalse") return "the property returned false"
  const error = failure.error
  if (typeof error === "string") return error
  if (error instanceof Error) return error.message
  return JSON.stringify(error)
}

const score = (name: string) => (result: Arbitrary.CheckResult<any, unknown>): Theorem => {
  const verdict: Verdict = (() => {
    switch (result._tag) {
      case "Passed":
        return { _tag: "Proved" }
      case "Falsified": {
        const rows: Array<readonly [string, string]> = [
          ["input", JSON.stringify(result.shrunkInput)],
          ["reason", describeFailure(result.failure)],
          ["replay", JSON.stringify(result.replay)]
        ]
        const width = Math.max(...rows.map(([label]) => label.length))
        return { _tag: "Violated", reason: rows.map(([label, value]) => `${label.padEnd(width)}  ${value}`) }
      }
      case "Exhausted":
        return { _tag: "Exhausted", discards: result.discards, seed: String(result.seed) }
      case "ReplayMismatch":
        return { _tag: "Violated", reason: [`replay mismatch: ${result.reason}`] }
    }
  })()
  return {
    name,
    verdict,
    runs: "runs" in result ? result.runs : 0,
    discards: "discards" in result ? result.discards : 0,
    shrinks: result._tag === "Falsified" ? result.shrinks : 0,
    sanitized: 0,
    scope: "narrowed"
  }
}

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

  // A bare Fragment has no .compile — embed it in a statement first.
  console.log("eq compiles to:", sql`select * from groups where ${q.eq("name", "Engineering")}`.compile())

  const engineering = yield* q.find({ where: [q.eq("name", "Engineering")] })
  console.log("find({ where: [eq(name, Engineering)] }) ->", engineering.map((r) => r.name))

  const big = yield* q.find({
    where: [q.gt("memberCount", 0)],
    order: { field: "memberCount", direction: "DESC" },
    limit: 2
  })
  console.log("gt + order + limit ->", big.map((r) => [r.name, r.memberCount]))

  const picked = yield* q.find({ where: [q.in("name", ["Engineering", "Design", "nobody"])] })
  console.log("in(...) ->", picked.map((r) => r.name))

  // The properties, scored into the report.
  const p7 = yield* Effect.map(Arbitrary.checkEffect(stateGen, property, { runs: 15, maxDiscards: 50_000 }), score(
    "find(eq) returns exactly the rows the oracle predicts"
  ))
  const p8 = yield* Effect.map(Arbitrary.checkEffect(stateGen, property, { runs: 15, maxDiscards: 50_000 }), score(
    "find(gt) returns exactly the rows the oracle predicts"
  ))

  const results = [p7, p8]
  console.log("\n" + render(results, "Group query builder"))
  process.exitCode = proved(results) ? 0 : 1
})

await Effect.runPromise(
  program.pipe(Effect.provide(SqliteClient.layer({ filename: ":memory:" })))
)
