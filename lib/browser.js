"use strict";

// The browser build of ajs (`dist/ajs.js`, exposing the `ajs` global). It has
// the same API as the Node.js version, except for the file system related
// functions and the middleware. Includes are looked up in the `templates` option.

const Template = require("./template")
    , runtime = require("./runtime")
    , { tokenize } = require("./tokenizer")
    , util = require("./util")
    ;

const ajs = {};

/**
 * compile
 * Compiles the template source into a template function (see the Node.js `ajs.compile`).
 * Included templates are looked up in the `templates` option: an object
 * mapping the template names to their sources (or compiled templates).
 *
 * @name compile
 * @function
 * @param {String} str The content to compile.
 * @param {Object} opts The compile options.
 * @returns {Function} The template function.
 */
ajs.compile = (str, opts) => Template.compile(str, opts);

/**
 * render
 * Renders the template content (see the Node.js `ajs.render`).
 *
 * @name render
 * @function
 * @param {String} str The template content.
 * @param {Object} opts The compile options and the `locals` (Object).
 * @param {Function} callback An optional callback function.
 * @returns {Stream} A readable stream emitting the `data`, `end` and `error`
 * events. It can also be awaited to get the whole output.
 */
ajs.render = (str, opts, callback) => {
    if (typeof opts === "function") {
        callback = opts;
        opts = {};
    }
    opts = opts || {};

    let template = null;
    try {
        template = ajs.compile(str, opts);
    } catch (err) {
        return runtime.failedStream(err, callback);
    }

    return template(opts.locals, callback);
};

ajs.tokenize = (str, opts) => tokenize(String(str), opts);
ajs.clearCache = Template.clearCache;
ajs.escape = util.escape;

module.exports = ajs;
