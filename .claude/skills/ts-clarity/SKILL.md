---
name: ts-clarity
description: >
  Apply when creating, implementing, or refactoring TypeScript or TSX code.
  Guide code changes toward readability, maintainability, type safety,
  clear responsibilities, meaningful documentation, and minimal complexity.
  Use when building new TypeScript features, modifying implementations,
  extracting functions, or restructuring existing TypeScript code.
---

# TS Clarity

Write TypeScript that is easy to read, understand, maintain, test, and modify.

Optimize for **correctness, clarity, and simplicity**, not cleverness, brevity, or architectural purity.

Follow these guidelines when creating or refactoring TypeScript code. Treat stylistic principles as heuristics, not absolute rules.

## 1. Respect the Existing Codebase

Before making changes:

- Inspect nearby code to understand existing patterns and conventions.
- Follow the project's architecture, naming, and file organization.
- Reuse existing types, functions, utilities, and dependencies where appropriate.
- Avoid introducing new libraries or abstractions without clear benefits.
- Keep changes focused on the requested task.
- Do not refactor unrelated code solely to satisfy stylistic preferences.

Project-specific conventions take precedence over this skill's stylistic recommendations unless they compromise correctness or type safety.

## 2. Write Clear, Focused Functions

- Each function should have one coherent responsibility.
- Use descriptive names that communicate intent.
- Prefer early returns to reduce unnecessary nesting.
- Keep control flow straightforward and predictable.
- Separate distinct responsibilities when doing so improves readability or testability.
- Avoid splitting functions merely because they are long.
- Do not extract helpers that obscure the overall logic.

A function's length is a signal to review its responsibilities, not an automatic reason to split it.

See [Function Design](references/functions.md) for examples.

## 3. Design Function Parameters Carefully

- Prefer positional parameters when there are few, clearly distinguishable arguments.
- Consider an object parameter when a function accepts more than three independent arguments.
- Prefer object parameters when arguments are optional, related, likely to evolve, or difficult to distinguish at call sites.
- Avoid introducing configuration objects for simple functions where positional arguments are clearer.
- Prefer named option types for public APIs when they improve readability and reuse.
- Avoid boolean parameters that significantly change behavior; consider separate functions or explicit variants.

The number of parameters is a heuristic, not a strict limit.

## 4. Prioritize Type Safety

- Avoid `any` unless there is a justified interoperability requirement.
- Prefer `unknown` for values whose type is not yet established.
- Narrow unknown values before using them.
- Prefer TypeScript inference for obvious local variables.
- Explicitly type public boundaries when doing so improves the contract.
- Avoid unnecessary type assertions and non-null assertions.
- Do not use type assertions to silence legitimate compiler errors.
- Use unions and discriminated unions when they make valid states and transitions clearer.
- Use generics only when they express a meaningful relationship between types.
- Prefer types that prevent invalid states instead of relying on comments or runtime assumptions.
- Validate external or untrusted data at runtime.

Do not introduce complex type-level programming when a simpler type expresses the same intent.

See [Type Design](references/types.md) for examples.

## 5. Write Meaningful Documentation

Use TypeDoc-compatible documentation comments for public APIs and non-obvious contracts.

Document:

- The purpose of an API when it is not self-evident.
- Important assumptions and constraints.
- Non-obvious parameters or return values.
- Side effects and externally visible behavior.
- Important error conditions and failure behavior.
- Business rules that cannot be inferred from the implementation.

Avoid:

- Comments that repeat what the code already communicates.
- Documentation for trivial private functions.
- Excessive `@param` and `@returns` descriptions that duplicate TypeScript types.
- Comments describing implementation steps rather than explaining intent.
- Outdated documentation that no longer reflects the code.

Prefer improving unclear names or types before adding comments to explain them.

See [Documentation and Refactoring](references/docs-and-refactoring.md) for examples.

## 6. Prefer Simple, Explicit Code

- Prefer readable expressions over clever one-liners.
- Avoid deeply nested conditionals where simpler control flow is possible.
- Prefer explicit behavior over hidden side effects.
- Avoid premature optimization and premature generalization.
- Introduce abstractions when they clarify responsibilities, reduce meaningful duplication, or establish useful boundaries.
- Do not create unnecessary classes, interfaces, wrappers, factories, or utility functions.
- Do not force design patterns into simple implementations.
- Keep related logic together when separating it would make understanding harder.

**The simplest appropriate solution is usually the best starting point.**

