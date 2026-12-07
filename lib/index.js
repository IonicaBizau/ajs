"use strict";

const path = require("path")
    , Template = require("./template")
    , runtime = require("./runtime")
    , { tokenize } = require("./tokenizer")
    , util = require("./util")
    ;

/**
 * ajs
 * The main `ajs` export is a Connect/Express middleware function. By adding
 * `ajs()` to your stack, any middleware down the line will have a
 * `res.render("/path", <locals>)` function that accepts a template
 * path and context object, and streams the output to the client.
 *
 * @name ajs
 * @function
 * @param {Object} opts An object containing the following fields:
 *
 *  - `dir` (String): The path to the views directory (default: `./views`).
 *  - Any of the compile options (see `ajs.compile`).
 *
 * @returns {Function} The middleware function.
 */
function ajs (opts = {}) {
    const templateDir = path.resolve(opts.dir || "./views");

    return (req, res, next) => {
        res.render = (filename, locals, renderOpts) => {
            filename = util.normalizeFilename(path.join(templateDir, String(filename)));
            const options = Object.assign({}, opts, renderOpts);

            Template.compileFileAsync(filename, options).then(template => {
                streamResponse(template(locals), res, next);
            }, err => {
                if (err.code === "ENOENT") {
                    err.message = `Template not found: ${filename}`;
                }
                next(err);
            });
        };
        next();
    };
}

function streamResponse (stream, res, next) {
    if (!res.headersSent) {
        if (!res.statusCode) { res.statusCode = 200; }
        if (!res.getHeader("Content-Type")) {
            res.setHeader("Content-Type", "text/html; charset=UTF-8");
        }
    }

    stream.on("data", data => {
        res.write(data);
    }).on("error", err => {
        if (res.headersSent) {
            res.destroy(err);
        } else {
            next(err);
        }
    }).on("end", () => {
        res.end();
    });
}

/**
 * serve
 * If you're looking for a simpler way to build a quick templated site,
 * you can use the `ajs.serve("dir", <locals>)` middleware and ajs will map request URLs
 * directly to file and directory paths. Simply create a context containing
 * a data source and any utilities, and your entire app can live in your templates!
 * If this reminds of you PHP, just remember you're asynchronous now.
 *
 * The request is available in the templates as `request`. Requests not matching
 * a template are passed to the next middleware.
 *
 * @name serve
 * @function
 * @param {String} rootDir The views directory.
 * @param {Object} locals The data to pass.
 * @param {Object} opts The compile options.
 * @returns {Function} The middleware function.
 */
ajs.serve = (rootDir, locals, opts) => {
    const root = path.resolve(rootDir);

    return (req, res, next) => {
        let pathname = null;
        try {
            pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
        } catch (e) {
            return next();
        }

        const filename = util.normalizeFilename(path.join(root, pathname));

        // Do not allow escaping the root directory (e.g. `/../secret`)
        if (!filename.startsWith(root + path.sep) || pathname.includes("\0")) {
            return next();
        }

        Template.compileFileAsync(filename, opts).then(template => {
            const requestLocals = Object.assign({}, locals, { request: req });
            streamResponse(template(requestLocals), res, next);
        }, err => {
            if (err.code === "ENOENT" || err.code === "ENOTDIR" || err.code === "EISDIR") {
                return next();
            }
            next(err);
        });
    };
};

/**
 * compile
 * Compiles the template source into a template function.
 *
 * The template function can be called with the locals and an optional callback:
 * `template(locals, [callback])`. It returns a readable stream of the output
 * which can also be awaited (`const html = await template(locals)`).
 *
 * @name compile
 * @function
 * @param {String} str The content to compile.
 * @param {Object} opts An object containing the following fields:
 *
 *  - `filename` (String): The filename of the template (used to resolve includes and in errors).
 *  - `root` (String): The directory used to resolve includes when no `filename` is provided (default: the current working directory).
 *  - `escape` (Function): The escape function used by `<%= %>` (default: HTML escaping).
 *  - `delimiter` (String): The delimiter character (default: `%`).
 *  - `openDelimiter` (String): The open delimiter character (default: `<`).
 *  - `closeDelimiter` (String): The close delimiter character (default: `>`).
 *  - `syncCalls` (Array): Extra names of functions/methods which call their
 *    inline callbacks synchronously, if at all (like `forEach` and `map` do).
 *  - `cache` (Boolean): Whether to cache the compiled files (default: `true`).
 *  - `templates` (Object): Templates which can be included, by name (their sources or compiled templates). They are looked up before the files (in browsers, this is the only way to include templates).
 *
 * @returns {Function} The template function.
 */
ajs.compile = (str, opts) => Template.compile(str, opts);

/**
 * render
 * Renders the template content.
 *
 * @name render
 * @function
 * @param {String} str The template content.
 * @param {Object} opts The compile options and:
 *
 *  - `locals` (Object): The template data.
 *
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

/**
 * renderFile
 * Renders a file.
 *
 * @name renderFile
 * @function
 * @param {String} filename The path to the template file.
 * @param {Object} data The template data.
 * @param {Object} opts The compile options.
 * @param {Function} callback An optional callback function.
 * @returns {Promise<String>|undefined} A promise resolving with the output, if no callback was provided.
 */
ajs.renderFile = (filename, data, opts, callback) => {
    if (typeof data === "function") {
        callback = data;
        data = {};
        opts = {};
    } else if (typeof opts === "function") {
        callback = opts;
        opts = {};
    }

    const promise = Template.compileFileAsync(filename, opts || {}).then(template => template(data).text());
    return util.callbackify(promise, callback);
};

// Express view engine support: `app.engine("ajs", ajs.__express)`
ajs.__express = (filename, data, callback) => ajs.renderFile(filename, data, {}, callback);

/**
 * compileFile
 * Returns a template function compiled from the requested file.
 * If a cached template is found and the file hasn't been updated, it's reused.
 *
 * @name compileFile
 * @function
 * @param {String} filename The path to the file.
 * @param {Object} opts The compile options.
 * @param {Function} callback An optional callback function.
 * @returns {Promise<Function>|undefined} A promise resolving with the template, if no callback was provided.
 */
ajs.compileFile = ajs._load = (filename, opts, callback) => {
    if (typeof opts === "function") {
        callback = opts;
        opts = {};
    }
    return util.callbackify(Template.compileFileAsync(filename, opts || {}), callback);
};

/**
 * compileFileSync
 * Synchronous version of `ajs.compileFile`.
 *
 * @name compileFileSync
 * @function
 * @param {String} filename The path to the file.
 * @param {Object} opts The compile options.
 * @returns {Function} The template function.
 */
ajs.compileFileSync = ajs._loadSync = (filename, opts) => Template.compileFileSync(filename, opts || {});

/**
 * tokenize
 * Returns the tokens of the template (useful for debugging).
 *
 * @name tokenize
 * @function
 * @param {String} str The template content.
 * @param {Object} opts The delimiter options.
 * @returns {Array} The tokens.
 */
ajs.tokenize = (str, opts) => tokenize(String(str), opts);

/**
 * clearCache
 * Clears the compiled templates cache.
 *
 * @name clearCache
 * @function
 */
ajs.clearCache = Template.clearCache;

ajs.escape = util.escape;

// `require("./view.ajs")` returns the compiled template
require.extensions[".ajs"] = (module, filename) => {
    module.exports = ajs.compileFileSync(filename);
};

module.exports = ajs;
