import prisma from "./prisma.ts";

async function main() {
	try {
		const result = await prisma.user.findMany();
		console.dir(result);
	} catch (error) {
		console.error(error);
	} finally {
		await prisma.$disconnect();
	}
}

main();
