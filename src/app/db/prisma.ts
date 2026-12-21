import "varlock/auto-load";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { ENV } from "varlock/env";
import { type Prisma, PrismaClient } from "./generated/prisma/client.ts";

const adapter = new PrismaBetterSqlite3({
	url: ENV.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

type TxClient = Prisma.TransactionClient;

export default prisma;
export type { TxClient };
