import { on } from "node:events";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { streamSSE } from "hono/streaming";
import type { Page } from "../shared/worker-messages.ts";
import { type ProgressEvent, type startWorker, WorkerRequestError } from "./worker-client.ts";

function positiveInt(value: string, maximum = 2_147_483_647) {
	const number = Number(value);
	if (!/^\d+$/.test(value) || number < 1 || number > maximum) {
		throw new HTTPException(400, { message: "Expected a positive integer in range." });
	}
	return number;
}

function pagination(page = "1", limit = "25"): Page {
	return { page: positiveInt(page, 1_000_000), limit: positiveInt(limit, 100) };
}

function optionalId(value: string | undefined) {
	return value === undefined ? undefined : positiveInt(value);
}

async function jsonBody(request: Request): Promise<unknown> {
	if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
		throw new HTTPException(415, { message: "Expected application/json." });
	}
	try {
		return await request.json();
	} catch {
		throw new HTTPException(400, { message: "Invalid JSON request body." });
	}
}

function createApi(worker: ReturnType<typeof startWorker>, webOrigin?: string) {
	const app = new Hono();
	const api = new Hono();

	app.use("*", async (c, next) => {
		const hostname = new URL(c.req.url).hostname;
		if (hostname !== "127.0.0.1" && hostname !== "localhost" && hostname !== "[::1]") {
			throw new HTTPException(403, { message: "Host is not allowed." });
		}
		await next();
	});

	if (webOrigin) api.use("*", cors({ origin: webOrigin, allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"] }));
	api.use("*", async (c, next) => {
		const origin = c.req.header("origin");
		if (origin && origin !== webOrigin && origin !== new URL(c.req.url).origin) {
			throw new HTTPException(403, { message: "Origin is not allowed." });
		}
		await next();
	});
	api.use("*", bodyLimit({ maxSize: 64 * 1024 }));

	api.get("/jobs", async () => Response.json(await worker.request({ action: "listJobs" })));
	api.post("/jobs", async (c) =>
		Response.json(await worker.request({ action: "createJob", body: await jsonBody(c.req.raw) }), { status: 201 }),
	);
	api.get("/jobs/:id", async (c) =>
		Response.json(await worker.request({ action: "getJob", id: positiveInt(c.req.param("id")) })),
	);
	api.patch("/jobs/:id", async (c) =>
		Response.json(
			await worker.request({
				action: "updateJob",
				id: positiveInt(c.req.param("id")),
				body: await jsonBody(c.req.raw),
			}),
		),
	);
	api.delete("/jobs/:id", async (c) => {
		await worker.request({ action: "deleteJob", id: positiveInt(c.req.param("id")) });
		return c.body(null, 204);
	});
	api.post("/jobs/:id/run", async (c) =>
		Response.json(await worker.request({ action: "runJob", id: positiveInt(c.req.param("id")) }), { status: 202 }),
	);
	api.get("/jobs/:id/rules", async (c) =>
		Response.json(await worker.request({ action: "listRules", id: positiveInt(c.req.param("id")) })),
	);
	api.post("/rules", async (c) =>
		Response.json(await worker.request({ action: "createRule", body: await jsonBody(c.req.raw) }), { status: 201 }),
	);
	api.patch("/rules/:id", async (c) =>
		Response.json(
			await worker.request({
				action: "updateRule",
				id: positiveInt(c.req.param("id")),
				body: await jsonBody(c.req.raw),
			}),
		),
	);
	api.delete("/rules/:id", async (c) => {
		await worker.request({ action: "deleteRule", id: positiveInt(c.req.param("id")) });
		return c.body(null, 204);
	});
	api.post("/rules/swap", async (c) =>
		Response.json(await worker.request({ action: "swapRules", body: await jsonBody(c.req.raw) })),
	);
	api.get("/jobs/:id/executions", async (c) =>
		Response.json(
			await worker.request({
				action: "listExecutions",
				id: positiveInt(c.req.param("id")),
				pagination: pagination(c.req.query("page"), c.req.query("limit")),
			}),
		),
	);
	api.get("/executions", async (c) =>
		Response.json(
			await worker.request({
				action: "listRuns",
				pagination: pagination(c.req.query("page"), c.req.query("limit")),
				jobId: optionalId(c.req.query("jobId")),
				state: c.req.query("state"),
			}),
		),
	);
	api.get("/executions/:id", async (c) =>
		Response.json(await worker.request({ action: "getExecution", id: positiveInt(c.req.param("id")) })),
	);
	api.get("/logs", async (c) =>
		Response.json(
			await worker.request({
				action: "listLogs",
				pagination: pagination(c.req.query("page"), c.req.query("limit")),
				jobId: optionalId(c.req.query("jobId")),
				outcome: c.req.query("outcome"),
				search: c.req.query("search"),
			}),
		),
	);
	api.get("/rule-executions/:id/events", async (c) =>
		Response.json(
			await worker.request({
				action: "listEvents",
				id: positiveInt(c.req.param("id")),
				pagination: pagination(c.req.query("page"), c.req.query("limit")),
			}),
		),
	);
	api.get("/events", (c) => {
		if (worker.signal.aborted) throw new HTTPException(503, { message: "The cleanup worker is unavailable." });

		return streamSSE(c, async (stream) => {
			const disconnect = new AbortController();
			stream.onAbort(() => disconnect.abort());
			const signal = AbortSignal.any([disconnect.signal, worker.signal]);
			const updates = on(worker.events, "progress", { signal });
			const closeOnShutdown = () => stream.abort();
			worker.signal.addEventListener("abort", closeOnShutdown, { once: true });

			try {
				await stream.writeSSE({ event: "ready", data: "{}" });
				for await (const [update] of updates as AsyncIterable<[ProgressEvent]>) {
					await stream.writeSSE({ event: update.event, data: JSON.stringify(update.data) });
				}
			} catch (error) {
				if (!signal.aborted) throw error;
			} finally {
				disconnect.abort();
				await updates.return?.();
				worker.signal.removeEventListener("abort", closeOnShutdown);
			}
		});
	});

	app.route("/api", api);
	app.onError((error) => {
		if (error instanceof WorkerRequestError || error instanceof HTTPException) {
			return Response.json({ error: error.message }, { status: error.status });
		}
		console.error("API request failed:", error);
		return Response.json({ error: "Could not complete the request." }, { status: 500 });
	});

	return app;
}

export { createApi };
