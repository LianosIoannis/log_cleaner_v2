import { serve } from "@hono/node-server";
import { createApi } from "./routes.ts";
import { startWorker } from "./worker-client.ts";

const { PORT, WEB_ORIGIN } = process.env;
const port = Number(PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error("PORT must be an integer from 0 to 65535.");

const worker = startWorker();
let server: ReturnType<typeof serve> | undefined;
let stopping = false;

async function shutdown() {
	if (stopping) return;
	stopping = true;
	await Promise.allSettled([
		worker.stop(),
		new Promise<void>((resolve) => {
			if (server?.listening) server.close(() => resolve());
			else resolve();
		}),
	]);
}

process.once("disconnect", shutdown);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

try {
	await worker.ready;
	if (!stopping) {
		const app = createApi(worker, WEB_ORIGIN);
		server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port }, ({ address, port: listeningPort }) => {
			console.log(`Log cleaner API listening at http://${address}:${listeningPort}/api`);
		});
		server.on("error", (error) => {
			console.error("Web server failed:", error);
			process.exitCode = 1;
			void shutdown();
		});
		worker.signal.addEventListener("abort", () => {
			if (stopping) return;
			console.error("The cleanup worker disconnected.");
			process.exitCode = 1;
			void shutdown();
		});
	}
} catch (error) {
	if (!stopping) {
		console.error("Could not start the log cleaner API:", error);
		process.exitCode = 1;
		await shutdown();
	}
}
