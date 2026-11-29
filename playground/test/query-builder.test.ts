/**
 * The query builder — the model is the field registry.
 *
 * The compile proofs (a typo'd field, a mistyped value) live in the lesson
 * runner, where pnpm check enforces them. This suite holds the runtime
 * theorems: find decodes through the model, and find(eq) agrees with the
 * filter oracle over generated states.
 */
import { describe, expect } from "vitest"
import { it } from "@effect/vitest"
import { Arbitrary, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { builder } from "../queryBuilder.js"
import { Group } from "../group.js"
import { sanitizeValue } from "../repositoryPbt.js"

const migrate = (sql: SqlClient.SqlClient) => Effect.asVoid(sql`
  CREATE TABLE groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    memberCount INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL
  )
`)

const intMod = (mod: number) => Arbitrary.map(Arbitrary.schema(Schema.Int), (n) => Math.abs(Math.trunc(n)) % mod)

// A generated table state: sanitized names, a count per row, a probe index.
const stateGen = Arbitrary.map(
  Arbitrary.all({
    rows: Arbitrary.array(
      Arbitrary.map(
        Arbitrary.all({ draft: Arbitrary.map(Arbitrary.schema(Group.insert), sanitizeValue), count: intMod(10) }),
        ({ draft, count }) => ({ name: String(draft.name), count })
      ),
      { minLength: 3, maxLength: 8 }
    ),
    pick: intMod(8)
  }),
  ({ rows, pick }) => ({ rows, pick })
)

describe("the query builder", () => {
  it.effect("find decodes rows through the model", () =>
    Effect.gen(function* () {
      const context = yield* Effect.orDie(Layer.build(SqliteClient.layer({ filename: ":memory:" })))
      const sql = Context.get(context, SqlClient.SqlClient)
      yield* Effect.orDie(migrate(sql))
      const q = builder(sql, Group, "groups")
      yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${"a"}, 3, ${new Date().toISOString()})`
      yield* sql`insert into groups (id, name, memberCount, createdAt) values (${crypto.randomUUID()}, ${"b"}, 0, ${new Date().toISOString()})`

      const rows = yield* q.find({ where: [q.gt("memberCount", 0)] })
      expect(rows.map((r) => r.name)).toEqual(["a"])
      expect(rows[0].memberCount).toBe(3)

      const both = yield* q.find({ where: [q.in("name", ["a", "b", "nobody"])] })
      expect(both.map((r) => r.name).sort()).toEqual(["a", "b"])
    }))

  it.effect.prop(
    "find(eq) returns exactly the rows the filter oracle predicts",
    [stateGen],
    ([{ rows: drafts, pick }]) =>
      Effect.gen(function* () {
        const context = yield* Effect.orDie(Layer.build(SqliteClient.layer({ filename: ":memory:" })))
        const sql = Context.get(context, SqlClient.SqlClient)
        yield* Effect.orDie(migrate(sql))
        const q = builder(sql, Group, "groups")

        const inserted: Array<{ readonly id: string; readonly name: string; readonly count: number }> = []
        for (const draft of drafts) {
          const id = crypto.randomUUID()
          inserted.push({ id, name: draft.name, count: draft.count })
          yield* sql`insert into groups (id, name, memberCount, createdAt) values (${id}, ${draft.name}, ${draft.count}, ${new Date().toISOString()})`
        }

        const target = inserted[pick % inserted.length]
        const found = yield* q.find({ where: [q.eq("memberCount", target.count)] })
        const predicted = inserted.filter((r) => r.count === target.count).map((r) => r.id).sort()
        expect(found.map((r) => r.id).sort()).toEqual(predicted)
      })
  )
})
