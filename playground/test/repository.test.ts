/**
 * GroupRepository — the CRUD contract, checked with generated values.
 *
 * The harness runs once in beforeAll. Every test below asserts one
 * theorem's verdict; the names are the theorems.
 */
import { it, describe, expect, beforeAll } from "@effect/vitest"
import { Arbitrary, Context, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import { testRepository, verify, type Theorem } from "../repositoryPbt.js"
import { Group } from "../group.js"
import { spec } from "./spec.js"

let results: ReadonlyArray<Theorem>

beforeAll(async () => {
  results = await Effect.runPromise(testRepository(spec))
}, 120_000)

const theorem = (name: string): Theorem => {
  const result = results.find((r) => r.name === name)
  if (result === undefined) throw new Error(`theorem "${name}" did not run`)
  return result
}

describe("GroupRepository theorems", () => {
  it("canary: a plain draft stores and reads back", () => {
    expect(theorem("canary: a plain draft stores and reads back").verdict._tag).toBe("Proved")
  })

  it("no insert loses a field at the encoded boundary", () => {
    expect(theorem("no insert loses a field at the encoded boundary").verdict._tag).toBe("Proved")
  })

  it("no update touches anything but the patch", () => {
    expect(theorem("no update touches anything but the patch").verdict._tag).toBe("Proved")
  })

  it("no delete is silent", () => {
    expect(theorem("no delete is silent").verdict._tag).toBe("Proved")
  })

  it("no insertVoid drops a field", () => {
    expect(theorem("no insertVoid drops a field").verdict._tag).toBe("Proved")
  })

  it("reports what it checked", () => {
    for (const t of results) {
      expect(t.runs).toBeGreaterThan(0)
      expect(t.scope).toBe("full")
      expect(t.verdict._tag).toBe("Proved")
    }
  })

  it.effect("the same suite as one verify — a failure carries the rendered report", () =>
    testRepository(spec).pipe(Effect.flatMap(verify))
  )

  it.effect.prop(
    "the same P1, written by hand — the harness is not magic",
    [Arbitrary.schema(Group.insert)],
    ([draft]) =>
      Effect.gen(function* () {
        const context = yield* Layer.build(SqliteClient.layer({ filename: ":memory:" }))
        const sql = Context.get(context, SqlClient.SqlClient)
        // A migrate or build that fails is a bug in the spec, not a result —
        // same as the harness's scoped helper. This keeps the test's R to Scope.
        yield* Effect.orDie(Effect.provideService(spec.migrate(sql), SqlClient.SqlClient, sql))
        const repo = yield* Effect.orDie(Effect.provideService(spec.build(sql), SqlClient.SqlClient, sql))
        const saved = yield* repo.insert(draft)
        const found = yield* repo.findById(saved.id)
        const encSaved = yield* Effect.orDie(Schema.encodeEffect(Group)(saved))
        const encFound = yield* Effect.orDie(Schema.encodeEffect(Group)(found))
        return JSON.stringify(encSaved) === JSON.stringify(encFound)
      })
  )
})
