import assert from "node:assert/strict";
import { after, afterEach, before, describe, mock, test } from "node:test";

import upstream from "@changesets/changelog-github";
import changelog, { joinParagraphLines } from "./changelog.mjs";
import config from "./config.json" with { type: "json" };

/** Lets test cases be written as indented blocks of lines. */
const lines = (...values: string[]) => values.join("\n");

describe("joinParagraphLines", () => {
  test("joins the lines of each paragraph", () => {
    assert.equal(
      joinParagraphLines(
        lines("One.", "Two.", "  Three.", "", "Four.", "Five."),
      ),
      lines("One. Two. Three.", "", "Four. Five."),
    );
  });

  test("joins the lines within a list item, but not the items", () => {
    assert.equal(
      joinParagraphLines(
        lines(
          "Intro:",
          "- One.",
          "  Two.",
          "* Three.",
          "+ Four.",
          "1. Five.",
          "2) Six.",
        ),
      ),
      lines(
        "Intro:",
        "- One. Two.",
        "* Three.",
        "+ Four.",
        "1. Five.",
        "2) Six.",
      ),
    );
  });

  test("keeps headings, quotes and tables as written", () => {
    const markdown = lines(
      "Text.",
      "## Heading",
      "Text.",
      "> One.",
      "> Two.",
      "",
      "Text.",
      "| a | b |",
      "| - | - |",
      "| 1 | 2 |",
    );
    assert.equal(joinParagraphLines(markdown), markdown);
  });

  test("joins lines that only resemble lists and headings", () => {
    assert.equal(
      joinParagraphLines(lines("See", "#5 and", "-x or", "1.5 of it.")),
      "See #5 and -x or 1.5 of it.",
    );
  });

  test("does not continue a table row with the text below it", () => {
    const markdown = lines("| a |", "Text.");
    assert.equal(joinParagraphLines(markdown), markdown);
  });

  test("keeps a hard break made with a backslash", () => {
    assert.equal(
      joinParagraphLines(lines("One.\\", "Two.", "Three.")),
      lines("One.\\", "Two. Three."),
    );
  });

  for (const [title, opening, content, closing] of [
    ["backtick fence", "```js", "~~~", "```"],
    ["tilde fence with backticks inside", "~~~md", "```", "~~~"],
    ["longer fence with a shorter one inside", "````md", "```", "````"],
    [
      "fence with a similar line that has an info string",
      "```md",
      "```js",
      "```",
    ],
    ["fence closed by a longer one", "```", "code", "`````"],
    [
      "tilde fence with backticks in its info string",
      "~~~ `md`",
      "code",
      "~~~",
    ],
    ["indented fence", "  ```", "  code", "  ```"],
  ] as const) {
    test(`keeps the code in a ${title}`, () => {
      const block = [opening, "a", "b", content, "c", "d", closing];
      assert.equal(
        joinParagraphLines(lines("One.", "Two.", ...block, "Three.", "Four.")),
        lines("One. Two.", ...block, "Three. Four."),
      );
    });
  }

  test("treats a line that starts with inline ```code``` as text", () => {
    assert.equal(
      joinParagraphLines(lines("One", "```two``` three", "four.", "Five.")),
      "One ```two``` three four. Five.",
    );
  });
});

// Runs the real @changesets/changelog-github, only its GitHub request is stubbed
describe("getReleaseLine", () => {
  const originalEnv = process.env;
  before(() => {
    process.env = {
      ...originalEnv,
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_TOKEN: "test",
    };
  });
  after(() => {
    process.env = originalEnv;
  });
  afterEach(() => {
    mock.restoreAll();
  });

  const [, options] = config.changelog as [string, Record<string, unknown>];
  const repoUrl = "https://github.com/kachkaev/reusable-stuff";
  let commitCount = 0;

  /** Formats a changeset that was added in a pull request by the given user. */
  const getReleaseLine = async (
    login: string,
    summary: string,
    metadata?: Record<string, unknown>,
  ) => {
    // Upstream caches GitHub responses by commit, so each call needs a new one
    commitCount += 1;
    const commit = String(commitCount).padStart(7, "0");
    const pullRequest = {
      number: 42,
      url: `${repoUrl}/pull/42`,
      mergedAt: "2026-01-01T00:00:00Z",
      author: { login, url: `https://github.com/${login}` },
    };
    const fetchMock = mock.method(globalThis, "fetch", async () =>
      Response.json({
        data: {
          repo__0: {
            [`commit__${commit}`]: {
              commitUrl: `${repoUrl}/commit/${commit}`,
              associatedPullRequests: { nodes: [pullRequest] },
            },
          },
        },
      }),
    );

    const releaseLine = await changelog.getReleaseLine(
      {
        id: "test",
        summary,
        releases: [],
        commit,
        ...(metadata && { metadata }),
      },
      "patch",
      options,
    );
    assert.equal(fetchMock.mock.callCount(), 1);

    const links = `[#42](${repoUrl}/pull/42) [\`${commit}\`](${repoUrl}/commit/${commit})`;
    return releaseLine.replace(links, "<links>");
  };

  test("does not thank the owner", async () => {
    assert.equal(
      await getReleaseLine("kachkaev", "Fix it."),
      "\n\n- <links> - Fix it.\n",
    );
  });

  test("thanks outside contributors", async () => {
    assert.equal(
      await getReleaseLine("outsider", "Fix it."),
      "\n\n- <links> Thanks [@outsider](https://github.com/outsider)! - Fix it.\n",
    );
  });

  test("thanks a contributor whose name starts with the owner’s", async () => {
    assert.equal(
      await getReleaseLine("kachkaev-bot", "Fix it."),
      "\n\n- <links> Thanks [@kachkaev-bot](https://github.com/kachkaev-bot)! - Fix it.\n",
    );
  });

  test("thanks everyone but the owner when there are several authors", async () => {
    assert.equal(
      await getReleaseLine("kachkaev", "Fix it.", {
        author: ["one", "kachkaev", "two"],
      }),
      "\n\n- <links> Thanks [@one](https://github.com/one), [@two](https://github.com/two)! - Fix it.\n",
    );
  });

  test("joins paragraphs and keeps lists, hard breaks and code", async () => {
    assert.equal(
      await getReleaseLine(
        "kachkaev",
        lines(
          "One.",
          "Two.",
          "",
          "Three.\\",
          "Four.",
          "Five.",
          "",
          "- Six.",
          "- Seven.",
          "",
          "````md",
          "```js",
          "a();",
          "b();",
          "```",
          "````",
        ),
      ),
      lines(
        "",
        "",
        "- <links> - One. Two.",
        "  ",
        "  Three.\\",
        "  Four. Five.",
        "  ",
        "  - Six.",
        "  - Seven.",
        "  ",
        "  ````md",
        "  ```js",
        "  a();",
        "  b();",
        "  ```",
        "  ````",
      ),
    );
  });

  test("joins lines that end in two spaces, as upstream trims them", async () => {
    assert.equal(
      await getReleaseLine("kachkaev", lines("One.  ", "Two.  ", "Three.")),
      "\n\n- <links> - One. Two. Three.",
    );
  });
});

test("the lines for updated dependencies come from upstream", () => {
  assert.equal(
    changelog.getDependencyReleaseLine,
    upstream.getDependencyReleaseLine,
  );
});
