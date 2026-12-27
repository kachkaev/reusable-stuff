import upstream from "@changesets/changelog-github";

/** A line that opens a block of its own rather than continuing a paragraph. */
const blockStart = /^\s*(?:[-*+]\s|\d+[.)]\s|#{1,6}\s|>|\|)/;

/** A line that the next one never continues: a heading or a table row. */
const singleLineBlock = /^\s*(?:#{1,6}\s|\|)/;

/**
 * Captures the marker of a line that opens a fenced code block. Backticks later
 * in the line mean that it starts with inline code instead: ```like this```.
 */
const openingFence = /^\s*(`{3,}(?=[^`]*$)|~{3,})/;

/**
 * A fence is closed by at least as many of the same characters, on their own.
 *
 * @param {string} line
 * @param {string} openingMarker
 */
const closesFence = (line, openingMarker) => {
  const text = line.trim();
  return (
    text.length >= openingMarker.length &&
    text === openingMarker.charAt(0).repeat(text.length)
  );
};

/**
 * Joins the lines of each paragraph into one. Changeset summaries keep the
 * repo's one-sentence-per-line Markdown, which renders as one paragraph in
 * CHANGELOG.md, but GitHub turns every newline of a release's notes into a
 * line break. List items, headings, quotes and table rows still start on their
 * own line, and code blocks stay as written. A line that ends in a backslash,
 * which is a hard break, is not joined with the next one. Two trailing spaces
 * do not work as one: changelog-github trims them before we see them.
 *
 * @param {string} markdown
 */
export const joinParagraphLines = (markdown) => {
  /** @type {string[]} */
  const lines = [];
  let fenceMarker;
  let canContinue = false;
  for (const line of markdown.split("\n")) {
    if (fenceMarker !== undefined) {
      lines.push(line);
      if (closesFence(line, fenceMarker)) {
        fenceMarker = undefined;
      }
      continue;
    }

    fenceMarker = openingFence.exec(line)?.[1];
    if (fenceMarker !== undefined) {
      lines.push(line);
      canContinue = false;
      continue;
    }

    const previous = canContinue ? lines.at(-1) : undefined;
    if (previous && line.trim() !== "" && !blockStart.test(line)) {
      lines[lines.length - 1] = `${previous.trimEnd()} ${line.trim()}`;
    } else {
      lines.push(line);
    }
    canContinue =
      line.trim() !== "" && !singleLineBlock.test(line) && !line.endsWith("\\");
  }
  return lines.join("\n");
};

// Same as @changesets/changelog-github, except that the authors listed in the
// `authorsWithoutThanks` option in config.json do not get a "Thanks" credit,
// and each paragraph of a summary is joined into one line (see above).
/** @type {typeof upstream} */
export default {
  ...upstream,
  getReleaseLine: async (changeset, type, options) => {
    const line = await upstream.getReleaseLine(changeset, type, options);
    const excludedAuthors =
      /** @type {string[] | undefined} */ (options?.["authorsWithoutThanks"]) ??
      [];

    return joinParagraphLines(
      line.replace(
        / Thanks (\[@.+?)! - /,
        (_, /** @type {string} */ authors) => {
          const remainingAuthors = authors
            .split(", ")
            .filter(
              (author) =>
                !excludedAuthors.some((name) =>
                  author.startsWith(`[@${name}]`),
                ),
            );

          return remainingAuthors.length > 0
            ? ` Thanks ${remainingAuthors.join(", ")}! - `
            : " - ";
        },
      ),
    );
  },
};
