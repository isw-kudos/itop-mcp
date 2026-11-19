---
description: Zod as the single source of truth — one schema drives the TS type, runtime validation, and any DB enum. Naming, .strict(), tight constraints, coercion.
scope: stack
paths:
  - "**/*.ts"
  - "**/*.tsx"
tags: [zod, validation, types, schema]
source: [collab, votepol, boards, irt-flight-manager]
---

# Zod is the single source of truth

Define a shape once as a Zod schema. Everything else — the TypeScript type, runtime
validation, and (where relevant) a DB enum — is derived from that one schema. Never
maintain the same shape in two places; they drift apart and cause silent bugs (a field
gets stripped because the type and the validator disagreed).

```ts
// ✅ define once, derive everything
const zStatus = z.enum(["draft", "active", "archived"]);
const zResource = z
  .object({
    id: z.uuid(),
    name: z.string().min(1).max(200),
    status: zStatus,
  })
  .strict();

type Resource = z.infer<typeof zResource>; // TS type derived
// DB / ORM enum derived from zStatus.options, not hand-typed again
```

## Naming: `z` + PascalCase type name

Schema variables are prefixed `z` followed by the PascalCase name of the type they
produce, so schema and type are visibly paired.

```ts
const zResource = z.object({ /* … */ });
type Resource = z.infer<typeof zResource>;

const zCreateResourceRequest = z.object({ /* … */ }).strict();
type CreateResourceRequest = z.infer<typeof zCreateResourceRequest>;
```

## Use `.strict()` to reject unknown fields

Object schemas that model an external boundary (request bodies, config, wire payloads)
use `.strict()` so unexpected properties are rejected rather than silently passed
through. This catches typos and mass-assignment.

```ts
const zCreateRequest = z.object({ name: z.string() }).strict(); // extra keys → error
```

## Constrain tightly — allowlists, not "any string"

Model the real domain: use the narrowest type that is valid. Prefer an `enum`
(allowlist) over free-form strings you later blocklist.

```ts
// ✅ tight
z.uuid();
z.email();
z.int().min(1).max(100);
z.enum(["compatible", "similar", "part_of"]);

// ❌ loose — accepts garbage the domain never allows
z.string();
z.number();
```

## `z.coerce` for string-typed inputs

Query params, headers, env vars and form fields arrive as strings. Use `z.coerce` to
convert at the boundary rather than parsing by hand.

```ts
const zQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
```

## Prefer `z.discriminatedUnion` over `z.union`

When variants share a discriminant, `discriminatedUnion` gives precise errors and better
inference.

## Validate at the boundary; `.parse()` not `.safeParse()` for invariants

Parse untrusted input the moment it enters (route handler, config loader, message
consumer). Use `.parse()` where a failure is an unrecoverable error (bad config, a
contract violation) so it throws and fails fast. Reserve `.safeParse()` for cases where
you genuinely handle both outcomes (e.g. form UX).

A typed contract vouches for shape only at compile time. If a handler validated with Zod
before, it MUST keep validating after any refactor — call `schema.parse(input)` inside
the handler body. Never drop the runtime parse just because the caller is now typed.