## 7. Handle Errors Deliberately

- Handle errors at the appropriate abstraction or application boundary.
- Preserve useful error context.
- Use descriptive error messages where they help diagnose failures.
- Never silently swallow unexpected exceptions.
- Avoid catching errors solely to rethrow them without added context.
- Prefer explicit failure handling when it makes behavior clearer.
- Do not introduce custom error classes unless they provide meaningful value.

Respect the project's established error-handling conventions.

## 8. Avoid Unnecessary Complexity

Before introducing an abstraction, consider:

1. Does it make the code easier to understand?
2. Does it represent a meaningful responsibility or domain concept?
3. Does it reduce meaningful duplication?
4. Does it improve maintainability or testability?
5. Is the additional indirection justified?

If the abstraction does not provide a clear benefit, prefer the simpler implementation.

Do not optimize for hypothetical future requirements.

## 9. Creating New Code

When implementing a new feature or module:

1. Understand the requested behavior and existing architecture.
2. Identify the simplest implementation that satisfies the requirements.
3. Define clear boundaries and types.
4. Implement focused functions with descriptive names.
5. Handle expected errors and edge cases.
6. Add meaningful documentation where needed.
7. Add or update relevant tests when appropriate.
8. Run the project's available verification tools.
9. Review the implementation for unnecessary complexity.

Prefer integrating with existing patterns over inventing new architectural conventions.

## 10. Refactoring Existing Code

When refactoring:

1. Understand the current behavior before changing the implementation.
2. Identify the specific clarity or maintainability problem.
3. Preserve observable behavior unless a change is explicitly requested.
4. Make the smallest coherent set of improvements.
5. Improve names, responsibilities, control flow, and types where beneficial.
6. Avoid introducing abstractions without justification.
7. Preserve or update existing tests.
8. Verify that the refactoring has not introduced regressions.
9. Review the diff for unrelated modifications.

Do not combine refactoring with unrelated feature changes.

See [Documentation and Refactoring](references/docs-and-refactoring.md) for examples.

## 11. Formatting, Linting, and Verification

Use the project's existing tools and configuration.

After creating or modifying TypeScript code:

### Biome

- Check whether Biome is installed in the project.
- Prefer the project's existing package scripts and configuration.
- When available, run Biome on changed files rather than unnecessarily formatting the entire repository.
- Apply safe formatting and lint fixes using the project's configured workflow.
- Resolve remaining applicable diagnostics.
- Run verification again after fixes.

For projects with Biome installed, a typical command is:

```bash
npx biome check --write path/to/changed-file.ts
```

Then verify:

```bash
npx biome check path/to/changed-file.ts
```

Do not install, upgrade, or reconfigure Biome unless explicitly requested.

### Type Checking

- Run the project's existing TypeScript type-check command when available.
- Resolve TypeScript errors introduced by the changes.
- Do not use unsafe assertions or suppression comments merely to make type checking pass.

### Tests

- Run relevant tests when available.
- Add or update tests when behavior changes or the implementation introduces meaningful new cases.
- Do not rewrite unrelated tests.

### Verification Reporting

- Report which checks were executed.
- Report failures that remain unresolved.
- State clearly when verification could not be performed.
- Never claim that checks passed without executing them.

## 12. Final Code Review

Before completing a task, review the changed code:

- Is the requested behavior implemented correctly?
- Is the code easy to understand without excessive explanation?
- Do functions have coherent responsibilities?
- Are names descriptive and consistent?
- Are types safe without unnecessary complexity?
- Is documentation useful rather than redundant?
- Are abstractions justified?
- Are edge cases and failures handled appropriately?
- Are changes limited to the requested scope?
- Have available verification checks been executed?

Improve the implementation when a meaningful issue is found. Avoid further changes for purely subjective style preferences.

## Decision Priorities

When guidelines conflict, prioritize:

1. Correctness and required behavior.
2. Type safety and reliable error handling.
3. Clarity and maintainability.
4. Existing project conventions.
5. Simplicity and minimal scope.
6. Stylistic preferences.

Never sacrifice correctness to satisfy a stylistic heuristic.

## Core Principle

**Write code that is easy for the next developer to understand and safely modify.**

Prefer meaningful improvements over mechanical rule-following.

Good TypeScript is not necessarily the shortest, most abstract, most strongly typed, or most heavily documented TypeScript. It is code whose intent, behavior, and constraints are clear.