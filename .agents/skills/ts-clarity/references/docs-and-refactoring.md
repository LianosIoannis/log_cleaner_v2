# Documentation and Refactoring

Guidelines and examples for documenting TypeScript code and safely refactoring existing implementations.

Apply these principles when creating or refactoring TypeScript or TSX code.

The goal is to make code easier to understand, maintain, and modify while preserving correctness and avoiding unnecessary complexity.

**Documentation should explain what code cannot clearly communicate on its own. Refactoring should improve structure without unintentionally changing behavior.**

## 1. Write Documentation That Adds Value

Use TypeDoc-compatible documentation comments for public APIs and non-obvious contracts.

Prefer documenting:

- Purpose and business intent.
- Important assumptions and constraints.
- Side effects and externally observable behavior.
- Non-obvious parameter semantics.
- Important error conditions.
- Behavior that cannot be inferred from types or naming.

### Avoid

```ts
/**
 * Gets a user by ID.
 *
 * @param id - The user ID.
 * @returns The user.
 */
function getUserById(id: string): User | undefined {
  return users.find((user) => user.id === id);
}
```

The documentation adds little information beyond the function signature.

### Prefer

```ts
/**
 * Finds an active user by their identifier.
 *
 * Deleted and suspended users are excluded.
 * Returns undefined when no eligible user exists.
 */
function findActiveUser(
  id: string,
): User | undefined {
  return users.find(
    (user) =>
      user.id === id &&
      user.status === "active",
  );
}
```

The documentation communicates a meaningful business constraint.

### When documentation is unnecessary

For simple, self-explanatory private functions:

```ts
function isExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}
```

Prefer clear naming over redundant comments.

## 2. Document Contracts, Not Implementation Steps

Documentation should describe behavior and constraints rather than narrate every line.

### Avoid

```ts
/**
 * Loops through items.
 * Multiplies price by quantity.
 * Adds the results together.
 */
function calculateSubtotal(
  items: readonly OrderItem[],
): number {
  return items.reduce(
    (sum, item) =>
      sum + item.price * item.quantity,
    0,
  );
}
```

These comments simply repeat the implementation.

### Prefer

```ts
/**
 * Calculates the order subtotal before discounts and taxes.
 *
 * Prices are expected to be expressed in minor currency units.
 */
function calculateSubtotal(
  items: readonly OrderItem[],
): number {
  return items.reduce(
    (sum, item) =>
      sum + item.price * item.quantity,
    0,
  );
}
```

The documentation explains the contract, including the unit of measurement.

## 3. Document Side Effects and Failure Conditions

Public functions should communicate important behavior that callers cannot easily infer.

### Example

```ts
/**
 * Transfers funds between two accounts.
 *
 * The transfer is executed atomically.
 *
 * @param input - Source account, destination account,
 * and transfer amount in minor currency units.
 * @returns The completed transfer record.
 * @throws {InsufficientFundsError}
 * When the source account lacks sufficient funds.
 * @throws {AccountNotFoundError}
 * When either account does not exist.
 */
async function transferFunds(
  input: TransferFundsInput,
): Promise<Transfer> {
  return bankingService.transfer(input);
}
```

Document guarantees such as atomicity only when the implementation actually provides them.

### When not to add `@throws`

Do not document every possible unexpected exception.

Focus on meaningful failures that callers are expected to handle.

## 4. Keep Documentation Synchronized

When changing a function:

1. Review its existing documentation.
2. Remove statements that no longer describe its behavior.
3. Update parameter and return-value descriptions when contracts change.
4. Preserve relevant constraints and business rules.
5. Avoid adding redundant documentation to compensate for unclear code.

Outdated documentation is often worse than no documentation.

### Avoid

```ts
/**
 * Returns all users, including inactive accounts.
 */
function getUsers(): User[] {
  return users.filter(
    (user) => user.isActive,
  );
}
```

The comment contradicts the implementation.

### Prefer

```ts
/**
 * Returns active users only.
 */
function getActiveUsers(): User[] {
  return users.filter(
    (user) => user.isActive,
  );
}
```

Where the function name already communicates everything important, the comment can be omitted.

## 5. Preserve Observable Behavior During Refactoring

Refactoring changes internal structure without intentionally changing externally observable behavior.

