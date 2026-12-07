"use strict";

// Node.js specific APIs. When bundling for browsers, this file is replaced by
// `platform.browser.js` (see the `browser` field in `package.json`).

const vm = require("vm")
    , { AsyncLocalStorage } = require("async_hooks")
    , { Readable } = require("stream")
    ;

module.exports = {

    /**
     * runScript
     * Evaluates the code in the global context.
     *
     * @name runScript
     * @function
     * @param {String} code The code to run.
     * @param {String} filename The script name (shown in the stack traces).
     * @returns {*} The result.
     */
    runScript: (code, filename) => new vm.Script(code, { filename }).runInThisContext()

    /**
     * createStorage
     * Creates a storage which keeps its value across callbacks, timers and `await`s.
     *
     * @name createStorage
     * @function
     * @returns {AsyncLocalStorage} The storage.
     */
  , createStorage: () => new AsyncLocalStorage()

  , Readable
  , setImmediate
  , nextTick: process.nextTick
};
