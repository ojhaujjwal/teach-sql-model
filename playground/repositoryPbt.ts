/**
 * Property-based integration tests for a `SqlModel` repository.
 *
 * `testRepository` checks single commands against a real database:
 *
 *   P1  no insert loses a field at the encoded boundary
 *   P2  no update touches anything but the patch
 *   P3  no delete is silent
 *   P4  no insertVoid drops a field
 *
 * `testHistory` checks generated command sequences over one database:
 *
 *   P5  no history breaks a declared invariant
 *   P6  the table always matches the commands recorded
 *
 * A canary run comes first: one plain draft is stored and read back, so a
 * migrate that does not match the model fails loudly before the generated
 * runs, instead of as four confusing property failures.
 *
 * Every property evaluation builds a fresh in-memory SQLite database inside
 * its own scope, so generated values cannot collide across runs. Each theorem
 * comes back with a verdict — proved, violated (with the shrunk input and the
 * reason), exhausted (nothing was checked), or blocked (the canary failed, so
 * every theorem below it says nothing). `render` prints the report: one
 * theorem after another, then the assumptions. `proved` asks a report;
 * `verify` fails with it — the shape a test wants.
 *
 * Two caveats, both measured (see probe-arbitrary.ts):
 *  - `Arbitrary.schema` respects Schema checks (NonEmptyString produced zero
 *    empty strings in 2000 samples), but it happily produces lone surrogates
 *    and dates near year +/-200000. Schema-valid, database-hostile. The
 *    default sanitizer rewrites hostile values instead of discarding them,
 *    so the discard budget is never at risk. Pass `sanitize` to replace it,
 *    or `refineInsert` / `refineUpdate` to narrow further (this narrows the
 *    checked space: the result reports `scope: "narrowed"`).
 *  - Models with `DateTimeUpdate` columns change on update by design. Pass
 *    `ignoreUnchanged` to exempt those keys from the P2 unchanged check.
 */
import { Arbitrary, Context, Data, DateTime, Effect, Layer, Schema } from "effect"
import { SqlClient, SqlModel } from "effect/sql"
import { SqliteClient } from "@effect/sql-sqlite-node"
import type { Model } from "effect/schema"

/**
 * What the harness needs from a model, on top of `Model.Any`.
 *
 * `Model.Any` extends `Schema.Top`, which erases the encoded shape and the
 * service requirements to `unknown`. That is honest for an existential type
 * and useless for a runner: the harness cannot provide `unknown` services.
 * Every concrete `Model.Class` class has `never` services and encodes rows
 * to a record, so the harness's functions demand exactly that. A model that
 * needs decoding or encoding services cannot be run here, and the type says
 * so at the door.
 */
type ConcreteModel = Model.Any & {
  readonly Encoded: Record<string, any>
  readonly DecodingServices: never
  readonly EncodingServices: never
  readonly insert: { readonly Encoded: Record<string, any>; readonly EncodingServices: never }
  readonly update: { readonly Encoded: Record<string, any>; readonly EncodingServices: never }
}

/**
 * The contract under test, derived from `SqlModel.makeRepository`'s own
 * return type, so it cannot drift from Effect.
 *
 * `Widen` keeps the method set and the parameters, and narrows the channels
 * to what the harness can honour: errors to `unknown` (a hand-rolled
 * repository may fail with its own error types) and the service requirement
 * to `never` (the harness runs the repository with a `SqlClient` value and
 * nothing else, so a repository that demands more services is out of
 * contract, not silently unrunnable).
 */
type Derived<S extends ConcreteModel, Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string> =
  Effect.Success<ReturnType<typeof SqlModel.makeRepository<S, Id>>>

type Widen<R> = {
  [K in keyof R]: R[K] extends (...args: infer Args) => Effect.Effect<infer A, any, any>
    ? (...args: Args) => Effect.Effect<A, unknown, never>
    : R[K]
}

export type Repository<S extends ConcreteModel, Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string> = Widen<Derived<S, Id>>

/** How much of the model's value space a theorem checked. */
export type Scope = "full" | "narrowed"

