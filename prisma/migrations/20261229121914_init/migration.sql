-- CreateTable
CREATE TABLE "CronJob" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "expression" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'UTC',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CleanupRule" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "maxSizeMb" REAL,
    "maxAgeExpression" TEXT,
    "directoryAction" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "cronJobId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CleanupRule_cronJobId_fkey" FOREIGN KEY ("cronJobId") REFERENCES "CronJob" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CronExecution" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cronJobId" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "state" TEXT NOT NULL DEFAULT 'RUNNING',
    CONSTRAINT "CronExecution_cronJobId_fkey" FOREIGN KEY ("cronJobId") REFERENCES "CronJob" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RuleExecution" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cronJobId" INTEGER NOT NULL,
    "cronExecutionId" INTEGER NOT NULL,
    "cleanupRuleId" INTEGER NOT NULL,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    CONSTRAINT "RuleExecution_cronExecutionId_cronJobId_fkey" FOREIGN KEY ("cronExecutionId", "cronJobId") REFERENCES "CronExecution" ("id", "cronJobId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "RuleExecution_cleanupRuleId_cronJobId_fkey" FOREIGN KEY ("cleanupRuleId", "cronJobId") REFERENCES "CleanupRule" ("id", "cronJobId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RuleEvent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "outcome" TEXT NOT NULL,
    "targetPath" TEXT NOT NULL,
    "reason" TEXT,
    "ruleExecutionId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RuleEvent_ruleExecutionId_fkey" FOREIGN KEY ("ruleExecutionId") REFERENCES "RuleExecution" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CleanupRule_cronJobId_position_key" ON "CleanupRule"("cronJobId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "CleanupRule_id_cronJobId_key" ON "CleanupRule"("id", "cronJobId");

-- CreateIndex
CREATE UNIQUE INDEX "CronExecution_id_cronJobId_key" ON "CronExecution"("id", "cronJobId");

-- CreateIndex
CREATE UNIQUE INDEX "RuleExecution_cronExecutionId_cleanupRuleId_key" ON "RuleExecution"("cronExecutionId", "cleanupRuleId");

-- CreateIndex
CREATE INDEX "RuleEvent_ruleExecutionId_createdAt_idx" ON "RuleEvent"("ruleExecutionId", "createdAt");
