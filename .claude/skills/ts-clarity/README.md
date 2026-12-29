# TS Clarity

**An opinionated Agent Skill for writing clear, maintainable, and type-safe TypeScript.**

TS Clarity helps AI coding agents create and refactor TypeScript with an emphasis on readability, simplicity, and maintainability.

It encourages practical engineering principles without enforcing rigid rules or introducing unnecessary complexity.

## Installation

Install using the [Skills CLI](https://skills.sh):

```bash
npx skills add LianosIoannis/ts-clarity
```

Install globally:

```bash
npx skills add LianosIoannis/ts-clarity -g
```

Install for a specific agent, such as Codex:

```bash
npx skills add LianosIoannis/ts-clarity -g -a codex
```

The skill is designed for coding agents that support the [Agent Skills specification](https://agentskills.io).

## When to Use

TS Clarity is intended to activate when an agent is:

- Creating new TypeScript or TSX code.
- Implementing features in an existing TypeScript project.
- Refactoring functions, classes, or modules.
- Improving code structure, readability, or maintainability.
- Restructuring existing TypeScript code without changing its behavior.

It is not intended for general TypeScript explanations or read-only code reviews.

## Principles

### Clear Functions

- Give each function one coherent responsibility.
- Prefer descriptive naming and straightforward control flow.
- Use early returns to reduce unnecessary nesting.
- Extract functions when doing so improves readability or separation of responsibilities.

### Pragmatic API Design

- Prefer clear, understandable function signatures.
- Consider object parameters when a function accepts more than three independent arguments.
- Avoid boolean flags that significantly alter behavior.
- Treat parameter-count thresholds as heuristics, not strict rules.

### Type Safety

- Prefer `unknown` over unsafe `any`.
- Use type inference when appropriate.
- Avoid unnecessary type assertions.
- Use unions and discriminated unions to model valid states.
- Validate external data at runtime.

### Meaningful Documentation

- Use TypeDoc-compatible comments for public APIs and non-obvious contracts.
- Document intent, constraints, side effects, and important failure conditions.
- Avoid redundant comments that repeat what the code already expresses.

### Simple, Maintainable Code

- Prefer clarity over cleverness.
- Avoid premature abstraction and overengineering.
- Keep related logic together when appropriate.
- Respect existing project conventions.
- Keep changes focused on the requested task.

### Automated Verification

When the project provides the relevant tooling, TS Clarity instructs agents to:

- Run Biome formatting and lint checks.
- Apply safe automated fixes.
- Run TypeScript type checking.
- Execute relevant tests.
- Report verification failures or unavailable checks.

TS Clarity does not install or reconfigure these tools automatically.

## Usage

Once installed, the skill can be selected automatically by compatible agents when creating or refactoring TypeScript code.

You can also invoke it explicitly:

> Use ts-clarity to implement a TypeScript service for managing user sessions.

Or:

> Use ts-clarity to refactor this module for readability while preserving its existing behavior.

Automatic activation depends on the agent's skill-discovery implementation.

## Project Structure

```text
ts-clarity/
├── SKILL.md
├── README.md
├── LICENSE
└── references/
    ├── functions.md
    ├── types.md
    └── docs-and-refactoring.md
```

- **SKILL.md:** Core instructions and workflows.
- **references/functions.md:** Function responsibilities, naming, and parameter design.
- **references/types.md:** Type safety and practical TypeScript patterns.
- **references/docs-and-refactoring.md:** Documentation and behavior-preserving refactoring examples.

## Design Philosophy

TS Clarity follows a few guiding ideas:

**Clarity over cleverness.** Code should communicate intent without requiring unnecessary mental effort.

**Pragmatism over rigid rules.** Engineering principles are guidelines, not universal laws.

**Simplicity over premature abstraction.** Introduce complexity only when it provides meaningful value.

**Correctness over style.** Never sacrifice expected behavior to satisfy a stylistic preference.

**Consistency over personal preference.** Respect established codebase conventions.

The goal is not to generate the most abstract, shortest, or most heavily documented TypeScript.

The goal is to generate code that another developer can easily understand and safely modify.

## Contributing

Contributions are welcome.

When proposing a new guideline or example:

1. Explain the readability or maintainability problem it addresses.
2. Provide a small, realistic TypeScript example.
3. Demonstrate when the guideline is useful.
4. Consider situations where applying it would be unnecessary or counterproductive.
5. Avoid introducing rules that duplicate existing linting or formatting tools.

Prefer practical improvements over additional stylistic restrictions.

## License

MIT License. See [LICENSE](LICENSE) for details.