# Application flow

This diagram describes the intended high-level flow for the log-cleaner application. The scheduler, configuration interface, and cleanup runtime are not implemented yet.

```mermaid
flowchart TD
    operator[Operator] --> configure[Create or update cron job and cleanup rules]
    configure --> validate[Validate schedule and rule configuration]
    validate -->|valid| persist[Save configuration through Prisma]
    validate -->|invalid| configError[Show validation errors]
    persist --> sqlite[(SQLite database)]

    subgraph runtime[Scheduled cleanup runtime]
        scheduler[Register enabled jobs with Croner]
        scheduler --> due{Job is due}
        due --> createRun[Create CronExecution<br/>state: RUNNING]
        createRun --> loadRules[Load enabled rules<br/>ordered by position]
        loadRules --> nextRule{Another rule?}
        nextRule -->|yes| createRuleRun[Create RuleExecution]
        createRuleRun --> match[Match targets using the rule glob]
        match --> ruleType{Rule type}
        ruleType -->|FILE| filePolicy[Evaluate file rule settings<br/>maxSizeMb and/or maxAgeExpression]
        ruleType -->|DIRECTORY| directoryAction{Directory action}
        directoryAction -->|EMPTY| emptyDir[Empty matched directory]
        directoryAction -->|DELETE_OLDEST| trimDir[Delete oldest contents<br/>until maxSizeMb is satisfied]
        filePolicy --> processTargets[Process matched targets]
        emptyDir --> processTargets
        trimDir --> processTargets
        processTargets --> recordEvent[Record RuleEvent per target<br/>DELETED, SKIPPED, or DELETE_FAILED]
        recordEvent --> finishRule[Finish RuleExecution]
        finishRule --> nextRule
        nextRule -->|no| completeRun[Set finishedAt and final CronExecution state]
        createRun -->|run-level failure| failRun[Set finishedAt and state: FAILED]
    end

    sqlite --> scheduler
    persist --> scheduler
    recordEvent --> sqlite
    finishRule --> sqlite
    completeRun --> sqlite
    failRun --> sqlite

    sqlite --> history[Read execution history and derive event counts]
    history --> operator
```

Event totals such as processed, deleted, skipped, and failed targets are derived by counting `RuleEvent` records by outcome. Rule positions are compacted by application logic after rules are deleted or reordered. Deleting records with dependent execution history is prevented by the database's restrictive relations.
