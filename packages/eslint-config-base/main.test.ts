import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { ESLint, type Linter } from "eslint";

import { generateBaseConfigs, replaceErrorWithWarn } from "./main.ts";

// These tests cover the decisions made in this repo rather than the behavior of third-party plugins.
// Plugin updates are automerged, so please avoid snapshots, rule counts and plugin messages here.

// File paths in the tests are relative to this folder and do not have to exist
const cwd = import.meta.dirname;
const configs = generateBaseConfigs({ tsconfigRootDir: cwd });

const eslint = new ESLint({
  cwd,
  overrideConfigFile: true,
  overrideConfig: configs,
});

async function getRules(filePath: string) {
  const config = await eslint.calculateConfigForFile(filePath);

  return config?.rules;
}

/**
 * Lints code with a single rule and returns the number of problems
 */
async function countProblems(
  ruleId: string,
  code: string,
  filePath = "example.ts",
): Promise<number> {
  const eslintWithOneRule = new ESLint({
    cwd,
    overrideConfigFile: true,
    overrideConfig: [
      ...configs,
      // Type information is not available for files that do not exist
      { languageOptions: { parserOptions: { projectService: false } } },
    ],
    ruleFilter: (rule) => rule.ruleId === ruleId,
  });
  const [result] = await eslintWithOneRule.lintText(code, { filePath });

  assert.ok(result, `${filePath} is not linted`);
  assert.equal(result.fatalErrorCount, 0, `${code} cannot be parsed`);

  return result.messages.length;
}

describe("file scope", () => {
  for (const filePath of ["example.ts", "example.mts", "example.tsx"]) {
    test(`${filePath} is linted`, async () => {
      const rules = await getRules(filePath);
      assert.ok(rules?.["curly"]);
      assert.equal(
        await countProblems("no-debugger", "debugger;", filePath),
        1,
      );
    });
  }

  for (const filePath of ["example.cts", "example.js", "example.css"]) {
    test(`${filePath} is left to other configs`, async () => {
      assert.equal(await getRules(filePath), undefined);
    });
  }

  for (const name of [
    "example",
    "example.config",
    "example.d",
    "example.test",
  ]) {
    test(`${name}.mts has the same rules as ${name}.ts`, async () => {
      assert.deepEqual(
        await getRules(`${name}.mts`),
        await getRules(`${name}.ts`),
      );
    });
  }

  test("dist is ignored for all file types", async () => {
    // A block with `ignores` stops being global as soon as it gets `files` or `rules`
    assert.equal(await eslint.isPathIgnored("dist/example.js"), true);
    assert.equal(await eslint.isPathIgnored("lib/example.js"), false);
  });
});

describe("rules that depend on file path", () => {
  for (const { filePath, allowed } of [
    { filePath: "example.config.ts", allowed: true },
    { filePath: "example.d.ts", allowed: true },
    { filePath: "eslint/plugin.ts", allowed: true },
    { filePath: "eslint/rules/example.ts", allowed: true },
    { filePath: "example.ts", allowed: false },
    { filePath: "example.test.ts", allowed: false },
  ]) {
    test(`default export is ${allowed ? "allowed" : "reported"} in ${filePath}`, async () => {
      const rules = await getRules(filePath);
      assert.equal(rules?.["import/no-default-export"]?.[0], allowed ? 0 : 1);
    });
  }

  for (const { filePath, allowed } of [
    { filePath: "example.config.ts", allowed: true },
    { filePath: "lib/example.config.ts", allowed: true },
    { filePath: "lib/example.test.ts", allowed: true },
    { filePath: "lib/example.test.tsx", allowed: true },
    { filePath: "scripts/example.ts", allowed: true },
    { filePath: "test/example.ts", allowed: true },
    { filePath: "tests/example.ts", allowed: true },
    { filePath: "example.ts", allowed: false },
    { filePath: "lib/example.ts", allowed: false },
  ]) {
    test(`devDependencies are ${allowed ? "allowed" : "reported"} in ${filePath}`, async () => {
      const rules = await getRules(filePath);
      const [severity, options] =
        rules?.["import/no-extraneous-dependencies"] ?? [];
      assert.equal(severity, 2);
      assert.deepEqual(options, {
        devDependencies: allowed,
        optionalDependencies: false,
        peerDependencies: false,
      });
    });
  }
});

describe("no-restricted-syntax", () => {
  /* eslint-disable no-restricted-syntax -- Test cases contain the code that the rule reports */
  for (const { reported, accepted } of [
    { reported: 'const a = "#ABCDEF";', accepted: 'const a = "#abcdef";' },
    { reported: "const a = `#ABCDEF`;", accepted: "const a = `#abcdef`;" },
    {
      reported: 'type A = "a" | (string & {});',
      accepted: 'type A = "a" | string;',
    },
  ]) {
    test(`reports ${reported}`, async () => {
      assert.equal(await countProblems("no-restricted-syntax", reported), 1);
      assert.equal(await countProblems("no-restricted-syntax", accepted), 0);
    });
  }
  /* eslint-enable no-restricted-syntax */
});

describe("no-restricted-imports", () => {
  for (const { reported, accepted } of [
    { reported: "zod/v3", accepted: "zod" },
    { reported: "zod/v4", accepted: "zod" },
    { reported: "../shared/@ns/lib/internal", accepted: "../shared/@ns/lib" },
    { reported: "./@ns/lib/internal", accepted: "./@ns/lib" },
    { reported: "../shared/lib/internal", accepted: "../shared/lib" },
    { reported: "../../@local/example", accepted: "@local/example" },
    { reported: "../../@repo/example", accepted: "@repo/example" },
  ]) {
    test(`reports ${reported}`, async () => {
      const ruleId = "no-restricted-imports";
      assert.equal(await countProblems(ruleId, `import "${reported}";`), 1);
      assert.equal(await countProblems(ruleId, `import "${accepted}";`), 0);
    });
  }
});

describe("replaceErrorWithWarn", () => {
  test("replaces only errors and keeps everything else", () => {
    const config: Linter.Config = {
      name: "example",
      rules: {
        a: "error",
        b: ["error", { option: "error" }],
        c: "warn",
        d: ["off"],
      },
    };
    const originalConfig = structuredClone(config);

    assert.deepEqual(replaceErrorWithWarn(config), {
      name: "example",
      rules: {
        a: "warn",
        b: ["warn", { option: "error" }],
        c: "warn",
        d: ["off"],
      },
    });
    assert.deepEqual(config, originalConfig, "The argument is not mutated");
  });

  test("accepts an array of configs", () => {
    assert.deepEqual(
      replaceErrorWithWarn([
        { rules: { a: "error" } },
        { rules: { b: "off" } },
      ]),
      [{ rules: { a: "warn" } }, { rules: { b: "off" } }],
    );
  });
});