/**
 * What a check came back as, after alchemy's Prove verdicts:
 *
 *   Proved     held for every run
 *   Violated   a run failed — the reason carries the shrunk input
 *   Exhausted  nothing was checked: the generator discarded every candidate
 *   Blocked    the canary failed, so every theorem below it says nothing
 */
export type Verdict =
  | { readonly _tag: "Proved" }
  | { readonly _tag: "Violated"; readonly reason: ReadonlyArray<string> }
  | { readonly _tag: "Exhausted"; readonly discards: number; readonly seed: string }
  | { readonly _tag: "Blocked"; readonly reason: ReadonlyArray<string> }

export interface Theorem {
  readonly name: string
  readonly verdict: Verdict
  readonly runs: number
  readonly discards: number
  readonly shrinks: number
  /** Generated values the sanitizer had to rewrite. */
  readonly sanitized: number
  readonly scope: Scope
}

export interface RepositorySpec<
  S extends ConcreteModel,
  Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string
> {
  readonly Model: S
  readonly idColumn: Id
  /** Build the repository under test. Works with `makeRepository` or your own hand-rolled service. */
  readonly build: (sql: SqlClient.SqlClient) => Effect.Effect<Repository<S, Id>, unknown, never>
  /** Create the table(s). Runs on a fresh database for every property run. */
  readonly migrate: (sql: SqlClient.SqlClient) => Effect.Effect<void, unknown, SqlClient.SqlClient>
  /**
   * One hand-written, known-good draft stored before the generated runs. A
   * failure here means migrate/model mismatch or a repository that cannot
   * store a plain row. Defaults to one sanitized sample.
   */
  readonly canary?: S["insert"]["Type"] | undefined
  /** Rewrite generated values the database cannot store. Defaults to `sanitizeValue` over the whole draft. */
  readonly sanitize?: ((value: S["insert"]["Type"]) => S["insert"]["Type"]) | undefined
  /** Extra narrowing after sanitizing, e.g. unique names or business rules. Reported as `scope: "narrowed"`. */
  readonly refineInsert?: ((arb: Arbitrary.Arbitrary<S["insert"]["Type"]>) => Arbitrary.Arbitrary<S["insert"]["Type"]>) | undefined
  readonly refineUpdate?: ((arb: Arbitrary.Arbitrary<S["update"]["Type"]>) => Arbitrary.Arbitrary<S["update"]["Type"]>) | undefined
  /** Select-only keys that the database changes on update, e.g. `updatedAt`. Exempt from the P2 unchanged check. */
  readonly ignoreUnchanged?: ReadonlyArray<string> | undefined
  readonly runs?: number | undefined
}

/** A rule the table must keep, checked over the encoded rows (the database's view). */
export interface Invariant<S extends ConcreteModel> {
  readonly name: string
  readonly check: (rows: ReadonlyArray<Record<string, unknown>>) => boolean
}

export interface HistorySpec<
  S extends ConcreteModel,
  Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string
> extends RepositorySpec<S, Id> {
  /**
   * Read every row back, decoded to the model. `SqlSchema.findAll` with
   * `Result: Model`. Runs with the client's service provided by the harness.
   */
  readonly findAll: (sql: SqlClient.SqlClient) => Effect.Effect<ReadonlyArray<S["Type"]>, unknown, SqlClient.SqlClient>
  /** Checked after every step of every history. Absent invariants skip P5. */
  readonly invariants?: ReadonlyArray<Invariant<S>> | undefined
  readonly minSteps?: number | undefined
  readonly maxSteps?: number | undefined
  readonly histories?: number | undefined
  /**
   * A fresh id for each history insert. History inserts must not collide —
   * an arbitrary id can shrink two drafts into the same value and turn the
   * remaining steps into a PRIMARY KEY defect that masks the real failure.
   * Defaults to `crypto.randomUUID`; pass a counter for integer ids.
   */
  readonly newId?: (() => unknown) | undefined
}

