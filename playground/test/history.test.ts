/**
 * GroupRepository — generated histories.
 *
 * Random insert/update/delete sequences fold over one fresh database.
 * The model oracle (P6) replays what the commands recorded and compares it
 * with the table after every step; the declared invariants (P5) are the
 * rules the table must keep at every step.
 */
import { describe, expect, beforeAll } from "vitest"
import { it } from "@effect/vitest"
import { Effect } from "effect"
import { testHistory, type Theorem } from "../repositoryPbt.js"
import { spec } from "./spec.js"

let results: ReadonlyArray<Theorem>

beforeAll(async () => {
  results = await Effect.runPromise(testHistory(spec))
}, 120_000)

const theorem = (name: string): Theorem => {
  const result = results.find((r) => r.name === name)
  if (result === undefined) throw new Error(`theorem "${name}" did not run`)
  return result
}

describe("GroupRepository histories", () => {
  it("canary: a plain draft stores and reads back", () => {
    expect(theorem("canary: a plain draft stores and reads back").verdict._tag).toBe("Proved")
  })

  it("the table always matches the commands recorded", () => {
    const t = theorem("the table always matches the commands recorded")
    if (t.verdict._tag === "Violated") console.log(t.verdict.reason.join("\n"))
    expect(t.verdict._tag).toBe("Proved")
  })

  it("no history breaks a declared invariant", () => {
    expect(theorem("no history breaks a declared invariant").verdict._tag).toBe("Proved")
  })
})
