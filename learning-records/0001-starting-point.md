# Starting point: strong Schema, new to Model and SqlModel

The user has practical experience with Effect Schema (`Schema.Struct`, classes, decoding/encoding, brands) but has not used `Model.Class`, `SqlModel`, or `SqlModel.makeRepository`. They are building a small Effect Schema-backed ORM as a real project dependency, targeting SQLite, and want to compose Effect's existing `sql` fragments rather than build a Kysely-style query DSL.

**Implications:** skip Schema fundamentals and start at the variant layer; treat `Model.Class` as a schema generator, not a schema; anchor every lesson in repository and query design decisions for their own ORM.
