import { constants } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";

const bundle = resolve(import.meta.dirname, "../../..");
const dataDirectory = join(bundle, "data");
const database = join(dataDirectory, "log.db");

await mkdir(dataDirectory, { recursive: true });
try {
	await copyFile(join(bundle, "database-template.db"), database, constants.COPYFILE_EXCL);
} catch (error) {
	if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
}

process.chdir(bundle);
process.env.DATABASE_URL = `file:${database.replaceAll("\\", "/")}`;
Object.assign(process.env, { CLIENT_DIR: join(bundle, "dist", "client", "browser") });
await import("./server.ts");
