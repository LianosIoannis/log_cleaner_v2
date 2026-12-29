import type { ProgressEvent } from "../shared/worker-messages.ts";

/** Sends saved execution progress to the web process when running as its child. */
function publishProgress(event: ProgressEvent["event"], data: ProgressEvent["data"]) {
	if (!process.connected) return;
	process.send?.({ type: "progress", event, data } satisfies ProgressEvent, () => {
		// SQLite remains the source of execution history if the parent disconnects.
	});
}

export { publishProgress };
