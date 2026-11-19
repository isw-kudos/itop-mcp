---
description: TypeScript typing discipline — satisfies over as, never as/! casts, infer types from schemas, no dummy fallbacks, discriminated unions.
scope: stack
paths:
  - "**/*.ts"
  - "**/*.tsx"
tags: [typescript, types, zod]
source: [collab, votepol, irt-flight-manager, boards]
---

# Type safely — the compiler must reflect reality

Types describe what is actually true at runtime. Do not lie to the compiler to make an
error go away; make the runtime match the type instead.

## Prefer `satisfies` over `as`

`as` silently overrides the checker. `satisfies` verifies the value conforms while
keeping its narrow inferred type.

```ts
// ❌ as — disables checking, lets typos through
const config = { retries: 3, timeuot: 1000 } as Config;

// ✅ satisfies — validates against Config, keeps literal types
const config = { retries: 3, timeout: 1000 } satisfies Config;
```

## NEVER use `as` casts or non-null `!` assertions

Both bypass the type system and hide real bugs. Use a runtime check (or a schema parse)
that produces the narrowed type honestly.

```ts
// ❌ non-null assertion — crashes at runtime if wrong
const id = record.id!;

// ❌ cast — pretends unknown is a User with no verification
const user = payload as User;

// ✅ runtime check narrows the type
if (!record.id) throw new RecordIdMissingError(record);
const id = record.id;

// ✅ parse validates AND types
const user = zUser.parse(payload);
```

Narrow exceptions (comment why): `as const`, and `x satisfies never` for exhaustiveness
in a discriminated-union switch default. Never `as any`, `as unknown as T`, or `!`.

## No `@ts-ignore` / `@ts-expect-error`

If the checker complains, fix the type or the runtime — never suppress the diagnostic.

## Infer types from schemas — don't declare them twice

Define the shape once (a Zod schema) and derive the TypeScript type from it. Two
hand-maintained copies drift apart.

```ts
// ✅ one source of truth
const zResource = z.object({ id: z.uuid(), name: z.string().min(1) });
type Resource = z.infer<typeof zResource>;

// ❌ separate interface that will silently diverge from the schema
interface Resource { id: string; name: string; }
```

## No dummy `??` fallbacks to satisfy the type

If a value being `undefined` is a logic error, throw immediately — don't paper over it
with a fake default that ships bad data downstream.

```ts
// ❌ hides a real bug behind a placeholder
const name = record.name ?? "unknown";

// ✅ fail fast where the invariant is violated
const name = record.name ?? (() => { throw new Error("record name missing"); })();
```

Real defaults for genuinely optional values are fine; fake defaults to dodge a compiler
error are not.

## Prefer `z.discriminatedUnion` over `z.union`

When variants share a discriminant field, `discriminatedUnion` gives precise errors and
better inference than a plain `union` (which tries every member).

```ts
// ✅
const zEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("created"), id: z.uuid() }),
  z.object({ type: z.literal("deleted"), id: z.uuid(), reason: z.string() }),
]);
```

## Typing-only refactors must keep emitted JS byte-identical

When adding types to existing code (e.g. an incremental `noImplicitAny` effort), do NOT
change behaviour in the same change:

- No added `null`/`undefined` guards, `?.`, `&&`, early returns, or new defaults.
- No `!` non-null assertions to silence a diagnostic.
- No `any`/`unknown` as a fallback — type the source API's return instead of annotating
  the consumer as `unknown`.

Any behaviour change you discover while typing is a separate fix — record it, don't
smuggle it in. This keeps typing PRs mechanically reviewable and safe.
