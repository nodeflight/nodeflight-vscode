// Tokens of the KDL subset of NodeFlight. Every other text is an error.
const tokens =
  /(?<space>[ \t]+|\/\/[^\n]*)|(?<end>\r?\n|;)|(?<mark>[{}=])|"(?<quoted>(?:[^"\\\r\n]|\\["\\nt])*)"(?!")|(?<word>#true|#false|[^\s\\/(){};[\]="#]+)/y;

// One of these inside another node follows a missing `}`.
const topLevelNodes = new Set(["schedule", "inport", "outport", "label", "block", "note"]);

/** Name of a node with the values and the `=` after it, up to its child block. */
interface Header {
  readonly start: number;
  readonly words: string[];
}

/** Returns the first argument of a block. Returns `undefined` for another node, and for a property in that place. */
function blockName({ words: [node, name, next] }: Header): string | undefined {
  return node === "block" && next !== "=" ? name : undefined;
}

/**
 * Returns the name of the block of a graph that contains the offset, from the word `block` to the closing `}`. Returns
 * `undefined` outside of blocks, and after an error in the text up to the end of the block, since the block at the
 * offset is not certain then.
 */
export function blockAt(text: string, offset: number): string | undefined {
  let header: Header | undefined;
  let depth = 0;
  let isNodeStart = true;
  let start = 0;
  while (start < text.length) {
    tokens.lastIndex = start;
    const groups = tokens.exec(text)?.groups;
    if (groups === undefined) {
      return undefined;
    }
    const { space, end, mark, quoted, word } = groups;
    const next = tokens.lastIndex;
    if (space !== undefined) {
      // Separates words only.
    } else if (mark === "{") {
      if (isNodeStart) {
        return undefined;
      }
      depth++;
      isNodeStart = true;
    } else if (mark === "}" || end !== undefined) {
      if (mark === "}" && --depth < 0) {
        return undefined;
      }
      isNodeStart = true;
      if (depth === 0 && header !== undefined) {
        const nodeEnd = mark === "}" ? next : start;
        if (offset <= nodeEnd) {
          return header.start <= offset ? blockName(header) : undefined;
        }
        header = undefined;
      }
    } else if (isNodeStart) {
      if (word === undefined || (depth > 0 && topLevelNodes.has(word))) {
        return undefined;
      }
      isNodeStart = false;
      if (depth === 0) {
        header = { start, words: [word] };
      }
    } else if (depth === 0) {
      header?.words.push(mark ?? quoted ?? word ?? "");
    }
    start = next;
  }
  return depth === 0 && header !== undefined && header.start <= offset ? blockName(header) : undefined;
}
