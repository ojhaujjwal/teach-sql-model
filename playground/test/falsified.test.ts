/**
 * A harness that cannot fail is decoration.
 *
 * These tests plant one bug and assert the harness catches it and only it —
 * the same idea as alchemy's skew fixture, where a rule proved from code the
 * prover reads wrongly must come back "Misread", not proved.
 */
import { describe, expect, it } from "@effect/vitest"
import { Arbitrary, Effect, Schema } from "effect"
import { SqlClient, SqlModel } from "effect/sql"
import { testRepository, testHistory, sanitizeValue, type Theorem } from "../repositoryPbt.js"
import { spec } from "./spec.js"

// The real repository, except delete silently does nothing.
const brokenDelete = {
  ...spec,
  build: (sql: SqlClient.SqlClient) =>
    spec.build(sql).pipe(
      Effect.map((repo) => ({
        ...repo,
        delete: () => Effect.void
      }))
    )
}

// The reason a falsified theorem carries, flattened for containment checks.
const reasonOf = (t: Theorem | undefined): string =>
  t?.verdict._tag === "Violated" ? t.verdict.reason.join("\n") : ""

describe("the harness catches broken repositories", () => {
  it.effect("a no-op delete fails exactly one property", () =>
    Effect.gen(function* () {
      const results = yield* testRepository(brokenDelete)
      const silent = results.find((r) => r.name === "no delete is silent")
      expect(silent?.verdict._tag).toBe("Violated")
      expect(reasonOf(silent)).toContain("delete was silent")
      for (const result of results) {
        if (result.name !== "no delete is silent") expect(result.verdict._tag).toBe("Proved")
      }
    }))

  it.effect("a no-op delete fails the history's model oracle", () =>
    Effect.gen(function* () {
      const results = yield* testHistory(brokenDelete)
      const oracle = results.find((r) => r.name === "the table always matches the commands recorded")
      expect(oracle?.verdict._tag).toBe("Violated")
      expect(reasonOf(oracle)).toContain("no command recorded it")
    }))

  it.prop(
    "the sanitizer rewrites every lone surrogate",
    [Arbitrary.schema(Schema.String)],
    ([value]) => !/[�-�]/.test(String(sanitizeValue(value)))
  )
})
