import prisma from "./prisma.ts";

async function main() {
	try {
		const result = await prisma.cronJob.findMany();
		console.dir(result);
	} catch (error) {
		console.error(error);
	} finally {
		await prisma.$disconnect();
	}
}

main();
