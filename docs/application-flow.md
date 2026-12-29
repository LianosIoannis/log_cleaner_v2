# Application flow

Run `npm start` to start the [Hono API](web-api.md) and its cleanup worker. The worker checks enabled jobs at startup, every five minutes, and after API changes to a job's configuration. For each job, it runs cleanup once if the latest scheduled time has passed and there is no execution since that time. A manual run or a failed attempt counts as an execution.

```mermaid
flowchart TD
    operator[Operator] --> configure[Create or update cron job and cleanup rules]
    configure --> validate[Validate schedule and rule configuration]
    validate -->|valid| persist[Save configuration through Prisma]
    validate -->|invalid| configError[Show validation errors]
    persist --> sqlite[(SQLite database in cleanup worker)]

    subgraph runtime[Scheduled cleanup runtime]
        scheduler[Check enabled jobs at startup,<br/>every five minutes, and after job changes]
        scheduler --> due{Latest scheduled time<br/>has no execution?}
        due -->|Yes, and no check or run in progress| loadRules[Load job and enabled rules<br/>ordered by position]
        loadRules -->|Job enabled| createRun[Create CronExecution<br/>state: RUNNING]
        createRun --> nextRule{Another rule?}
        nextRule -->|yes| createRuleRun[Create RuleExecution]
        createRuleRun --> ruleType{Rule type}
        ruleType -->|FILE| fileMatch[Discover matched files]
        fileMatch --> filePolicy[Delete if size exceeds maxSizeMb<br/>or modification age exceeds maxAgeExpression]
        ruleType -->|DIRECTORY| directoryConfig{Directory rule configured?}
        directoryConfig -->|yes| directoryMatch[Discover matched directories]
        directoryConfig -->|no| warn[Log a warning and skip the rule]
        warn --> finishRule
        directoryMatch --> directorySize{Directory size exceeds maxSizeMb?}
        directorySize -->|yes| directoryAction{Directory action}
        directorySize -->|no: SKIPPED| recordEvent
        directoryAction -->|EMPTY| emptyDir[Empty matched directory]
        directoryAction -->|DELETE_OLDEST| trimDir[Delete oldest immediate entries<br/>toward maxSizeMb]
        filePolicy --> processTargets[Process matched targets]
        emptyDir --> processTargets
        trimDir --> processTargets
        processTargets --> recordEvent[Record RuleEvent per target<br/>DELETED, SKIPPED, READ_FAILED, or DELETE_FAILED]
        recordEvent --> finishRule[Finish RuleExecution]
        finishRule --> nextRule
        nextRule -->|no| completeRun[Set finishedAt and state: COMPLETED]
        createRuleRun -->|Rule throws| failRun[Set finishedAt and state: FAILED]
    end

    sqlite --> scheduler
    recordEvent --> sqlite
    finishRule --> sqlite
    completeRun --> sqlite
    failRun --> sqlite

    sqlite --> history[Read execution history and derive event counts]
    history --> operator
    sqlite --> sse[Hono streams saved progress over SSE]
    sse --> operator
```

Event totals such as processed, deleted, skipped, and failed targets are derived by counting `RuleEvent` records by outcome. Rule positions are compacted by application logic after rules are deleted or reordered. Deleting records with dependent execution history is prevented by the database's restrictive relations.