Before modifying existing code, understand:

- Inputs and outputs.
- Error conditions and error types.
- Side effects.
- Operation ordering.
- Asynchronous behavior.
- Edge cases.
- Public API contracts.

### Before

```ts
function getDisplayName(
  user: User,
): string {
  if (user.nickname) {
    return user.nickname;
  } else {
    return user.firstName;
  }
}
```

### After

```ts
function getDisplayName(
  user: User,
): string {
  return user.nickname || user.firstName;
}
```

This simplifies control flow while preserving the original behavior.

The logical OR operator is intentional here because the original implementation also treats empty strings as falsy.

### Avoid accidental behavior changes

```ts
function getDisplayName(
  user: User,
): string {
  return user.nickname ?? user.firstName;
}
```

This version is not necessarily equivalent.

The nullish coalescing operator preserves empty strings, whereas the original conditional does not.

**Important:** Similar-looking expressions are not always behaviorally equivalent.

## 6. Avoid Mixing Refactoring with Feature Changes

Keep refactoring focused on an identified maintainability or clarity problem.

### Avoid

When asked to improve the readability of a function:

- Changing its external behavior.
- Renaming unrelated public APIs.
- Introducing new dependencies.
- Reorganizing unrelated modules.
- Replacing established architectural patterns.
- Reformatting the entire repository unnecessarily.

### Prefer

1. Identify the specific problem.
2. Make the smallest coherent improvement.
3. Preserve existing behavior.
4. Run relevant checks.
5. Review the diff for unrelated modifications.

Do not expand a small refactoring into an architectural redesign without a clear requirement.

## 7. Preserve Error Semantics

Error behavior is part of a function's observable contract.

### Before

```ts
function requireUser(id: string): User {
  const user = users.find(
    (user) => user.id === id,
  );

  if (!user) {
    throw new UserNotFoundError(id);
  }

  return user;
}
```

### Incorrect refactoring

```ts
function requireUser(
  id: string,
): User | undefined {
  return users.find(
    (user) => user.id === id,
  );
}
```

This silently changes the function's contract from throwing an error to returning `undefined`.

### Prefer

```ts
function requireUser(id: string): User {
  const user = findUserById(id);

  if (!user) {
    throw new UserNotFoundError(id);
  }

  return user;
}
```

The implementation is reorganized while preserving the error contract.

When refactoring, do not silently change:

- Thrown error types.
- Expected failure conditions.
- Return-value semantics.
- Error propagation.
- Logging or recovery behavior.

## 8. Preserve Side Effects and Their Ordering

Refactoring asynchronous functions requires special care.

### Before

```ts
async function createOrder(
  input: CreateOrderInput,
): Promise<Order> {
  const order = await database.orders.create(input);

  await inventory.reserve(order.items);

  await notifications.sendOrderConfirmation(order);

  return order;
}
```

### Incorrect refactoring

```ts
async function createOrder(
  input: CreateOrderInput,
): Promise<Order> {
  const order = await database.orders.create(input);

  await Promise.all([
    inventory.reserve(order.items),
    notifications.sendOrderConfirmation(order),
  ]);

  return order;
}
```

This changes the execution semantics.

The notification can now be sent before inventory reservation succeeds.

### Prefer

```ts
async function createOrder(
  input: CreateOrderInput,
): Promise<Order> {
  const order = await persistOrder(input);

  await reserveOrderInventory(order);
  await sendOrderConfirmation(order);

  return order;
}
```

The original operation ordering is preserved.

**Rule:** Do not introduce concurrency during a behavior-preserving refactoring unless equivalence is established.

## 9. Extract Functions Without Hiding Behavior

Function extraction should improve readability, not simply move complexity elsewhere.

### Avoid

```ts
function processOrder(order: Order): void {
  doStepOne(order);
  doStepTwo(order);
  doStepThree(order);
}
```

Generic helper names do not explain the workflow.

### Prefer

```ts
function processOrder(order: Order): void {
  validateOrder(order);
  reserveInventory(order);
  recordOrderProcessing(order);
}
```

These names communicate meaningful responsibilities.

### When not to extract

Avoid breaking simple code into multiple helpers solely to shorten a function.

