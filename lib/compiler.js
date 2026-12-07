"use strict";

const acorn = require("acorn")
    , { tokenize } = require("./tokenizer")
    , errors = require("./errors")
    , platform = require("./platform")
    ;

// The arguments of every compiled template function. `__ajs` is the runtime
// API, `__scope` the `with` scope (a Proxy around the locals).
const PARAMS = [
    "__ajs"
  , "__scope"
  , "include"
  , "print"
  , "mod"
  , "render"
  , "locals"
  , "__filename"
  , "__dirname"
];

// Inline functions passed to these methods are known to be called
// synchronously (or maybe never), so they are not tracked as async callbacks.
const SYNC_CALLS = [
    "forEach", "map", "flatMap", "filter", "reduce", "reduceRight"
  , "some", "every", "find", "findIndex", "findLast", "findLastIndex"
  , "sort", "toSorted", "replace", "replaceAll", "from", "fromAsync"
  , "stringify", "parse", "each", "call", "apply", "bind"
];

const FUNCTION_TYPES = new Set([
    "FunctionExpression"
  , "ArrowFunctionExpression"
  , "FunctionDeclaration"
]);

const SKIP_KEYS = new Set(["type", "start", "end", "loc", "range"]);

let anonymousCount = 0;

/**
 * generate
 * Converts the template tokens into JavaScript code, keeping track of the
 * template line corresponding to each generated line.
 *
 * @name generate
 * @function
 * @param {Array} tokens The template tokens.
 * @returns {Object} An object containing the `code` and the `lines` mapping.
 */
