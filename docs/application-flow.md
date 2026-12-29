# Application flow

This diagram describes the intended high-level flow for the log-cleaner application. The file cleanup handler is implemented; the scheduler, runners, configuration interface, and directory cleanup are not implemented yet.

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
        createRuleRun --> ruleType{Rule type}
        ruleType -->|FILE| fileMatch[Discover matched files]
        fileMatch --> filePolicy[Delete if size exceeds maxSizeMb<br/>or modification age exceeds maxAgeExpression]
        ruleType -->|DIRECTORY| directoryMatch[Discover matched directories]
        directoryMatch --> directorySize{Directory size exceeds maxSizeMb?}
        directorySize -->|yes| directoryAction{Directory action}
        directorySize -->|no: SKIPPED| recordEvent
        directoryAction -->|EMPTY| emptyDir[Empty matched directory]
        directoryAction -->|DELETE_OLDEST| trimDir[Delete oldest contents<br/>until size is at or below maxSizeMb]
        filePolicy --> processTargets[Process matched targets]
        emptyDir --> processTargets
        trimDir --> processTargets
        processTargets --> recordEvent[Record RuleEvent per target<br/>DELETED, SKIPPED, READ_FAILED, or DELETE_FAILED]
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