/** SQLite rejects lone surrogates and chokes on extreme dates. Rewrite both. */
export const sanitizeValue = (value: any): any => {
  if (typeof value === "string") {
    return value.replace(/[\uD800-\uDFFF]/g, "?").slice(0, 128)
  }
  if (DateTime.isDateTime(value)) {
    return DateTime.mapEpochMillis(value, (millis) =>
      Math.sign(millis) * Math.min(Math.abs(millis), 2.5e14)
    )
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue)
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, sanitizeValue(field)]))
  }
  return value
}

/** The failure behind a falsified run, as words a report can carry. */
const describeFailure = (failure: Arbitrary.PropertyFailure<unknown>): string => {
  if (failure._tag === "ReturnedFalse") return "the property returned false"
  const error = failure.error
  if (typeof error === "string") return error
  if (error instanceof Error) return error.message
  return JSON.stringify(error)
}

/** True when every entry of `expected` equals the same key in `actual`. */
const entriesMatch = (
  expected: Record<string, unknown>,
  actual: Record<string, unknown>,
  skip: ReadonlySet<string> = new Set()
): boolean => {
  for (const [key, value] of Object.entries(expected)) {
    if (!skip.has(key) && actual[key] !== value) return false
  }
  return true
}

const ASSUMPTIONS = [
  "Hostile generated values (lone surrogates, dates beyond +/-2.5e14 ms) are rewritten before the run.",
  "Not checked: UNIQUE, foreign keys, triggers, collation, concurrency, numbers beyond +/-2^53.",
]

const LABEL: Readonly<Record<Verdict["_tag"], string>> = {
  Proved: "proved",
  Violated: "violated",
  Exhausted: "nothing checked",
  Blocked: "blocked"
}

const metaLine = (t: Theorem): string =>
  [
    `${t.runs} ${t.runs === 1 ? "run" : "runs"}`,
    ...(t.shrinks > 0 ? [`${t.shrinks} shrunk`] : []),
    ...(t.discards > 0 ? [`${t.discards} discarded`] : []),
    ...(t.sanitized > 0 ? [`${t.sanitized} sanitized`] : []),
    ...(t.scope === "narrowed" ? ["narrowed"] : [])
  ].join(" · ")

/** Whether a report is proved: every theorem in it came back Proved. */
export const proved = (theorems: ReadonlyArray<Theorem>): boolean =>
  theorems.every((t) => t.verdict._tag === "Proved")

export class NotProved extends Data.TaggedError("NotProved")<{
  readonly message: string
  readonly theorems: ReadonlyArray<Theorem>
}> {}

/** Every theorem proved, or fail with the rendered report — the shape a test wants. */
export const verify = (
  theorems: ReadonlyArray<Theorem>
): Effect.Effect<ReadonlyArray<Theorem>, NotProved> =>
  proved(theorems)
    ? Effect.succeed(theorems)
    : Effect.fail(new NotProved({ message: `\n${render(theorems)}`, theorems }))

/** The report as text, one theorem after another, then the assumptions. */
export const render = (theorems: ReadonlyArray<Theorem>, subject?: string): string => {
  const runs = theorems.reduce((n, t) => n + t.runs, 0)
  const lines: Array<string> = [
    `${subject !== undefined ? `${subject}: ` : ""}${theorems.length} theorems, ${runs} runs`,
    ""
  ]
  for (const t of theorems) {
    const meta = metaLine(t)
    if (t.verdict._tag === "Proved") {
      lines.push(`✓ ${t.name}${meta === "" ? "" : ` — ${meta}`}`)
      continue
    }
    lines.push(`✗ ${t.name}: ${LABEL[t.verdict._tag]}`)
    if (t.verdict._tag === "Exhausted") {
      lines.push(
        `      discarded  ${t.verdict.discards} candidates — nothing was checked`,
        `      seed       ${t.verdict.seed}`,
        `      narrow the generator, not the theorem`
      )
    } else {
      for (const line of t.verdict.reason) lines.push(`      ${line}`)
    }
    if (meta !== "") lines.push(`      ${meta}`)
  }
  lines.push("", "Assuming:", ...ASSUMPTIONS.map((a) => `  - ${a}`))
  return lines.join("\n")
}

