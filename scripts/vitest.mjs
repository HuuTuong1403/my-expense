// Runs Vitest with an uppercase drive letter in cwd. On Windows, starting from
// "d:\..." while modules resolve to "D:/..." loads Vitest twice and every test
// file fails with "Vitest failed to find the current suite".
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const upperDrive = (value) => value.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cwd = upperDrive(process.cwd());
const bin = upperDrive(
  fileURLToPath(new URL("../node_modules/vitest/vitest.mjs", import.meta.url)),
);
const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
