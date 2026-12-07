"use strict";

const platform = require("./platform");

const ESCAPE_MAP = {
    "&": "&amp;"
  , "<": "&lt;"
  , ">": "&gt;"
  , "\"": "&#34;"
  , "'": "&#39;"
};

/**
 * escape
 * Escapes the HTML special characters (`&`, `<`, `>`, `"` and `'`).
 * `null` and `undefined` become empty strings.
 *
 * @name escape
 * @function
 * @param {*} value The value to escape.
 * @returns {String} The escaped result.
 */
function escape (value) {
    if (value == null) { return ""; }
    return String(value).replace(/[&<>"']/g, c => ESCAPE_MAP[c]);
}

/**
 * normalizeFilename
 * Appends `index` to directory paths and the `.ajs` extension when missing.
 *
 * @name normalizeFilename
 * @function
 * @param {String} filename The path.
 * @returns {String} The normalized path.
 */
function normalizeFilename (filename) {
    if (filename.endsWith("/") || filename.endsWith("\\")) {
        filename += "index";
    }
    if (!filename.endsWith(".ajs")) {
        filename += ".ajs";
    }
    return filename;
}

/**
 * callbackify
 * Calls the callback (if provided) with the promise result. Otherwise,
 * returns the promise.
 *
 * @name callbackify
 * @function
 * @param {Promise} promise The promise.
 * @param {Function} callback The callback function.
 * @returns {Promise|undefined} The promise, if no callback was provided.
 */
function callbackify (promise, callback) {
    if (typeof callback !== "function") {
        return promise;
    }
    promise.then(
        result => platform.nextTick(callback, null, result)
      , err => platform.nextTick(callback, err)
    );
}

module.exports = {
    escape
  , normalizeFilename
  , callbackify
};
