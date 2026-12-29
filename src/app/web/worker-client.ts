import { fork } from "node:child_process";
import { EventEmitter } from "node:events";
import type { ProgressEvent, WorkerCommand, WorkerMessage, WorkerRequest } from "../shared/worker-messages.ts";

class WorkerRequestError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

function startWorker() {
	const workerEntry = import.meta.url.endsWith(".ts") ? "../main.ts" : "../main.js";
	const child = fork(new URL(workerEntry, import.meta.url));
	const events = new EventEmitter<{ progress: [ProgressEvent] }>();
	events.setMaxListeners(0);
	const lifetime = new AbortController();
	const ready = Promise.withResolvers<void>();
	const closed = Promise.withResolvers<void>();
	const pending = new Map<number, PromiseWithResolvers<unknown>>();
	let nextId = 0;
	let stopping = false;

	function disconnected(error: Error) {
		lifetime.abort();
		ready.reject(error);
		for (const request of pending.values()) request.reject(error);
		pending.clear();
	}

	child.on("message", (message: WorkerMessage) => {
		if (message.type === "ready") {
			ready.resolve();
			return;
		}
		if (message.type === "progress") {
			events.emit("progress", message);
			return;
		}

		const request = pending.get(message.id);
		pending.delete(message.id);
		if (message.type === "result") {
			request?.resolve(message.data);
		} else {
			request?.reject(new WorkerRequestError(message.status, message.message));
		}
	});

	child.on("error", (error) => {
		console.error("Cleanup worker process error:", error);
		disconnected(new WorkerRequestError(503, "The cleanup worker is unavailable."));
	});
	child.once("disconnect", () => disconnected(new WorkerRequestError(503, "The cleanup worker disconnected.")));
	child.once("close", () => closed.resolve());

	async function request(command: WorkerCommand) {
		if (!child.connected || stopping) throw new WorkerRequestError(503, "The cleanup worker is unavailable.");
		const id = ++nextId;
		const response = Promise.withResolvers<unknown>();
		pending.set(id, response);
		child.send({ type: "request", id, command } satisfies WorkerRequest, (error) => {
			if (!error) return;
			pending.delete(id);
			response.reject(new WorkerRequestError(503, "Could not reach the cleanup worker."));
		});
		return response.promise;
	}

	async function stop() {
		if (!stopping) {
			stopping = true;
			lifetime.abort();
			if (child.connected) {
				child.send({ type: "shutdown" } satisfies WorkerRequest, (error) => {
					if (error && child.connected) child.disconnect();
				});
			}
		}
		await closed.promise;
	}

	return { ready: ready.promise, signal: lifetime.signal, events, request, stop };
}

export { type ProgressEvent, startWorker, WorkerRequestError };
