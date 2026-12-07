"use strict";

const { templateSyntaxError } = require("./errors");

/**
 * tokenize
 * Splits the template source into tokens. Supported tags:
 *
 *  - `<% code %>`     Control flow (any JavaScript)
 *  - `<%= expr %>`    Escaped output
 *  - `<%- expr %>`    Raw (unescaped) output
 *  - `<%# comment %>` Comment (not rendered)
 *  - `<%%`            Literal `<%`
 *  - `-%>`            Trims the newline following the tag
 *  - `<%_` / `_%>`    Trims the whitespace before / after the tag
 *
 * @name tokenize
 * @function
 * @param {String} source The template source.
 * @param {Object} options An object containing the following fields:
 *
 *  - `delimiter` (String): The delimiter character (default: `%`).
 *  - `openDelimiter` (String): The open delimiter character (default: `<`).
 *  - `closeDelimiter` (String): The close delimiter character (default: `>`).
 *  - `displayName` (String): The template name used in error messages.
 *
 * @returns {Array} An array of `{ type, value, line }` tokens, where `type`
 * is one of `text`, `code`, `escaped` or `raw`.
 */
function tokenize (source, options = {}) {
    const delimiter = options.delimiter || "%"
        , open = (options.openDelimiter || "<") + delimiter
        , close = delimiter + (options.closeDelimiter || ">")
        , tokens = []
        ;

    let pos = 0
      , line = 1
      , text = ""
      , textLine = 1
      ;

    // Moves the cursor, keeping track of the current line
    const advance = to => {
        for (let i = pos; i < to; ++i) {
            if (source.charCodeAt(i) === 10) { line++; }
        }
        pos = to;
    };

    const addText = str => {
        if (!str) { return; }
        if (!text) { textLine = line; }
        text += str;
    };

    const flushText = () => {
        if (text) {
            tokens.push({ type: "text", value: text, line: textLine });
        }
        text = "";
    };

    const skipNewline = () => {
        if (source.startsWith("\r\n", pos)) {
            advance(pos + 2);
        } else if (source[pos] === "\n") {
            advance(pos + 1);
        }
    };

    while (pos < source.length) {
        const start = source.indexOf(open, pos);
        if (start === -1) {
            addText(source.slice(pos));
            advance(source.length);
            break;
        }

        addText(source.slice(pos, start));
        advance(start);

        let i = start + open.length;

        // `<%%` outputs a literal `<%`
        if (source.startsWith(delimiter, i)) {
            addText(open);
            advance(i + delimiter.length);
            continue;
        }

        const tagLine = line
            , modifier = source[i]
            ;

        let type = "code";
        switch (modifier) {
            case "=": type = "escaped"; i++; break;
            case "-": type = "raw"; i++; break;
            case "#": type = "comment"; i++; break;
            case "_":
                i++;
                text = text.replace(/[ \t]*$/, "");
                break;
        }

        const end = source.indexOf(close, i);
        if (end === -1) {
            throw templateSyntaxError(
                `Could not find matching close tag for "${source.slice(start, i)}"`
              , options.displayName || "template"
              , tagLine
              , source
            );
        }

        let value = source.slice(i, end)
          , trim = null
          ;

        if (value.endsWith("-") || value.endsWith("_")) {
            trim = value.slice(-1);
            value = value.slice(0, -1);
        }

        flushText();
        if (type !== "comment") {
            tokens.push({ type, value, line: tagLine });
        }

        advance(end + close.length);

        if (trim === "_") {
            let j = pos;
            while (source[j] === " " || source[j] === "\t") { j++; }
            advance(j);
        }

        if (trim) {
            skipNewline();
        }
    }

    flushText();
    return tokens;
}

module.exports = { tokenize };
