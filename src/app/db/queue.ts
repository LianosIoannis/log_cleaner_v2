let tail = Promise.resolve();

/** Runs one database operation or service transaction at a time in submission order. */
function queueDatabase<T>(operation: () => T | PromiseLike<T>): Promise<T> {
	const result = tail.then(operation);
	tail = result.then(
		() => undefined,
		() => undefined,
	);
	return result;
}

export { queueDatabase };
