/**
 * A type-safe query builder over sql fragments — the lesson 06 module.
 *
 * In TypeORM the query builder takes strings and operator objects:
 * `where: { memberCount: MoreThan(5) }`. Here the model is the field registry.
 * Field names are checked against the model's decoded keys, values against the
 * model's decoded field types, and every value is encoded through its field's
 * own schema before binding — the lesson 02 boundary, per column. Conditions
 * are plain fragments (lesson 03): they compose with `sql.and`, and `find`
 * decodes rows back through the model with `SqlSchema.findAll`.
 */
import { Schema } from "effect"
import type { Model } from "effect/schema"
import { SqlClient, SqlSchema, Statement } from "effect/sql"

/**
 * The builder: one object per (client, model, table).
 *
 * The constraint is the harness's `ConcreteModel` move, narrower: the builder
 * encodes each value through its field's own schema, so it demands fields it
 * can encode without encoding services. Every concrete `Model.Class` field
 * qualifies; a field that demands services is out of contract, and the type
 * says so at the door.
 */
export const builder = <S extends Model.Any & {
  readonly fields: { readonly [x: PropertyKey]: Schema.ConstraintEncoder<unknown, never> }
}>(sql: SqlClient.SqlClient, model: S, tableName: string) => ({
  /** `eq("memberCount", 5)` — a name the model knows, a value its field accepts. */
  eq: <K extends keyof S["Type"] & string>(field: K, value: S["Type"][K]): Statement.Fragment =>
    sql`${sql(field)} = ${Schema.encodeSync(model.fields[field])(value)}`,

  gt: <K extends keyof S["Type"] & string>(field: K, value: S["Type"][K]): Statement.Fragment =>
    sql`${sql(field)} > ${Schema.encodeSync(model.fields[field])(value)}`,

  /** `sql.in(column, values)` escapes the identifier and handles the empty list. */
  in: <K extends keyof S["Type"] & string>(field: K, values: ReadonlyArray<S["Type"][K]>): Statement.Fragment =>
    sql.in(field, values.map((value) => Schema.encodeSync(model.fields[field])(value))),

  /**
   * Typed find: conditions compose as fragments, rows decode through the
   * model — `Result: model` is the whole decode step, no second schema.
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