/**
 * Everything both runners share: scoped databases, sanitized arbitraries,
 * encoded-boundary comparison, and the check runner that scores a property.
 */
const makeHarness = <S extends ConcreteModel, Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string>(
  spec: RepositorySpec<S, Id>
) => {
  const { Model, idColumn, runs = 15 } = spec
  const idOf = (row: any) => row[idColumn]

  // A fresh in-memory database and the repository under test. `Layer.build`
  // ties the connection to the evaluation's scope, so it closes when the run
  // ends. better-sqlite3 keeps one private database per `:memory:`
  // connection, so runs cannot collide.
  const scoped = <A, E>(
    use: (sql: SqlClient.SqlClient, repo: Repository<S, Id>) => Effect.Effect<A, E>
  ): Effect.Effect<A, E, never> =>
    Effect.scoped(Effect.gen(function*() {
      // A client that cannot open is an environment bug too: die.
      const context = yield* Effect.orDie(Layer.build(SqliteClient.layer({ filename: ":memory:" })))
      const sql = Context.get(context, SqlClient.SqlClient)
      // A migrate or build that fails is a bug in the spec, not a result: die.
      yield* Effect.orDie(Effect.provideService(spec.migrate(sql), SqlClient.SqlClient, sql))
      const repo = yield* Effect.orDie(Effect.provideService(spec.build(sql), SqlClient.SqlClient, sql))
      return yield* use(sql, repo)
    }))

  const encodeRow = (row: S["Type"]) => Effect.orDie(Schema.encodeEffect(Model)(row))

  // Sanitize always (counting rewrites), then narrow with the refine step.
  let sanitizedCount = 0
  const prepare = <A>(
    schema: Arbitrary.Arbitrary<A>,
    refine?: (arb: Arbitrary.Arbitrary<A>) => Arbitrary.Arbitrary<A>
  ): Arbitrary.Arbitrary<A> => {
    const sanitized = Arbitrary.map(schema, (value): A => (spec.sanitize ?? sanitizeValue)(value))
    return refine ? refine(sanitized) : sanitized
  }

  const arbInsert = prepare(Arbitrary.schema(Model.insert), spec.refineInsert)
  const arbUpdate = prepare(Arbitrary.schema(Model.update), spec.refineUpdate)

  const scopeOf = (...refined: Array<boolean>): Scope => refined.some(Boolean) ? "narrowed" : "full"

  // Run one property and score it into a verdict. A falsified property
  // carries its reason on the error channel, so the shrunk input and the
  // reason render together. An exhausted property checked nothing: never a
  // pass. formatCheckFailure's "Property falsified after..." envelope is
  // runner jargon — the report builds its own rows from the result instead.
  const check = (
    name: string,
    arb: Arbitrary.Arbitrary<any>,
    scope: Scope,
    property: (value: any) => Effect.Effect<boolean, unknown, never>,
    checkRuns: number = runs
  ): Effect.Effect<Theorem> => {
    sanitizedCount = 0
    const run = Arbitrary.checkEffect(arb, property, { runs: checkRuns, maxDiscards: 50_000 })
    return Effect.map(run, (result) => {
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
            return {
              _tag: "Violated",
              reason: rows.map(([label, value]) => `${label.padEnd(width)}  ${value}`)
            }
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
        scope,
        runs: "runs" in result ? result.runs : 0,
        discards: "discards" in result ? result.discards : 0,
        shrinks: result._tag === "Falsified" ? result.shrinks : 0,
        sanitized: sanitizedCount
      }
    })
  }

  // The canary: one plain draft stored and read back before any generation.
  // It attributes failures — migrate/model skew or a repository that cannot
  // store a row, rather than anything the generated runs could say.
  const canary = (): Effect.Effect<Theorem> =>
    Effect.gen(function*() {
      const draft = spec.canary !== undefined
        ? spec.canary
        : (yield* Effect.orDie(Arbitrary.sampleEffect(arbInsert, { count: 1 })))[0]
      const ok = yield* Effect.orDie(scoped((_sql, repo) =>
        Effect.gen(function*() {
          const saved = yield* repo.insert(draft)
          const found = yield* repo.findById(idOf(saved))
          // The draft is an insert variant: compare on the fields the insert controls.
          const encDraft = yield* encodeInsert(draft)
          const encFound = yield* encodeRow(found)
          return entriesMatch(encDraft, encFound)
        })
      ))
      const verdict: Verdict = ok
        ? { _tag: "Proved" }
        : {
          _tag: "Blocked",
          reason: [
            "migrate/model mismatch, or the repository cannot store a plain row",
            "the theorems below say nothing about the repository until this passes"
          ]
        }
      return {
        name: "canary: a plain draft stores and reads back",
        verdict,
        runs: 1,
        discards: 0,
        shrinks: 0,
        sanitized: 0,
        scope: "full"
      }
    })

  const encodeInsert = (draft: S["insert"]["Type"]) => Effect.orDie(Schema.encodeEffect(Model.insert)(draft))
  const encodeUpdate = (patch: S["update"]["Type"]) => Effect.orDie(Schema.encodeEffect(Model.update)(patch))

  return { idOf, scoped, encodeRow, encodeInsert, encodeUpdate, arbInsert, arbUpdate, scopeOf, check, canary }
}

