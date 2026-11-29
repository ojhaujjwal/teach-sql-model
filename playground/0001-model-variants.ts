/**
 * Lesson 0001 — One entity, six types.
 *
 * Run me:  pnpm 0001
 *
 * In TypeORM you write one entity class. The other five shapes are implicit
 * deep partials and hand-written DTOs. `Model.Class` generates all six from
 * the one declaration. Each variant below is one TypeORM artifact.
 */
import { Effect, Schema } from "effect"
import { Model } from "effect/schema"

export const TaskId = Schema.String.pipe(Schema.brand("TaskId"))

export class Task extends Model.Class<Task>("Task")({
  // TypeORM: @PrimaryGeneratedColumn("uuid")
  id: Model.UuidV4Insert(TaskId),

  // TypeORM: @Column() — the class-validator rule, declared once
  title: Schema.NonEmptyString,

  // TypeORM: @Column({ nullable: true }) + @Exclude() on responses
  internalNote: Schema.NullOr(Schema.String)
    .pipe(Model.FieldOnly(["select", "insert"])),

  // TypeORM: a column you fill with a COUNT subquery on reads
  commentCount: Model.Field({ select: Schema.Int }),

  // TypeORM: @CreateDateColumn()
  createdAt: Model.DateTimeInsert
}) {}

const variants = [
  { variant: "select", typeorm: "what repo.find() returns" },
  { variant: "insert", typeorm: "the object you pass to repo.save() to create" },
  { variant: "update", typeorm: "the object you pass to repo.update(id, x)" },
  { variant: "json", typeorm: "your response DTO (@Exclude() applied)" },
  { variant: "jsonCreate", typeorm: "your CreateDto (POST body)" },
  { variant: "jsonUpdate", typeorm: "your UpdateDto (PATCH body)" }
] as const

const keys = variants.map(({ variant, typeorm }) => ({
  variant,
  typeorm,
  fields: Object.keys(Task[variant].fields).join(", ")
}))

console.log("\nThe six variants of Task — the six types TypeORM hides:\n")
console.table(keys)

// TypeORM accepts this and writes a column you did not mean to write:
//
//   repo.update(id, { createdAt: new Date() })   // compiles, corrupts data
//
// Here the same object does not compile. `createdAt` is not a key of
// Task.update["Type"]. Uncomment the block and `pnpm check` fails:
//
// Task.update.make({
//   id: draft.id,
//   createdAt: new Date()   // <- error: createdAt does not exist in update
// })

// `insert` carries constructor defaults. `makeEffect` fills them using the
// Effect Clock and random UUID; `make` does the same but throws on error.
const draft = await Effect.runPromise(
  Task.insert.makeEffect({ title: "Write lesson", internalNote: null })
)

console.log("Task.insert.makeEffect({ title, internalNote }) filled in:\n")
console.log(draft)
console.log("\nNow change one field and predict the table above before re-running.\n")
