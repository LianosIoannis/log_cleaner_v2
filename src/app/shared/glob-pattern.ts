import { isAbsolute } from "node:path";
import picomatch from "picomatch";
import * as v from "valibot";

const globPatternSchema = v.pipe(
	v.string(),
	v.nonEmpty(),
	v.transform((pattern) => (process.platform === "win32" ? pattern.replaceAll("\\", "/") : pattern)),
	v.check((pattern) => !picomatch.scan(pattern).negated, "Leading-negation glob patterns are not supported"),
	v.check((pattern) => {
		try {
			picomatch.makeRe(pattern, { strictBrackets: true });
			return true;
		} catch {
			return false;
		}
	}, "Invalid glob pattern"),
	v.check(isAbsolute, "Pattern must be an absolute path"),
);

export { globPatternSchema };