export const testRepository = <S extends ConcreteModel, Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string>(
  spec: RepositorySpec<S, Id>
): Effect.Effect<ReadonlyArray<Theorem>> => {
  const h = makeHarness(spec)

  return Effect.gen(function*() {
    const canary = yield* h.canary()
    if (canary.verdict._tag === "Blocked") return [canary]

    // P1 — no insert loses a field at the encoded boundary.
    const p1 = yield* h.check(
      "no insert loses a field at the encoded boundary",
      h.arbInsert,
      h.scopeOf(spec.refineInsert !== undefined),
      (draft) =>
        h.scoped((_sql, repo) =>
          Effect.gen(function*() {
            const saved = yield* repo.insert(draft)
            const found = yield* repo.findById(h.idOf(saved))
            const encSaved = yield* h.encodeRow(saved)
            const encFound = yield* h.encodeRow(found)
            const lost = Object.keys(encSaved).filter((key) => encFound[key] !== encSaved[key])
            if (lost.length > 0) return yield* Effect.fail(`fields not stored: ${lost.join(", ")}`)
            return true
          })
        )
    )

    // P2 — no update touches anything but the patch.
    const p2 = yield* h.check(
      "no update touches anything but the patch",
      Arbitrary.all({ draft: h.arbInsert, update: h.arbUpdate }),
      h.scopeOf(spec.refineInsert !== undefined, spec.refineUpdate !== undefined),
      ({ draft, update }) =>
        h.scoped((_sql, repo) =>
          Effect.gen(function*() {
            const saved = yield* repo.insert(draft)
            const patch = { ...update, [spec.idColumn]: h.idOf(saved) }
            const updated = yield* repo.update(patch)
            const found = yield* repo.findById(h.idOf(updated))
            const encFound = yield* h.encodeRow(found)
            const encPatch = yield* h.encodeUpdate(patch)
            // Keys the patch wrote are checked above. Select-only keys that
            // the database changes by design (e.g. `updatedAt`) are exempt.
            const written = new Set(Object.keys(encPatch))
            for (const key of spec.ignoreUnchanged ?? []) written.add(key)
            const notStored = Object.keys(encPatch).filter((key) => encFound[key] !== encPatch[key])
            if (notStored.length > 0) return yield* Effect.fail(`patch fields not stored: ${notStored.join(", ")}`)
            const encSaved = yield* h.encodeRow(saved)
            const changed = Object.keys(encSaved).filter((key) => !written.has(key) && encFound[key] !== encSaved[key])
            if (changed.length > 0) return yield* Effect.fail(`unpatched fields changed: ${changed.join(", ")}`)
            return true
          })
        )
    )

    // P3 — no delete is silent.
    const p3 = yield* h.check(
      "no delete is silent",
      h.arbInsert,
      h.scopeOf(spec.refineInsert !== undefined),
      (draft) =>
        h.scoped((_sql, repo) =>
          Effect.gen(function*() {
            const saved = yield* repo.insert(draft)
            yield* repo.delete(h.idOf(saved))
            const found = yield* repo.findById(h.idOf(saved)).pipe(
              // Repository errors are `unknown`, so narrow with `in` and
              // fail anything else with a reason.
              Effect.catch((error) =>
                typeof error === "object" && error !== null && "_tag" in error && error._tag === "NoSuchElementError"
                  ? Effect.succeed(null)
                  : Effect.fail(`delete failed with ${typeof error === "object" ? JSON.stringify(error) : String(error)}, not NoSuchElementError`)
              )
            )
            if (found !== null) return yield* Effect.fail("delete was silent: findById returned the row after delete")
            return true
          })
        )
    )

    // P4 — no insertVoid drops a field.
    const p4 = yield* h.check(
      "no insertVoid drops a field",
      h.arbInsert,
      h.scopeOf(spec.refineInsert !== undefined),
      (draft) =>
        h.scoped((_sql, repo) =>
          Effect.gen(function*() {
            yield* repo.insertVoid(draft)
            const found = yield* repo.findById(h.idOf(draft))
            const encFound = yield* h.encodeRow(found)
            const encDraft = yield* h.encodeInsert(draft)
            const dropped = Object.keys(encDraft).filter((key) => encFound[key] !== encDraft[key])
            if (dropped.length > 0) return yield* Effect.fail(`fields not stored: ${dropped.join(", ")}`)
            return true
          })
        )
    )

    return [canary, p1, p2, p3, p4]
  })
}

