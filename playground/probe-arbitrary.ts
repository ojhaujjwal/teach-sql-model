/**
 * Probe — Does Arbitrary work with Model.Class variants?
 *
 * Run me:  pnpm probe
 *
 * Questions:
 * 1. Does Arbitrary.schema compile Model variants (defaults, brands, DateTime)?
 * 2. Are schema checks (NonEmptyString) respected by the generator?
 * 3. What do generated inserts look like?
 */
import { Arbitrary, Effect, Schema } from "effect"
import { Model } from "effect/schema"

const GroupId = Schema.String.pipe(Schema.brand("GroupId"))

export class Group extends Model.Class<Group>("Group")({
  id: Model.UuidV4Insert(GroupId),
  name: Schema.NonEmptyString,
  memberCount: Model.Field({ select: Schema.Int }),
  createdAt: Model.DateTimeInsert
}) {}

const program = Effect.gen(function*() {
  // 1. Do the variants compile into arbitraries at all?
  for (const variant of [Group, Group.insert, Group.update, Group.json] as const) {
    try {
      const arb = Arbitrary.schema(variant)
      const [one] = yield* Arbitrary.sampleEffect(arb, { count: 1 })
      console.log(`OK   Arbitrary.schema(${variant.constructor?.name ?? variant.toString().slice(0, 30)}) ->`, one)
    } catch (error) {
      console.log(`FAIL Arbitrary.schema(variant):`, (error as Error).message.slice(0, 200))
    }
  }

  // 2. Are checks respected? NonEmptyString must never produce "".
  const names = yield* Arbitrary.sampleEffect(Arbitrary.schema(Schema.NonEmptyString), { count: 2000 })
  const empties = names.filter((n) => n === "").length
  console.log("\n2000 NonEmptyString samples, empty strings:", empties)

  // 3. Are brands respected? TaskId arbitrary produces branded strings.
  const ids = yield* Arbitrary.sampleEffect(Arbitrary.schema(GroupId), { count: 3 })
  console.log("branded ids:", ids)

  // 4. Full insert drafts (id + createdAt generated, defaults bypassed).
  const inserts = yield* Arbitrary.sampleEffect(Arbitrary.schema(Group.insert), { count: 2 })
  console.log("\nGroup.insert drafts:")
  console.log(inserts)
})

await Effect.runPromise(program)
