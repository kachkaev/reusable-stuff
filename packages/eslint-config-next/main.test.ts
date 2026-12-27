import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { ESLint } from "eslint";

import { generateNextConfigs } from "./main.ts";

// These tests cover the decisions made in this repo rather than the behavior of third-party plugins.
// Plugin updates are automerged, so please avoid snapshots, rule counts and plugin messages here.

// File paths in the tests are relative to this folder and do not have to exist
const cwd = import.meta.dirname;
const configs = generateNextConfigs({
  tailwindcssEntryPoint: fileURLToPath(import.meta.resolve("./main.test.css")),
  tsconfigRootDir: cwd,
});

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
  filePath = "example.tsx",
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
      assert.ok(rules?.["curly"], "Rules from the base config are present");
      assert.ok(rules["react/self-closing-comp"]);
      assert.equal(
        await countProblems("no-debugger", "debugger;", filePath),
        1,
      );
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

  for (const folder of [".next", ".velite", ".vercel", "dist"]) {
    test(`${folder} is ignored for all file types`, async () => {
      // A block with `ignores` stops being global as soon as it gets `files` or `rules`
      assert.equal(await eslint.isPathIgnored(`${folder}/example.js`), true);
    });
  }

  test("other folders are not ignored", async () => {
    assert.equal(await eslint.isPathIgnored("lib/example.js"), false);
  });
});

describe("import/no-default-export", () => {
  // https://nextjs.org/docs/app/api-reference/file-conventions
  for (const filePath of [
    "app/apple-icon.tsx",
    "app/default.tsx",
    "app/error.tsx",
    "app/forbidden.tsx",
    "app/global-error.tsx",
    "app/global-not-found.tsx",
    "app/icon.ts",
    "app/icon.tsx",
    "app/icon0.tsx",
    "app/icon42.tsx",
    "app/layout.tsx",
    "app/loading.tsx",
    "app/manifest.ts",
    "app/not-found.tsx",
    "app/opengraph-image.tsx",
    "app/page.tsx",
    "app/products/[id]/page.tsx",
    "app/robots.ts",
    "app/sitemap.ts",
    "app/template.tsx",
    "app/twitter-image.tsx",
    "app/unauthorized.tsx",
    "mdx-components.tsx",
  ]) {
    test(`is off in ${filePath}`, async () => {
      const rules = await getRules(filePath);
      assert.equal(rules?.["import/no-default-export"]?.[0], 0);
    });
  }

  for (const filePath of [
    "app/button.tsx",
    "app/home-page.tsx",
    "app/icons.tsx",
    "app/pages.tsx",
    "app/route.ts",
    "lib/icon.tsx",
    "lib/page.tsx",
    "lib/sitemap.ts",
  ]) {
    test(`is on in ${filePath}`, async () => {
      const rules = await getRules(filePath);
      assert.equal(rules?.["import/no-default-export"]?.[0], 1);
    });
  }
});

describe("no-restricted-syntax", () => {
  /* eslint-disable no-restricted-syntax -- Test cases contain the code that the rule reports */
  for (const { reported, accepted } of [
    {
      reported: "type Props = { children: React.ReactNode | undefined };",
      accepted: "type Props = { children: React.ReactNode | string };",
    },
    {
      reported: "type Props = { className?: string };",
      accepted: "type Props = { className?: string | undefined };",
    },
    {
      reported: "type Props = { iconClassName?: string };",
      accepted: "type Props = { iconClassName?: string | undefined };",
    },
    {
      reported: "type Props = { style?: React.CSSProperties };",
      accepted: "type Props = { style?: React.CSSProperties | undefined };",
    },
    {
      reported: "type Props = { iconStyle?: React.CSSProperties };",
      accepted: "type Props = { iconStyle?: React.CSSProperties | undefined };",
    },
    {
      reported: 'const element = <div className="" />;',
      accepted: 'const element = <div className="flex" />;',
    },
    {
      reported: 'const element = <div className=" " />;',
      accepted: 'const element = <div className="flex" />;',
    },
    // This config overrides the rule, so entries from the base config need to be carried over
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

test("no-restricted-syntax accepts types that only resemble the reported ones", async () => {
  for (const code of [
    "type Props = { className: string };",
    "type Props = { style: React.CSSProperties };",
    "type Props = { style?: string };",
    "type Props = { style?: () => React.CSSProperties };",
  ]) {
    assert.equal(await countProblems("no-restricted-syntax", code), 0, code);
  }
});

test("unicorn/import-style covers react in addition to packages from the base config", async () => {
  for (const packageName of ["date-fns", "react"]) {
    const code = `import { example } from "${packageName}";`;
    assert.equal(await countProblems("unicorn/import-style", code), 1, code);
  }
});

describe("tailwindcss", () => {
  const ruleId = "better-tailwindcss/no-unknown-classes";

  test("classes are checked in className and *ClassName attributes", async () => {
    for (const attribute of ["className", "iconClassName"]) {
      const code = `const element = <Example ${attribute}="flex custom-utility not-a-class" />;`;
      assert.equal(await countProblems(ruleId, code), 1, attribute);
    }
  });

  test("classes are checked in @apply without other rules crashing on CSS", async () => {
    const [result] = await eslint.lintText(
      `.example { @apply custom-utility; }
       .example { @apply not-a-class; }`,
      { filePath: "example.css" },
    );
    const ruleIds = result?.messages.map((message) => message.ruleId);
    assert.deepEqual(ruleIds, [ruleId]);
  });

  test("CSS files are left to other configs without tailwindcssEntryPoint", async () => {
    const eslintWithoutTailwindcss = new ESLint({
      cwd,
      overrideConfigFile: true,
      overrideConfig: generateNextConfigs(),
    });
    const config =
      await eslintWithoutTailwindcss.calculateConfigForFile("example.css");
    assert.equal(config, undefined);
  });
});