type Step<S extends ConcreteModel> =
  | { readonly kind: "insert"; readonly draft: S["insert"]["Type"] }
  | { readonly kind: "update"; readonly index: number; readonly patch: S["update"]["Type"] }
  | { readonly kind: "delete"; readonly index: number }

const describeStep = <S extends ConcreteModel>(step: Step<S>): string => {
  switch (step.kind) {
    case "insert":
      return "insert"
    case "update":
      return `update[${step.index}]`
    case "delete":
      return `delete[${step.index}]`
  }
}

/**
 * Property checks over generated histories: random insert/update/delete
 * sequences folded over one fresh database, with two properties:
 *
 *   P5  no history breaks a declared invariant (spec.invariants)
 *   P6  the table always matches the commands recorded (a model oracle:
 *       the encoded rows must equal what insert/update/delete recorded,
 *       on the fields those commands control)
 *
 * Shrinking truncates the history. That is weaker than a minimal
 * counterexample — the price of checking sequences without a solver.
 */
export const testHistory = <S extends ConcreteModel, Id extends (keyof S["Type"]) & (keyof S["update"]["Type"]) & (keyof S["fields"]) & string>(
  spec: HistorySpec<S, Id>
): Effect.Effect<ReadonlyArray<Theorem>> => {
  const h = makeHarness(spec)
  const { Model } = spec
  const idKey: string = spec.idColumn
  const invariants = spec.invariants ?? []
  const histories = spec.histories ?? 15
  const minSteps = spec.minSteps ?? 10
  const maxSteps = spec.maxSteps ?? 25

  // One command. `pick` weights inserts at half, so histories reach their
  // dependent steps (update, delete) quickly; `index` picks a live row at
  // interpretation time (modulo its count).
  const intMod = (mod: number) => Arbitrary.map(Arbitrary.schema(Schema.Int), (n) => Math.abs(Math.trunc(n)) % mod)
  const arbStep: Arbitrary.Arbitrary<Step<S>> = Arbitrary.map(
    Arbitrary.all({ pick: intMod(4), index: intMod(8), draft: h.arbInsert, patch: h.arbUpdate }),
    ({ pick, index, draft, patch }) =>
      pick < 2
        ? { kind: "insert", draft }
        : pick === 2
          ? { kind: "update", index, patch }
          : { kind: "delete", index }
  )
  const arbHistory = Arbitrary.array(arbStep, { minLength: minSteps, maxLength: maxSteps })

  const checkAfterEveryStep = (
    sql: SqlClient.SqlClient,
    repo: Repository<S, Id>,
    steps: ReadonlyArray<Step<S>>
  ): Effect.Effect<boolean, unknown> => {
    // The model: encoded fields the commands control, per live id.
    const model = new Map<any, Record<string, any>>()
    const live: Array<any> = []

    const readEncoded: Effect.Effect<ReadonlyArray<Record<string, any>>, unknown> = Effect.flatMap(
      Effect.provideService(spec.findAll(sql), SqlClient.SqlClient, sql),
      (rows) => Effect.all(rows.map((row) => h.encodeRow(row)))
    )

    const verify = (at: number, by: string) =>
      Effect.gen(function*() {
        const encoded = yield* readEncoded
        for (const row of encoded) {
          const expected = model.get(row[idKey])
          if (expected === undefined) {
            return yield* Effect.fail(`step ${at} (${by}): row ${row[idKey]} is in the table but no command recorded it`)
          }
          for (const [key, value] of Object.entries(expected)) {
            if (row[key] !== value) {
              return yield* Effect.fail(`step ${at} (${by}): row ${row[idKey]} has ${key} = ${JSON.stringify(row[key])}, the commands recorded ${JSON.stringify(value)}`)
            }
          }
        }
        for (const [id] of model) {
          if (!encoded.some((row) => row[idKey] === id)) {
            return yield* Effect.fail(`step ${at} (${by}): row ${id} is gone from the table but no command removed it`)
          }
        }
        for (const invariant of invariants) {
          if (!invariant.check(encoded)) {
            return yield* Effect.fail(`step ${at} (${by}): invariant "${invariant.name}" does not hold`)
          }
        }
        return true
      })

    return Effect.gen(function*() {
      for (const [at, step] of steps.entries()) {
        const by = describeStep(step)
        if (step.kind === "insert") {
          // A fresh id per insert: distinct rows must not collide on a value
          // the shrinker could make equal. The generator's id field is setup,
          // not something under test — the repo stores what it is given.
          const id = (spec.newId ?? (() => crypto.randomUUID()))()
          const draft = Object.assign({}, step.draft, { [idKey]: id })
          const saved = yield* repo.insert(draft)
          const encDraft = yield* h.encodeInsert(draft)
          live.push(id)
          model.set(id, encDraft)
        } else if (step.kind === "update") {
          if (live.length === 0) continue
          const id = live[Math.abs(step.index) % live.length]
          const patch = Object.assign({}, step.patch, { [idKey]: id })
          yield* repo.update(patch)
          const encPatch = yield* h.encodeUpdate(patch)
          model.set(id, { ...model.get(id), ...encPatch })
        } else {
          if (live.length === 0) continue
          const id = live[Math.abs(step.index) % live.length]
          yield* repo.delete(id)
          live.splice(live.indexOf(id), 1)
          model.delete(id)
        }
        yield* verify(at, by)
      }
      return true
    })
  }

  return Effect.gen(function*() {
    const canary = yield* h.canary()
    if (canary.verdict._tag === "Blocked") return [canary]

    const results: Array<Theorem> = [canary]

    // P6 — the model oracle. Always on: it is what catches cumulative drift.
    results.push(yield* h.check(
      "the table always matches the commands recorded",
      arbHistory,
      h.scopeOf(spec.refineInsert !== undefined, spec.refineUpdate !== undefined),
      (steps) => h.scoped((sql, repo) => checkAfterEveryStep(sql, repo, steps)),
      histories
    ))

    // P5 — the declared invariants. Skipped when none are given: a property
    // with no assertion says nothing.
    if (invariants.length > 0) {
      results.push(yield* h.check(
        "no history breaks a declared invariant",
        arbHistory,
        h.scopeOf(spec.refineInsert !== undefined, spec.refineUpdate !== undefined),
        (steps) => h.scoped((sql, repo) => checkAfterEveryStep(sql, repo, steps)),
        histories
      ))
    }

    return results
  })
}
