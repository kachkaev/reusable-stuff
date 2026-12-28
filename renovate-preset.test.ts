import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import renovatePreset from "./renovate-preset.json" with { type: "json" };

// Otherwise Renovate proposes versions that pnpm refuses to lock
test("minimumReleaseAge is the same in Renovate and pnpm", async () => {
  const pnpmWorkspace = await readFile(
    new URL("pnpm-workspace.yaml", import.meta.url),
    "utf8",
  );
  const minutes = /^minimumReleaseAge: (\d+)$/m.exec(pnpmWorkspace)?.[1];
  const hours = /^(\d+) hours$/.exec(renovatePreset.minimumReleaseAge)?.[1];

  assert.ok(minutes, "no minutes in pnpm-workspace.yaml");
  assert.ok(hours, "no hours in renovate-preset.json");
  assert.equal(Number(minutes), Number(hours) * 60);
});
