# Function Design

Guidelines and examples for writing clear, focused, and maintainable TypeScript functions.

Apply these principles when creating or refactoring functions. Treat them as heuristics rather than rigid rules.

The goal is to make function intent and behavior easy to understand without introducing unnecessary abstractions.

## 1. Single Responsibility

A function should have one coherent responsibility.

Avoid mixing unrelated concerns such as validation, persistence, notifications, and formatting in a single function.

### Avoid

```ts
async function registerUser(input: RegisterUserInput) {
  if (!input.email.includes("@")) {
    throw new Error("Invalid email");
  }

  const user = await database.users.create(input);

  await emailService.sendWelcomeEmail(user.email);

  return user;
}
```

The function combines validation, persistence, and notification logic.

### Prefer

```ts
async function registerUser(input: RegisterUserInput) {
  validateRegistration(input);

  const user = await createUser(input);

  await sendWelcomeEmail(user.email);

  return user;
}
```

The main function now expresses the registration workflow clearly, while each helper handles a distinct responsibility.

**Important:** Orchestration is itself a valid responsibility. A function coordinating several operations does not automatically violate single responsibility.

### When not to extract

Avoid creating helpers that merely rename trivial operations without improving understanding.

```ts
// Unnecessary abstraction
function getUserEmail(user: User) {
  return user.email;
}
```

Prefer direct access when it is equally clear:

```ts
const email = user.email;
```

## 2. Prefer Early Returns

Early returns can reduce nesting and make exceptional conditions easier to identify.

### Avoid

```ts
function getDiscount(user: User): number {
  if (user.isActive) {
    if (user.isPremium) {
      return 0.2;
    } else {
      return 0.1;
    }
  } else {
    return 0;
  }
}
```

### Prefer

```ts
function getDiscount(user: User): number {
  if (!user.isActive) return 0;

  if (user.isPremium) return 0.2;

  return 0.1;
}
```

The main logic is easier to follow because unnecessary nesting has been removed.

### When not to apply

Avoid forcing early returns into code when a straightforward expression is clearer.

```ts
function isEligible(user: User): boolean {
  return user.isActive && user.age >= 18;
}
```

There is no benefit in expanding this into several branches.

## 3. Use Descriptive Names

Function names should communicate intent rather than implementation details.

### Avoid

```ts
function process(data: User[]) {
  return data.filter((x) => x.isActive);
}
```

### Prefer

```ts
function getActiveUsers(users: User[]): User[] {
  return users.filter((user) => user.isActive);
}
```

Prefer domain-specific names such as:

- `calculateInvoiceTotal`
- `validateRegistration`
- `findExpiredSessions`
- `createOrder`
- `sendWelcomeEmail`

Avoid vague names such as `handleData`, `processItems`, or `doWork` when more precise names are possible.

### When short names are fine

Short names are appropriate when their meaning is obvious from a narrow scope.

```ts
const total = prices.reduce(
  (sum, price) => sum + price,
  0,
);
```

Do not make names unnecessarily verbose.

## 4. Prefer Parameter Objects When Appropriate

An object parameter can improve readability when a function accepts several independent arguments.

### Avoid

```ts
function createUser(
  name: string,
  email: string,
  age: number,
  isAdmin: boolean,
) {
  // ...
}

createUser("Alex", "alex@example.com", 28, false);
```

The boolean argument is particularly difficult to understand at the call site.

### Prefer

```ts
interface CreateUserInput {
  name: string;
  email: string;
  age: number;
  isAdmin: boolean;
}

function createUser(input: CreateUserInput) {
  // ...
}

createUser({
  name: "Alex",
  email: "alex@example.com",
  age: 28,
  isAdmin: false,
});
```

Parameter objects are especially useful when:

- A function has more than three independent parameters.
- Parameters are optional or have defaults.
- Multiple parameters share similar types.
- Call sites are difficult to understand.
- The API is likely to evolve.

### When not to apply

Don't convert every function into an object-based API.

```ts
function add(a: number, b: number): number {
  return a + b;
}
```

This is already clear.

Likewise:

```ts
function findUserById(
  userId: string,
  includeDeleted = false,
) {
  // ...
}
```

A parameter object is optional here. Consider it if the API grows or call sites become confusing.

**Rule of thumb:** More than three parameters should trigger a design review, not automatic transformation.

