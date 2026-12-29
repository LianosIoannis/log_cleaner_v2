# Type Design

Guidelines and examples for writing safe, expressive, and maintainable TypeScript types.

Apply these principles when creating or refactoring TypeScript code.

The goal is to use TypeScript's type system to communicate intent, prevent mistakes, and make code easier to understand without introducing unnecessary complexity.

**Prefer types that are clear and reliable over types that are merely sophisticated.**

## 1. Prefer `unknown` Over `any`

Use `unknown` when the type of a value is not yet established.

Unlike `any`, `unknown` requires validation or narrowing before accessing properties or performing operations.

### Avoid

```ts
function getErrorMessage(error: any): string {
  return error.message;
}
```

This assumes every thrown value has a `message` property.

### Prefer

```ts
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
```

This safely handles values that are not instances of `Error`.

### When `any` may be appropriate

`any` can be justified at carefully isolated interoperability boundaries, such as working with legacy libraries or external APIs whose types cannot be represented accurately.

When using `any`:

- Keep it localized.
- Explain why it is necessary when the reason is not obvious.
- Avoid propagating it into the rest of the application.
- Replace it with safer types when practical.

Do not use `any` merely to bypass compiler errors.

## 2. Prefer Type Inference When Types Are Obvious

TypeScript can often infer local variable types without explicit annotations.

### Avoid

```ts
const userName: string = "Alex";
const retryCount: number = 3;
const isActive: boolean = true;
```

### Prefer

```ts
const userName = "Alex";
const retryCount = 3;
const isActive = true;
```

Explicit annotations add little value here.

### When explicit types help

Use explicit types when they communicate a meaningful contract or prevent unintended inference.

```ts
interface User {
  id: string;
  name: string;
}

function findUser(id: string): User | undefined {
  return users.find((user) => user.id === id);
}
```

An explicit return type communicates the function's contract and helps catch incompatible implementation changes.

**Rule of thumb:** Prefer inference for implementation details and explicit types where a contract matters.

## 3. Model Valid States Explicitly

Avoid type designs that permit invalid combinations of values.

### Avoid

```ts
interface RequestState<T> {
  loading: boolean;
  data?: T;
  error?: string;
}
```

This allows confusing states such as:

```ts
const state: RequestState<User> = {
  loading: true,
  data: user,
  error: "Request failed",
};
```

### Prefer

```ts
type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };
```

Each variant represents a valid state.

```ts
function getUserName(
  state: RequestState<User>,
): string | undefined {
  if (state.status !== "success") {
    return undefined;
  }

  return state.data.name;
}
```

TypeScript narrows the union based on `status`.

### When not to use a discriminated union

For simple independent values, a union may introduce unnecessary complexity.

```ts
interface UserPreferences {
  darkMode: boolean;
  notificationsEnabled: boolean;
}
```

These booleans represent independent settings, not mutually exclusive states.

## 4. Avoid Unnecessary Type Assertions

Type assertions tell the compiler to trust information it cannot verify.

They do not validate values at runtime.

### Avoid

```ts
const user = JSON.parse(response) as User;
```

This assumes the parsed data matches `User`, even if the external response is malformed.

### Prefer

```ts
interface User {
  id: string;
  name: string;
}

function isUser(value: unknown): value is User {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  if (!("id" in value) || !("name" in value)) {
    return false;
  }

  return (
    typeof value.id === "string" &&
    typeof value.name === "string"
  );
}

function parseUser(response: string): User {
  const value: unknown = JSON.parse(response);

  if (!isUser(value)) {
    throw new Error("Invalid user response");
  }

  return value;
}
```

The runtime validation establishes that the data matches the required structure.

### When assertions are appropriate

Assertions can be useful when the developer has information that TypeScript cannot infer.

Examples include:

- Interoperability with correctly validated external libraries.
- DOM APIs where a runtime invariant is guaranteed by the application.
- Narrowing around known limitations of TypeScript's analysis.

Prefer narrowing or validation whenever practical.

Do not introduce unsafe assertions simply to eliminate type errors.

## 5. Use Generics to Express Relationships

Generics are valuable when they represent a meaningful relationship between inputs and outputs.

### Avoid

```ts
function identity(value: any): any {
  return value;
}
```

The relationship between the input and output types is lost.

### Prefer

```ts
function identity<T>(value: T): T {
  return value;
}
```

TypeScript preserves the input type:

```ts
const name = identity("Alex"); // string
const count = identity(42); // number
```

### Avoid unnecessary generics

```ts
function getUserName<T extends User>(user: T): string {
  return user.name;
}
```

The generic parameter adds no value because the return type does not depend on the specific subtype.

### Prefer

```ts
function getUserName(user: User): string {
  return user.name;
}
```

**Use generics when they preserve useful type relationships, not simply to make an API appear flexible.**

## 6. Prefer Explicit Domain Types Over Primitive Ambiguity

When several primitive values have different meanings, named types can make APIs easier to understand.

### Avoid

```ts
function createPayment(
  userId: string,
  amount: number,
  currency: string,
) {
  // ...
}
```

The meaning and constraints of each argument may not be obvious.

### Prefer

```ts
type Currency = "EUR" | "USD" | "GBP";

interface CreatePaymentInput {
  userId: string;
  amountInCents: number;
  currency: Currency;
}

function createPayment(input: CreatePaymentInput) {
  // ...
}
```

The interface communicates the expected shape, and the currency union restricts supported values.

### When not to introduce domain types

Avoid creating aliases for every primitive without meaningful benefit.

```ts
type FirstName = string;
type LastName = string;
type Description = string;
```

These aliases do not provide additional compile-time safety and may introduce unnecessary indirection.

Use named types when they improve a contract or express a meaningful domain concept.

