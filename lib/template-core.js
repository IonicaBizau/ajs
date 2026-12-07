"use strict";

// The platform independent part of the template loader. In browsers, this is
// the whole loader (see the `browser` field in `package.json`), while in Node.js
// `template.js` extends it with file support.

const compiler = require("./compiler")
    , runtime = require("./runtime")
    ;

// The templates compiled from the `templates` option, by parent options
let compiledTemplates = new WeakMap();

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
    template.dirname = null;

    return template;
}

/**
 * include
 * Returns the compiled template included by the parent template, looking it
 * up in the `templates` option (an object mapping the names to template sources
 * or compiled templates).
 *
 * @name include
 * @function
 * @param {Function} parent The parent template.
 * @param {String} request The included template name.
 * @returns {Function|null} The template or `null` if it was not found.
 */
function include (parent, request) {
    const options = parent.options
        , templates = options.templates
        ;

    if (!templates) { return null; }

    const name = [request, request.replace(/\.ajs$/, ""), `${request}.ajs`].find(
        candidate => Object.prototype.hasOwnProperty.call(templates, candidate)
    );

    if (name === undefined) { return null; }

    const value = templates[name];
    if (typeof value === "function") { return value; }

    if (!compiledTemplates.has(options)) {
        compiledTemplates.set(options, new Map());
    }

    const cache = compiledTemplates.get(options)
        , cached = cache.get(name)
        ;

    if (cached && cached.value === value) {
        return cached.template;
    }

    const template = compile(value, Object.assign({}, options, { filename: name }));
    cache.set(name, { value, template });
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
    compiledTemplates = new WeakMap();
}

/**
 * notFound
 * Creates the error thrown when an included template cannot be found.
 *
 * @name notFound
 * @function
 * @param {String} request The included template name.
 * @param {String} filename The resolved path (if any).
 * @returns {Error} The error.
 */
function notFound (request, filename) {
    return new Error(`Cannot find include "${request}"${filename ? ` (${filename})` : ""}`);
}

module.exports = {
    compile
  , include: (parent, request) => {
        const template = include(parent, request);
        if (!template) { throw notFound(request); }
        return template;
    }
  , findTemplate: include
  , notFound
  , clearCache
};
