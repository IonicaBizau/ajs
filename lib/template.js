"use strict";

const fs = require("fs")
    , path = require("path")
    , compiler = require("./compiler")
    , runtime = require("./runtime")
    ;

// Compiled file templates, invalidated when the file changes.
const cache = new Map()
    , functionIds = new WeakMap()
    ;

let functionCount = 0;

function functionId (fn) {
    if (typeof fn !== "function") { return null; }
    if (!functionIds.has(fn)) { functionIds.set(fn, ++functionCount); }
    return functionIds.get(fn);
}

function cacheKey (filename, options) {
    return JSON.stringify([
        filename
      , options.delimiter
      , options.openDelimiter
      , options.closeDelimiter
      , options.syncCalls
      , options.root
      , functionId(options.escape)
    ]);
}

/**
 * compile
 * Compiles the template source.
 *
 * @name compile
 * @function
 * @param {String} source The template source.
 * @param {Object} options The compile options (see the `ajs.compile` docs).
 * @returns {Function} The template function: `template(locals, [callback])`.
 */
function compile (source, options = {}) {
    options = Object.assign({}, options);

    const { fn, code } = compiler.compile(source, options);

    const template = function (locals, callback) {
        return runtime.render(template, locals, callback);
    };

    template.fn = fn;
    template.source = code;
    template.options = options;
    template.filename = options.filename || null;
    template.dirname = options.filename ? path.dirname(options.filename) : null;

    return template;
}

/**
 * compileFileSync
 * Compiles a template file synchronously, using the cache if possible.
 *
 * @name compileFileSync
 * @function
 * @param {String} filename The template path.
 * @param {Object} options The compile options.
 * @returns {Function} The template function.
 */
function compileFileSync (filename, options = {}) {
    filename = path.resolve(filename);

    const key = cacheKey(filename, options)
        , useCache = options.cache !== false
        , stat = fs.statSync(filename)
        , cached = useCache && cache.get(key)
        ;

    if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.template;
    }

    const template = compile(fs.readFileSync(filename, "utf8"), Object.assign({}, options, { filename }));
    if (useCache) {
        cache.set(key, { template, mtimeMs: stat.mtimeMs });
    }
    return template;
}

/**
 * compileFileAsync
 * Compiles a template file, using the cache if possible.
 *
 * @name compileFileAsync
 * @function
 * @param {String} filename The template path.
 * @param {Object} options The compile options.
 * @returns {Promise<Function>} The template function.
 */
async function compileFileAsync (filename, options = {}) {
    filename = path.resolve(filename);

    const key = cacheKey(filename, options)
        , useCache = options.cache !== false
        , stat = await fs.promises.stat(filename)
        , cached = useCache && cache.get(key)
        ;

    if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.template;
    }

    const source = await fs.promises.readFile(filename, "utf8")
        , template = compile(source, Object.assign({}, options, { filename }))
        ;

    if (useCache) {
        cache.set(key, { template, mtimeMs: stat.mtimeMs });
    }
    return template;
}

/**
 * clearCache
 * Clears the compiled templates cache.
 *
 * @name clearCache
 * @function
 */
function clearCache () {
    cache.clear();
}

module.exports = {
    compile
  , compileFileSync
  , compileFileAsync
  , clearCache
};
