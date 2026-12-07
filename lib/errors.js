"use strict";

const ANNOTATED = Symbol("ajs.annotated")
    , MAX_REGISTERED = 1000
    ;

// Maps the file names of the compiled scripts to the template line numbers,
// so errors can point to the template source instead of the generated code.
const registry = new Map();

// Matches stack frames like `at fn (/path/file.ajs:12:5)` or `at /path/file.ajs:12:5`
const FRAME = /^(\s*at (?:.*? \()?)(?:async )?(.+?):(\d+):(\d+)(\)?)$/;

/**
 * register
 * Registers the line mapping of a compiled template.
 *
 * @name register
 * @function
 * @param {String} scriptName The file name used when compiling the script.
 * @param {String} displayName The template name shown in errors.
 * @param {Array} lines The template line of each generated line.
 */
function register (scriptName, displayName, lines) {
    registry.delete(scriptName);
    registry.set(scriptName, { displayName, lines });
    if (registry.size > MAX_REGISTERED) {
        registry.delete(registry.keys().next().value);
    }
}

function mark (err) {
    try {
        Object.defineProperty(err, ANNOTATED, { value: true });
    } catch (e) {}
    return err;
}

/**
 * excerpt
 * Returns a few lines of the source around the given line.
 *
 * @name excerpt
 * @function
 * @param {String} source The template source.
 * @param {Number} line The line to highlight.
 * @returns {String} The excerpt.
 */
function excerpt (source, line) {
    if (typeof source !== "string" || !line) { return ""; }
    const lines = source.split("\n")
        , from = Math.max(1, line - 2)
        , to = Math.min(lines.length, line + 2)
        , width = String(to).length
        , out = []
        ;

    for (let i = from; i <= to; ++i) {
        out.push(`${i === line ? ">>" : "  "} ${String(i).padStart(width)}| ${lines[i - 1]}`);
    }

    return out.join("\n");
}

/**
 * templateSyntaxError
 * Creates a `SyntaxError` pointing to a template location.
 *
 * @name templateSyntaxError
 * @function
 * @param {String} message The error message.
 * @param {String} displayName The template name.
 * @param {Number} line The template line.
 * @param {String} source The template source.
 * @returns {SyntaxError} The error.
 */
function templateSyntaxError (message, displayName, line, source) {
    const snippet = excerpt(source, line)
        , err = new SyntaxError(`${message} at (${displayName}:${line})${snippet ? "\n" + snippet : ""}`)
        ;

    err.templateFile = displayName;
    err.templateLine = line;
    return mark(err);
}

/**
 * annotateError
 * Rewrites the stack frames pointing to compiled templates so they point to
 * the template lines and appends the template location to the message.
 *
 * @name annotateError
 * @function
 * @param {Error} err The error.
 * @returns {Error} The annotated error.
 */
function annotateError (err) {
    if (!(err instanceof Error)) {
        const wrapped = new Error(typeof err === "string" ? err : `Template threw a non-error value: ${String(err)}`);
        wrapped.thrown = err;
        err = wrapped;
    }

    if (err[ANNOTATED]) { return err; }
    mark(err);

    if (typeof err.stack !== "string") { return err; }

    let location = null;
    const stack = err.stack.split("\n").map(frame => {
        const m = FRAME.exec(frame)
            , entry = m && registry.get(m[2])
            ;

        if (!entry) { return frame; }

        const line = entry.lines[Number(m[3]) - 1] || 0;
        if (!location) {
            location = { file: entry.displayName, line };
        }

        return `${m[1]}${entry.displayName}:${line}${m[5]}`;
    }).join("\n");

    try {
        if (location) {
            const oldMessage = err.message;
            err.templateFile = location.file;
            err.templateLine = location.line;
            err.message = `${oldMessage} at (${location.file}:${location.line})`;
            err.stack = oldMessage ? stack.replace(oldMessage, err.message) : `${err.message}\n${stack}`;
        } else {
            err.stack = stack;
        }
    } catch (e) {}

    return err;
}

module.exports = {
    register
  , excerpt
  , annotateError
  , templateSyntaxError
};