## 5. Avoid Ambiguous Boolean Flags

Boolean flags can make call sites difficult to understand, especially when they substantially change behavior.

### Avoid

```ts
function getUsers(includeInactive: boolean) {
  // ...
}

getUsers(true);
```

The meaning of `true` is unclear without inspecting the function signature.

### Prefer

For a small set of related modes, an explicit union is often clearer:

```ts
type UserStatusFilter = "active" | "all";

function getUsers(status: UserStatusFilter) {
  // ...
}

getUsers("all");
```

For substantially different operations, separate functions may be preferable:

```ts
getActiveUsers();
getAllUsers();
```

### When booleans are appropriate

Boolean parameters are not inherently bad.

```ts
function setEnabled(enabled: boolean) {
  // ...
}
```

The argument has a clear meaning and does not represent unrelated behavior.

## 6. Extract Functions for Meaningful Reasons

Extract a helper when it:

- Represents a meaningful domain concept.
- Separates a distinct responsibility.
- Reduces meaningful duplication.
- Makes complex logic easier to understand.
- Creates a useful boundary for testing or reuse.

### Avoid

Unnecessary decomposition can make simple code harder to follow.

```ts
function isAdult(age: number): boolean {
  return age >= 18;
}

function canAccessContent(user: User): boolean {
  return isAdult(user.age);
}
```

When `isAdult` has no independent domain significance or reuse, this indirection may not help.

### Prefer

```ts
function canAccessContent(user: User): boolean {
  return user.age >= 18;
}
```

### When extraction helps

```ts
function calculateOrderTotal(order: Order): number {
  const subtotal = order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const discount = calculateDiscount(order, subtotal);
  const tax = calculateTax(order, subtotal - discount);

  return subtotal - discount + tax;
}
```

Here, discount and tax calculations represent meaningful business rules and may justify separate functions.

## 7. Keep Related Logic Together

Avoid scattering a simple operation across many files or functions.

### Avoid

```ts
function getSubtotal(order: Order): number {
  return sumItems(order.items);
}

function sumItems(items: OrderItem[]): number {
  return items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
}
```

If `sumItems` has no independent purpose, the extra indirection may be unnecessary.

### Prefer

```ts
function getSubtotal(order: Order): number {
  return order.items.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
}
```

Keep straightforward operations close to where they are used.

## 8. Prefer Predictable Behavior

Functions should make side effects and failure behavior clear.

### Avoid

```ts
function getUser(userId: string): User {
  const user = database.findUser(userId);

  analytics.track("user_fetched", { userId });

  return user;
}
```

The function name suggests retrieval, but it also performs analytics tracking.

### Prefer

When tracking is part of a larger workflow, make that orchestration explicit:

```ts
function loadUserProfile(userId: string): User {
  const user = database.findUser(userId);

  analytics.track("user_fetched", { userId });

  return user;
}
```

Or separate the operations if the side effect is optional:

```ts
const user = getUser(userId);

analytics.track("user_fetched", { userId });
```

**Important:** A descriptive name does not replace a clear contract. Document significant side effects when they are not obvious.

## 9. Avoid Overengineering

Do not introduce design patterns or abstractions for hypothetical future requirements.

### Avoid

```ts
interface NameFormatter {
  format(name: string): string;
}

class DefaultNameFormatter implements NameFormatter {
  format(name: string): string {
    return name.trim();
  }
}
```

### Prefer

```ts
function normalizeName(name: string): string {
  return name.trim();
}
```

Introduce an interface or class when it provides a meaningful architectural boundary, lifecycle, or polymorphic behavior.

## Function Design Checklist

Before finalizing a new or refactored function, consider:

1. Does its name clearly communicate its purpose?
2. Does it have one coherent responsibility?
3. Is its control flow straightforward?
4. Are its parameters understandable at call sites?
5. Are its types sufficiently expressive?
6. Are its side effects and failure conditions clear?
7. Would extracting or inlining helpers improve readability?
8. Does the implementation fit existing project conventions?
9. Have unnecessary abstractions been avoided?

Do not refactor solely to satisfy the checklist when the current implementation is already clear.

## Core Principle

**A good function makes its intent obvious and its behavior predictable.**

Prefer coherent responsibilities and simple control flow over arbitrary limits on function length, parameter count, or abstraction depth.