import { Schema } from "effect"
import { Model } from "effect/schema"

export const GroupId = Schema.String.pipe(Schema.brand("GroupId"))

export class Group extends Model.Class<Group>("Group")({
  id: Model.UuidV4Insert(GroupId),
  name: Schema.NonEmptyString,
  memberCount: Model.Field({ select: Schema.Int }),
  createdAt: Model.DateTimeInsert
}) {}
