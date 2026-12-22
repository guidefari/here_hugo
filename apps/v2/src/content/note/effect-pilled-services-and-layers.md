---
title: "Effect pilled: what does this function need?"
date: 2026-12-23
description: "Services and Layers, starting from an import that sends a real email every time you test it."
tags: [effect, typescript]
draft: true
noindex: true
---

A shop imports its products, then emails the owner a summary. The function is short. Testing it sends the owner an email.

```ts
import { catalog } from "./catalog";
import { mailer } from "./mailer";

export async function importProducts(products: ReadonlyArray<Product>) {
  for (const product of products) {
    await catalog.save(product);
  }
  await mailer.send("owner@example.com", `${products.length} products saved`);
}
```

Its type says it needs a list of products. It also needs a database and an email account, and the type doesn't mention either.

You could mock those two imports in the test. Then the test knows which files the function imports, and moving a file breaks it.

## Pass them in

You don't need a library to fix this.

```ts
export async function importProducts(
  deps: { readonly catalog: Catalog; readonly mailer: Mailer },
  products: ReadonlyArray<Product>,
) {
  for (const product of products) {
    await deps.catalog.save(product);
  }
  await deps.mailer.send("owner@example.com", `${products.length} products saved`);
}
```

Now the type tells the truth, and a test can pass in its own mailer. For a small app, stop here.

The cost shows up later. The import runs inside a job. The job runs inside a route. Each of them now takes a `catalog` and a `mailer`, only to hand them down. When `mailer` needs a logger, every caller that builds one changes too.

## Name what you need

In Effect, you give each dependency a name and a shape. That's a **service**.

```ts
export class SaveFailed extends Data.TaggedError("SaveFailed")<{ readonly id: number }> {}

export class Catalog extends Context.Service<
  Catalog,
  { readonly save: (product: Product) => Effect.Effect<void, SaveFailed> }
>()("shop/Catalog") {}

export class Mailer extends Context.Service<
  Mailer,
  { readonly send: (to: string, message: string) => Effect.Effect<void> }
>()("shop/Mailer") {}
```

Then ask for it where you use it.

```ts
export const importProducts = Effect.fn("importProducts")(function* (
  products: ReadonlyArray<Product>,
) {
  const catalog = yield* Catalog;
  const mailer = yield* Mailer;
  yield* Effect.forEach(products, catalog.save, { discard: true });
  yield* mailer.send("owner@example.com", `${products.length} products saved`);
});
```

Nobody passes the mailer in. So who notices if you forget it?

```ts
Effect.runPromise(importProducts(products));
// Type 'Catalog | Mailer' is not assignable to type 'never'.
```

TypeScript does. The full type is `Effect<void, SaveFailed, Catalog | Mailer>`: what comes back, what can fail, and what it needs. If a job calls this import, the job's type gains `Catalog | Mailer` too, without anyone adding an argument.

## Supply the real ones

A **layer** builds a service. This one needs a database to do it.

```ts
const CatalogLive = Layer.effect(
  Catalog,
  Effect.gen(function* () {
    const database = yield* Database;
    return { save: (product) => database.insert("products", product) };
  }),
);
```

The import never hears about the database. That's between the catalog and its layer.

Some things need closing when you're done. The layer does that too.

```ts
const DatabaseLive = Layer.effect(
  Database,
  Effect.acquireRelease(
    Effect.sync(() => {
      console.log("database opened");
      return { insert: (table: string) => Effect.sync(() => console.log(`saved to ${table}`)) };
    }),
    () => Effect.sync(() => console.log("database closed")),
  ),
);
```

Put them together once, at the edge of the app.

```ts
const MailerLive = Layer.succeed(Mailer, {
  send: (to, message) => Effect.sync(() => console.log(`to ${to}: ${message}`)),
});

const AppLive = Layer.mergeAll(CatalogLive.pipe(Layer.provide(DatabaseLive)), MailerLive);

await Effect.runPromise(importProducts(products).pipe(Effect.provide(AppLive)));
```

```text
database opened
saved to products
saved to products
to owner@example.com: 2 products saved
database closed
```

## Make it fail on purpose

What if the first product can't be saved? The owner shouldn't get an email saying it worked. With a real database, that's awkward to test. Here, you swap the layer.

```ts
const sent: Array<string> = [];
const TestLayer = Layer.mergeAll(
  Layer.succeed(Catalog, { save: ({ id }) => Effect.fail(new SaveFailed({ id })) }),
  Layer.succeed(Mailer, { send: (_to, message) => Effect.sync(() => sent.push(message)) }),
);
const exit = await Effect.runPromiseExit(importProducts(products).pipe(Effect.provide(TestLayer)));
```

The run fails with `SaveFailed`, and `sent` is empty. No mocked imports, and `importProducts` hasn't changed.

## TL;DR

- If one function needs one thing, pass it as an argument.
- When you're passing the same things through callers that don't use them, make them services.
- A service says what you need. A layer says how to build it, and closes it afterwards.
- Leave one out, and the program doesn't compile.