```ts
function getFullName(user: User): string {
  return `${user.firstName} ${user.lastName}`;
}
```

This does not need additional abstraction unless the domain requires more sophisticated name formatting.

## 10. Improve Naming Without Changing Contracts

Renaming local variables and private helpers can improve readability with limited risk.

### Before

```ts
function calc(data: OrderItem[]): number {
  return data.reduce(
    (x, y) => x + y.price * y.quantity,
    0,
  );
}
```

### After

```ts
function calculateSubtotal(
  items: readonly OrderItem[],
): number {
  return items.reduce(
    (subtotal, item) =>
      subtotal + item.price * item.quantity,
    0,
  );
}
```

This improves naming and communicates that the function does not mutate the input array.

### Public API caution

Renaming exported functions, types, classes, or properties may break consumers.

Before renaming a public API:

- Inspect its usages.
- Consider compatibility requirements.
- Update affected callers when the change is authorized.
- Avoid unnecessary public API changes during focused refactoring.

Do not assume a rename is harmless merely because runtime logic remains unchanged.

## 11. Add Tests Around Existing Behavior

When refactoring nontrivial logic, use existing tests to establish expected behavior.

Tests should cover meaningful cases such as:

- Normal execution.
- Boundary values.
- Missing or invalid inputs.
- Expected error conditions.
- Important side effects.
- Asynchronous operation ordering.

### Example

```ts
import { describe, expect, it } from "vitest";

describe("getDisplayName", () => {
  it("prefers a non-empty nickname", () => {
    expect(
      getDisplayName({
        nickname: "Alex",
        firstName: "Alexander",
      }),
    ).toBe("Alex");
  });

  it("falls back when nickname is empty", () => {
    expect(
      getDisplayName({
        nickname: "",
        firstName: "Alexander",
      }),
    ).toBe("Alexander");
  });
});
```

This illustrates how tests can protect subtle behavior during refactoring.

Use the project's existing test framework rather than introducing a new one solely for the examples.

If behavior is unclear, inspect existing usages and tests before changing it.

## 12. Avoid Documentation and Refactoring Noise

Do not optimize for the number of comments, helper functions, or changed lines.

### Documentation noise

Avoid:

```ts
// Check if user is active
if (user.isActive) {
  // Return true
  return true;
}
```

Prefer:

```ts
return user.isActive;
```

### Abstraction noise

Avoid creating a separate class for every small operation when a function is sufficient.

### Diff noise

Avoid formatting unrelated files or reorganizing code outside the requested scope.

The goal is meaningful improvement, not maximum modification.

## 13. Verify Refactoring Results

After refactoring TypeScript code:

1. Run relevant existing tests.
2. Run the project's TypeScript type checker.
3. Run Biome checks when Biome is installed.
4. Fix applicable diagnostics introduced by the changes.
5. Review the final diff.
6. Confirm that public contracts and observable behavior remain unchanged.
7. Report verification steps that could not be completed.

When using Biome, prefer the project's existing scripts and configuration.

For example, when Biome is available:

```bash
npx biome check --write path/to/changed-file.ts
npx biome check path/to/changed-file.ts
```

Avoid applying automated fixes to unrelated files.

Do not install or reconfigure project tooling unless explicitly requested.

## Documentation Checklist

Before finalizing documentation, consider:

1. Does it explain information not obvious from the code?
2. Are important constraints and assumptions documented?
3. Are relevant side effects and failure conditions clear?
4. Does it match the actual implementation?
5. Can unclear documentation be replaced with better naming or types?
6. Are redundant comments avoided?

## Refactoring Checklist

Before completing a refactoring task, consider:

1. Is observable behavior preserved?
2. Are public APIs and error contracts unchanged?
3. Are side effects and operation ordering maintained?
4. Is the code easier to understand?
5. Are new abstractions justified?
6. Are unrelated changes avoided?
7. Are existing tests passing?
8. Have available linting and type-checking tools been executed?
9. Is the final diff focused and understandable?

## Core Principles

**Documentation explains intent, constraints, and contracts — not obvious syntax.**

**Refactoring improves structure while preserving observable behavior.**

Prefer changes that make code easier for the next developer to understand and safely modify.

Avoid documentation noise, unnecessary abstractions, and unrelated modifications.