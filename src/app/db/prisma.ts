import "varlock/auto-load";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { ENV } from "varlock/env";
import { PrismaClient } from "./generated/prisma/client.ts";

const adapter = new PrismaBetterSqlite3({
	url: ENV.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

export default prisma;