## 7. Use `as const` and `satisfies` Where Helpful

Use `as const` when literal values should remain narrow and immutable at the type level.

```ts
const roles = ["admin", "editor", "viewer"] as const;

type Role = (typeof roles)[number];
```

`Role` becomes:

```ts
type Role = "admin" | "editor" | "viewer";
```

Use `satisfies` when an expression should be checked against a contract without unnecessarily replacing its inferred type.

```ts
type Role = "admin" | "editor";

const permissions = {
  admin: ["read", "write", "delete"],
  editor: ["read", "write"],
} satisfies Record<Role, string[]>;
```

This verifies that the required role keys exist.

### When not to apply

Avoid adding `as const` or `satisfies` when ordinary inference or a simple type annotation already expresses the intended contract.

Choose the simplest approach that preserves the necessary guarantees.

## 8. Prefer Clear Utility Types

TypeScript provides built-in utility types for common transformations.

Use them when they express the intended relationship clearly.

### Example

```ts
interface User {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

type CreateUserInput = Pick<User, "name" | "email">;
```

This is appropriate when the creation input intentionally shares those field definitions with `User`.

### When a separate interface is clearer

```ts
interface CreateUserInput {
  name: string;
  email: string;
  password: string;
}
```

A separate interface is often preferable when the input represents an independent API contract with different requirements.

Avoid deeply nested combinations of `Pick`, `Omit`, `Partial`, `Required`, and conditional types when they make the resulting type difficult to understand.

## 9. Avoid Overly Complex Type-Level Programming

TypeScript's advanced type system is powerful, but complicated types can make code harder to maintain.

### Avoid

```ts
type Result<T> = T extends (...args: infer P) => infer R
  ? P extends []
    ? R extends Promise<infer U>
      ? Awaited<U>
      : R
    : never
  : never;
```

This kind of conditional type may be justified in a reusable library, but it is often excessive for application code.

### Prefer

Use a direct type when the intended shape is known.

```ts
type UserResult = Promise<User>;
```

When extracting the resolved return type of a function is genuinely useful, prefer standard utility types:

```ts
type UserResult = Awaited<ReturnType<typeof fetchUser>>;
```

### Guideline

Before introducing advanced types, consider:

1. Is the complexity necessary?
2. Does it prevent a meaningful class of errors?
3. Is there a simpler representation?
4. Will other developers easily understand it?
5. Is the abstraction useful beyond one implementation?

Use the simplest type that accurately expresses the contract.

## 10. Use Explicit Nullability

Avoid hiding the possibility that a value may be missing.

### Avoid

```ts
function getUser(id: string): User {
  return users.find((user) => user.id === id)!;
}
```

The non-null assertion suppresses a potentially legitimate failure case.

### Prefer

```ts
function getUser(id: string): User | undefined {
  return users.find((user) => user.id === id);
}
```

The caller must account for the missing user.

Alternatively, when absence should be treated as an error:

```ts
function requireUser(id: string): User {
  const user = users.find((user) => user.id === id);

  if (!user) {
    throw new Error(`User not found: ${id}`);
  }

  return user;
}
```

Choose the contract that matches the expected application behavior.

## 11. Prefer `readonly` for Non-Mutating Contracts

Use `readonly` when callers should not expect a function to mutate their data.

### Avoid

```ts
function calculateTotal(items: OrderItem[]): number {
  return items.reduce(
    (total, item) => total + item.price,
    0,
  );
}
```

The function does not mutate `items`, but its parameter type permits mutation.

### Prefer

```ts
function calculateTotal(
  items: readonly OrderItem[],
): number {
  return items.reduce(
    (total, item) => total + item.price,
    0,
  );
}
```

This makes the non-mutating contract explicit.

### When not to apply

Do not force immutability onto functions whose purpose is to mutate collections.

```ts
function appendItem(
  items: OrderItem[],
  item: OrderItem,
): void {
  items.push(item);
}
```

Mutation is appropriate when it is intentional, clearly communicated, and consistent with project conventions.

Remember that TypeScript's `readonly` is a compile-time restriction, not runtime immutability.

## 12. Validate External Data at Boundaries

TypeScript types do not automatically validate network responses, environment variables, stored JSON, or user-provided data.

### Avoid

```ts
async function fetchUser(): Promise<User> {
  const response = await fetch("/api/user");

  return response.json();
}
```

This trusts the response shape without verification.

### Prefer

```ts
async function fetchUser(): Promise<User> {
  const response = await fetch("/api/user");

  if (!response.ok) {
    throw new Error("Failed to fetch user");
  }

  const value: unknown = await response.json();

  if (!isUser(value)) {
    throw new Error("Invalid user response");
  }

  return value;
}
```

Here, `isUser` is the runtime type guard defined earlier.

For complex schemas, prefer an existing runtime validation library already used by the project rather than writing a large collection of custom validators.

Do not install new validation dependencies unless the task justifies them.

## Type Design Checklist

Before finalizing new or refactored TypeScript code, consider:

1. Do the types accurately represent valid data and states?
2. Are external values validated at appropriate boundaries?
3. Have unsafe `any` types and unnecessary assertions been avoided?
4. Is type inference used where it improves readability?
5. Are important API contracts sufficiently explicit?
6. Do generics express meaningful type relationships?
7. Are nullability and failure cases handled correctly?
8. Are type definitions understandable without excessive mental effort?
9. Are existing project conventions respected?
10. Can the same safety be achieved with simpler types?

Do not introduce additional type complexity solely to satisfy these guidelines.

## Core Principle

**Use TypeScript's type system to clarify intent and prevent real mistakes, not to maximize type-system sophistication.**

The best type is one that accurately communicates the contract, provides useful guarantees, and remains easy for developers to understand and maintain.