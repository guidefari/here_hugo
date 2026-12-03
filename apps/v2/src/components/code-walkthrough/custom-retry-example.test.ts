import { expect, it } from "@effect/vitest";
import { withRetry } from "./custom-retry-example";

it("returns a successful operation without checking or delaying a retry", async () => {
  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts++;
      return { name: "products" };
    },
    {
      retries: 3,
      shouldRetry: () => {
        throw new Error("Success must not check retry eligibility");
      },
      delay: () => {
        throw new Error("Success must not wait");
      },
    },
  );
  expect(result).toEqual({ name: "products" });
  expect(attempts).toBe(1);
});

it("exhausts three retries after four attempts and delays at indices zero through two", async () => {
  const failure = new Error("temporary failure");
  let attempts = 0;
  const indices: Array<number> = [];
  const errors: Array<unknown> = [];
  await expect(
    withRetry(
      async () => {
        attempts++;
        throw failure;
      },
      {
        retries: 3,
        shouldRetry: (error) => {
          errors.push(error);
          return true;
        },
        delay: (retryIndex) => {
          indices.push(retryIndex);
          return 0;
        },
      },
    ),
  ).rejects.toBe(failure);
  expect(attempts).toBe(4);
  expect(errors).toEqual([failure, failure, failure]);
  expect(indices).toEqual([0, 1, 2]);
});

it("stops immediately when the predicate rejects the failure", async () => {
  const failure = new Error("permanent failure");
  let attempts = 0;
  const errors: Array<unknown> = [];
  await expect(
    withRetry(
      async () => {
        attempts++;
        throw failure;
      },
      {
        retries: 3,
        shouldRetry: (error) => {
          errors.push(error);
          return false;
        },
        delay: () => {
          throw new Error("A rejected failure must not wait");
        },
      },
    ),
  ).rejects.toBe(failure);
  expect(attempts).toBe(1);
  expect(errors).toEqual([failure]);
});

it("allows zero retries and returns a later success within the budget", async () => {
  const failure = new Error("temporary failure");
  let attempts = 0;
  await expect(
    withRetry(
      async () => {
        attempts++;
        throw failure;
      },
      { retries: 0, shouldRetry: () => true, delay: () => 0 },
    ),
  ).rejects.toBe(failure);
  expect(attempts).toBe(1);

  const indices: Array<number> = [];
  attempts = 0;
  const result = await withRetry(
    async () => {
      attempts++;
      if (attempts < 3) {
        throw failure;
      }
      return "recovered";
    },
    {
      retries: 3,
      shouldRetry: () => true,
      delay: (index) => {
        indices.push(index);
        return 0;
      },
    },
  );
  expect(result).toBe("recovered");
  expect(attempts).toBe(3);
  expect(indices).toEqual([0, 1]);
});

it("rejects invalid retry budgets before running the operation", async () => {
  let attempts = 0;
  for (const retries of [-1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    await expect(
      withRetry(
        async () => {
          attempts++;
        },
        { retries, shouldRetry: () => true, delay: () => 0 },
      ),
    ).rejects.toThrow("retries must be a non-negative safe integer");
  }
  expect(attempts).toBe(0);
});
