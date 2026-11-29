# Playground

Runnable scratch space for the Effect SQL lessons. Effect 4.1.7 + in-memory SQLite.

```sh
pnpm install     # first time only
pnpm 0001        # lesson 01: print the six Model variants, each with its TypeORM equivalent
pnpm 0002        # lesson 02: run makeRepository, print compiled SQL, build a query by hand
pnpm 0003        # lesson 03: compose fragments (sql.and, sql.in, onDialectOrElse)
pnpm 0004        # lesson 04: reuse makeRepository, write a projection query
pnpm 0005        # lesson 05: property-based repository tests (Arbitrary + fresh db per run)
pnpm probe       # probe: what does Arbitrary generate from Model variants?
pnpm test        # the vitest suite: 13 tests — repo properties, histories, falsification
pnpm falsify     # probe: the harness catches a broken repo (delete is a no-op)
pnpm check       # typecheck everything in this folder
```

Files are plain TypeScript, run with `tsx`. Change them freely; each lesson tells you which file to edit.

## The test suite (`pnpm test`)

```
test/
  spec.ts               # the GroupRepository under test: build, migrate, findAll, invariants
  repository.test.ts    # canary + P1–P4, one theorem per test
  history.test.ts       # generated histories: model oracle + declared invariants
  falsified.test.ts     # plants a no-op delete and asserts the harness catches it
```

`test/spec.ts` is the seam: point `build` at your own repository and the
same tests run against it. `testHistory` folds random insert/update/delete
sequences over one fresh database and checks, after every step, that the
table still matches what the commands recorded plus any invariants you
declared.
