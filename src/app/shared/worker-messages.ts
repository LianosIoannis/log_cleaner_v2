type Page = { page: number; limit: number };

type WorkerCommand =
	| { action: "listJobs" }
	| { action: "getJob" | "deleteJob" | "listRules" | "getExecution" | "deleteRule"; id: number }
	| { action: "runJob"; id: number }
	| { action: "createJob" | "createRule" | "swapRules"; body: unknown }
	| { action: "updateJob" | "updateRule"; id: number; body: unknown }
	| { action: "listExecutions" | "listEvents"; id: number; pagination: Page }
	| { action: "listRuns"; pagination: Page; jobId: number | undefined; state: string | undefined }
	| {
			action: "listLogs";
			pagination: Page;
			jobId: number | undefined;
			outcome: string | undefined;
			search: string | undefined;
	  };

type WorkerRequest = { type: "request"; id: number; command: WorkerCommand } | { type: "shutdown" };

type ProgressEvent = {
	type: "progress";
	event: "job-started" | "job-finished" | "rule-started" | "rule-finished" | "rule-event";
	data: Record<string, unknown>;
};

type WorkerMessage =
	| ProgressEvent
	| { type: "ready" }
	| { type: "result"; id: number; data: unknown }
	| { type: "error"; id: number; status: number; message: string };

export type { Page, ProgressEvent, WorkerCommand, WorkerMessage, WorkerRequest };