function generate (tokens) {
    const code = [`(async function (${PARAMS.join(", ")}) { with (__scope) {`]
        , lines = [1]
        ;

    const push = (str, line) => {
        str.split("\n").forEach((part, i) => {
            code.push(part);
            lines.push(line + i);
        });
    };

    tokens.forEach(token => {
        switch (token.type) {
            case "text":
                push(`__ajs.out(${JSON.stringify(token.value)});`, token.line);
                break;
            case "code": {
                let value = token.value;
                // Protect against ASI hazards with the previous statement
                if (/^\s*[([`+\-/]/.test(value) && !/^\s*\/[/*]/.test(value)) {
                    value = ";" + value;
                }
                push(value, token.line);
                break;
            }
            case "escaped":
            case "raw": {
                const expr = token.value.replace(/;\s*$/, "")
                    , open = token.type === "escaped" ? "__ajs.out(__ajs.esc(" : "__ajs.out(("
                    ;

                // The closing parens go on a new line so trailing `//` comments are harmless
                push(`${open}${expr}\n));`, token.line);
                break;
            }
        }
    });

    code.push("}})");
    lines.push(lines[lines.length - 1]);

    return { code: code.join("\n"), lines };
}

function forEachChild (node, fn) {
    for (const key of Object.keys(node)) {
        if (SKIP_KEYS.has(key)) { continue; }
        const value = node[key];
        if (Array.isArray(value)) {
            value.forEach(child => {
                if (child && typeof child.type === "string") { fn(child, key); }
            });
        } else if (value && typeof value.type === "string") {
            fn(value, key);
        }
    }
}

// Checks whether the expression awaits or yields outside of nested functions
function containsAwait (node) {
    if (node.type === "AwaitExpression" || node.type === "YieldExpression") { return true; }
    if (FUNCTION_TYPES.has(node.type)) { return false; }
    let found = false;
    forEachChild(node, child => {
        found = found || containsAwait(child);
    });
    return found;
}

function calleeName (callee) {
    if (callee.type === "Identifier") { return callee.name; }
    if (callee.type !== "MemberExpression") { return null; }
    if (!callee.computed && callee.property.type === "Identifier") { return callee.property.name; }
    if (callee.computed && callee.property.type === "Literal") { return String(callee.property.value); }
    return null;
}

function isSyncCall (callee, syncCalls) {
    const name = calleeName(callee);
    if (name && syncCalls.has(name)) { return true; }

    // Calls like `_.each(...)` (underscore/lodash) or internal runtime calls
    return callee.type === "MemberExpression"
        && callee.object.type === "Identifier"
        && (callee.object.name === "_" || callee.object.name === "__ajs")
        ;
}

/**
 * instrument
 * Finds the inline functions passed as arguments to function calls and wraps
 * them so the runtime can track them. Output written by a callback is placed
 * where the call is in the template, no matter when the callback runs.
 *
 * `getPosts(posts => { ... })` becomes:
 *
 * ```js
 * __ajs.call((__ajs_f0) => getPosts(__ajs.cb((__ajs) => posts => { ... }, __ajs_f0)))
 * ```
 *
 * The callback receives its own `__ajs` (bound to its output slot), so the
 * output goes to the right place even where the runtime cannot track the
 * async context (e.g. after `await`s in browsers).
 *
 * `__ajs.call` lets the runtime know when the call returned (and if it returned
 * a promise, when it settled), so callbacks which are never called (e.g. the
 * `.catch` handler of a resolved promise) do not block the rendering.
 *
 * Only column offsets change, so the line mapping is preserved.
 *
 * @name instrument
 * @function
 * @param {String} code The generated code.
 * @param {Object} ast The acorn AST of the code.
 * @param {Set} syncCalls The names of the synchronous calls.
 * @returns {String} The instrumented code.
 */
function instrument (code, ast, syncCalls) {
    const inserts = [];
    let seq = 0
      , frameId = 0
      ;

    const insert = (pos, text, isOpen) => {
        inserts.push({ pos, text, isOpen, seq: seq++ });
    };

    const visitCall = (node, ctx) => {
        const fnArgs = node.arguments.filter(arg => arg.type === "FunctionExpression" || arg.type === "ArrowFunctionExpression");
        if (!fnArgs.length || node.callee.type === "Super" || isSyncCall(node.callee, syncCalls)) {
            return;
        }

        // The call can be wrapped in an arrow function unless it awaits or is
        // in the middle of an optional chain (`a?.b(fn).c`).
        const framed = ctx.chain !== "inner" && !containsAwait(node);

        if (framed) {
            const name = `__ajs_f${frameId++}`;
            insert(node.start, `__ajs.call((${name}) => `, true);
            insert(node.end, ctx.discarded ? ", true)" : ")", false);
            fnArgs.forEach(arg => {
                insert(arg.start, "__ajs.cb((__ajs) => ", true);
                insert(arg.end, `, ${name})`, false);
            });
        } else {
            fnArgs.forEach(arg => {
                insert(arg.start, "__ajs.cb((__ajs) => ", true);
                insert(arg.end, ")", false);
            });
        }
    };

    const walk = (node, ctx) => {
        if (node.type === "CallExpression") {
            visitCall(node, ctx);
        }

        forEachChild(node, (child, key) => {
            const childCtx = { chain: null, discarded: false };
            if (node.type === "ExpressionStatement") {
                childCtx.discarded = true;
            } else if (node.type === "ChainExpression") {
                childCtx.chain = "top";
                childCtx.discarded = ctx.discarded;
            } else if (ctx.chain && ((node.type === "CallExpression" && key === "callee") || (node.type === "MemberExpression" && key === "object"))) {
                childCtx.chain = "inner";
            }
            walk(child, childCtx);
        });
    };

    walk(ast, { chain: null, discarded: false });

    // At the same position: closing before opening, outer opening first,
    // inner closing first.
    inserts.sort((a, b) => {
        if (a.pos !== b.pos) { return a.pos - b.pos; }
        if (a.isOpen !== b.isOpen) { return a.isOpen ? 1 : -1; }
        return a.isOpen ? a.seq - b.seq : b.seq - a.seq;
    });

    let out = ""
      , last = 0
      ;

    inserts.forEach(ins => {
        out += code.slice(last, ins.pos) + ins.text;
        last = ins.pos;
    });

    return out + code.slice(last);
}

/**
 * compile
 * Compiles the template source into an async JavaScript function.
 *
 * @name compile
 * @function
 * @param {String} source The template source.
 * @param {Object} options An object containing the following fields:
 *
 *  - `filename` (String): The template path (used for errors and includes).
 *  - `delimiter`, `openDelimiter`, `closeDelimiter` (String): Custom delimiters.
 *  - `syncCalls` (Array): Extra function names whose inline callbacks are
 *    called synchronously (and thus should not be tracked as async callbacks).
 *
 * @returns {Object} An object containing:
 *
 *  - `fn` (Function): The compiled function.
 *  - `code` (String): The generated code.
 */
function compile (source, options = {}) {
    source = String(source);

    const displayName = options.filename || "template"
        , scriptName = options.filename || `ajs-template-${++anonymousCount}`
        , tokens = tokenize(source, Object.assign({}, options, { displayName }))
        , { code, lines } = generate(tokens)
        , syncCalls = new Set(SYNC_CALLS.concat(options.syncCalls || []))
        ;

    let ast = null;
    try {
        ast = acorn.parse(code, {
            ecmaVersion: "latest"
          , sourceType: "script"
          , locations: true
        });
    } catch (e) {
        const line = e.loc ? lines[e.loc.line - 1] : 0;
        throw errors.templateSyntaxError(e.message.replace(/ \(\d+:\d+\)$/, ""), displayName, line, source);
    }

    const finalCode = instrument(code, ast, syncCalls);

    let fn = null;
    try {
        fn = platform.runScript(finalCode, scriptName);
    } catch (e) {
        throw errors.templateSyntaxError(e.message, displayName, 0, source);
    }

    errors.register(scriptName, displayName, lines);

    return { fn, code: finalCode };
}

module.exports = {
    compile
  , PARAMS
  , SYNC_CALLS
};
