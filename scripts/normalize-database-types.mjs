import { readFile, writeFile } from "node:fs/promises";

const generatedTypesPath = new URL("../src/types/database.types.ts", import.meta.url);
const generatedTypes = await readFile(generatedTypesPath, "utf8");

await writeFile(generatedTypesPath, generatedTypes.replace(/[\t ]+$/gm, ""));
