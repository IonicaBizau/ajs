"use strict";

const path = require("path")
    , { AsyncLocalStorage } = require("async_hooks")
    , { Readable } = require("stream")
    , { annotateError } = require("./errors")
    , util = require("./util")
    ;

// Tracks the output slot of the code currently running (across callbacks,
// timers and `await`s), so the output always goes to the right place.
const storage = new AsyncLocalStorage();

const MAX_INCLUDE_DEPTH = 100
    , INTERNAL_NAMES = new Set(["__ajs", "__scope"])
    , HELPER_NAMES = new Set(["include", "print", "mod", "render", "locals", "__filename", "__dirname"])
    ;

const isPromise = value => value instanceof Promise;

/**
 * createScope
 * Creates the `with` scope of the template. Unknown variables resolve to
 * `undefined` (so `<%= missing %>` renders nothing) and assignments to
 * undeclared variables stay in the template instead of leaking to `global`.
 * Globals (`JSON`, `Math`, `console`...) and the template helpers work as usual.
 *
 * @name createScope
 * @function
 * @param {Object} target The locals object.
 * @returns {Proxy} The scope.
 */
function createScope (target) {
    return new Proxy(target, {
        has (t, key) {
            if (typeof key === "symbol" || INTERNAL_NAMES.has(key)) { return false; }
            if (key in t) { return true; }
            return !HELPER_NAMES.has(key) && !(key in globalThis);
        }
      , get (t, key) {
            if (key === Symbol.unscopables) { return undefined; }
            return Reflect.get(t, key);
        }
    });
}

/**
 * Slot
 * A piece of output: a list of strings and child slots. A child slot is
 * created wherever an async callback or an include starts, and the output
 * is streamed in the template order as the slots get completed.
 */
class Slot {
    constructor () {
        this.chunks = [];
        this.pos = 0;
        this.done = false;
        this.consumed = false;
    }
}

/**
 * RenderStream
 * A readable (string) stream of the rendered output. It's also a thenable,
 * so it can be awaited: `const html = await template(locals)`.
 */
class RenderStream extends Readable {
    constructor () {
        super({ encoding: "utf8" });
        this._textPromise = null;
        this._error = null;
    }

    /**
     * fail
     * Destroys the stream with the given error.
     *
     * @name fail
     * @function
     * @param {Error} err The error.
     */
    fail (err) {
        this._error = err;
        this.destroy(err);
    }

    _read () {}

    /**
     * text
     * Collects the whole output.
     *
     * @name text
     * @function
     * @returns {Promise<String>} The rendered output.
     */
    text () {
        if (!this._textPromise) {
            this._textPromise = new Promise((resolve, reject) => {
                if (this._error) {
                    return reject(this._error);
                }
                let out = "";
                this.on("data", chunk => { out += chunk; });
                this.once("end", () => resolve(out));
                this.once("error", reject);
            });
        }
        return this._textPromise;
    }

    then (onFulfilled, onRejected) {
        return this.text().then(onFulfilled, onRejected);
    }

    catch (onRejected) {
        return this.text().catch(onRejected);
    }
}

// Writes the available output in `parts`. Returns `false` when blocked by
// a slot that is still waiting for output.
function drain (slot, parts) {
    const chunks = slot.chunks;
    while (slot.pos < chunks.length) {
        const chunk = chunks[slot.pos];
        if (typeof chunk === "string") {
            parts.push(chunk);
        } else {
            if (!drain(chunk, parts) || !chunk.done) { return false; }
            chunk.consumed = true;
        }
        chunks[slot.pos++] = null;
    }
    chunks.length = 0;
    slot.pos = 0;
    return true;
}

class Renderer {

    /**
     * Renderer
     * Runs a template (and its includes) and streams the output.
     *
     * @name Renderer
     * @function
     * @param {Object} options The template options.
     */
    constructor (options) {
        this.options = options;
        this.stream = new RenderStream();
        this.root = new Slot();
        // Output arriving after its slot was already streamed is written
        // as soon as possible.
        this.late = new Slot();
        this.finished = false;
        this.scheduled = false;

        const escape = options.escape || util.escape;
        this.api = {
            out: value => this.write(value)
          , esc: value => value == null ? "" : escape(value)
          , cb: (fn, frame) => this.wrapCallback(fn, frame)
          , call: (fn, discarded) => this.call(fn, discarded)
        };
    }

    currentSlot () {
        const store = storage.getStore();
        return store && store.renderer === this ? store.slot : this.root;
    }

    target (slot) {
        return slot.consumed ? this.late : slot;
    }

    write (value) {
        if (this.finished || value == null) { return; }
        const str = String(value);
        if (!str) { return; }
        this.target(this.currentSlot()).chunks.push(str);
        this.schedule();
    }

    openSlot () {
        const slot = new Slot();
        this.target(this.currentSlot()).chunks.push(slot);
        return slot;
    }

    complete (slot) {
        if (!slot.done) {
            slot.done = true;
            this.schedule();
        }
    }

    runIn (slot, fn, thisArg, args) {
        return storage.run({ renderer: this, slot }, () => fn.apply(thisArg, args));
    }

    fail (err) {
        if (this.finished) { return; }
        this.finished = true;
        this.stream.fail(annotateError(err));
    }

    schedule () {
        if (this.scheduled || this.finished) { return; }
        this.scheduled = true;
        setImmediate(() => {
            this.scheduled = false;
            this.flush();
        });
    }

    flush () {
        if (this.finished) { return; }

        const parts = []
            , ready = drain(this.late, parts) && drain(this.root, parts)
            ;

        if (parts.length) {
            this.stream.push(parts.join(""));
        }

        if (ready && this.root.done) {
            this.root.consumed = true;
            this.finished = true;
            this.stream.push(null);
        }
    }

    /**
     * wrapCallback
     * Wraps a callback so its output is written in its own slot.
     *
     * @name wrapCallback
     * @function
     * @param {Function} fn The callback.
     * @param {Array} frame The frame of the call (if any) receiving the callback.
     * @returns {Function} The wrapped callback.
     */
    wrapCallback (fn, frame) {
        if (typeof fn !== "function" || this.finished) { return fn; }

        const renderer = this
            , state = { slot: this.openSlot(), invoked: false, settled: false, frameOpen: !!frame }
            ;

        if (frame) { frame.push(state); }

        function wrapped (...args) {
            state.invoked = true;

            let result;
            try {
                result = renderer.runIn(state.slot, fn, this, args);
            } catch (err) {
                renderer.fail(err);
                return undefined;
            }

            if (isPromise(result)) {
                result.then(() => renderer.settle(state), err => renderer.fail(err));
            } else {
                renderer.settle(state);
            }

            return result;
        }

        Object.defineProperty(wrapped, "length", { value: fn.length });
        Object.defineProperty(wrapped, "name", { value: fn.name });
        return wrapped;
    }

    settle (state) {
        state.settled = true;
        if (!state.frameOpen) {
            this.complete(state.slot);
        }
    }

    /**
     * call
     * Runs a call receiving callbacks. When the call is done, callbacks which
     * already ran are complete. If the call returned a promise, the callbacks
     * which were not called when it settled (e.g. `.catch` handlers of
     * resolved promises) are released.
     *
     * @name call
     * @function
     * @param {Function} fn A function running the call.
     * @param {Boolean} discarded Whether the template ignores the result.
     * @returns {*} The call result.
     */
    call (fn, discarded) {
        const frame = [];

        const close = releaseAll => {
            frame.forEach(state => {
                state.frameOpen = false;
                if (releaseAll && !state.invoked) { state.settled = true; }
                if (state.settled) { this.complete(state.slot); }
            });
        };

        let result;
        try {
            result = fn(frame);
        } catch (err) {
            close(true);
            throw err;
        }

        close(false);

        if (isPromise(result) && frame.some(state => !state.invoked)) {
            const release = () => setImmediate(() => close(true));
            result.then(release, err => {
                // Nobody handles the rejection: fail the rendering
                if (discarded) { this.fail(err); }
                release();
            });
        }

        return result;
    }

    /**
     * runTemplate
     * Runs a compiled template in the given slot.
     *
     * @name runTemplate
     * @function
     * @param {Function} template The template.
     * @param {Object} target The locals.
     * @param {Number} depth The include depth.
     * @param {Slot} slot The output slot.
     */
    runTemplate (template, target, depth, slot) {
        let promise;
        try {
            if (depth > MAX_INCLUDE_DEPTH) {
                throw new Error(`Maximum include depth (${MAX_INCLUDE_DEPTH}) exceeded`);
            }
            promise = this.runIn(slot, template.fn, target, [
                this.api
              , createScope(target)
              , (request, locals) => this.include(template, target, depth, request, locals)
              , (...values) => values.forEach(value => this.write(value))
              , (request, locals) => this.include(template, target, depth, request, locals, true)
              , (str, locals) => this.renderString(template, target, depth, str, locals)
              , target
              , template.filename
              , template.dirname
            ]);
        } catch (err) {
            promise = Promise.reject(err);
        }

        promise.then(() => this.complete(slot), err => this.fail(err));
    }

    include (parent, target, depth, request, locals, fromModules) {
        const loader = require("./template")
            , baseDir = parent.dirname || parent.options.root || process.cwd()
            ;

        request = String(request);
        if (!path.extname(request)) {
            request += ".ajs";
        }

        let filename = null
          , child = null
          ;

        try {
            filename = fromModules
                ? require.resolve(request, { paths: [baseDir] })
                : path.resolve(baseDir, request)
                ;
            child = loader.compileFileSync(filename, parent.options);
        } catch (err) {
            if (err.code === "ENOENT" || err.code === "MODULE_NOT_FOUND") {
                throw new Error(`Cannot find include "${request}"${filename ? ` (${filename})` : ""}`);
            }
            throw err;
        }

        this.runTemplate(child, Object.assign({}, target, locals), depth + 1, this.openSlot());
    }

    renderString (parent, target, depth, str, locals) {
        const loader = require("./template")
            , child = loader.compile(str, Object.assign({}, parent.options, {
                  filename: undefined
                , root: parent.dirname || parent.options.root
              }))
            ;

        this.runTemplate(child, Object.assign({}, target, locals), depth + 1, this.openSlot());
    }
}

/**
 * render
 * Renders a compiled template.
 *
 * @name render
 * @function
 * @param {Function} template The compiled template.
 * @param {Object} locals The template data.
 * @param {Function} callback An optional callback function called with the error and the output.
 * @returns {RenderStream} The output stream (which can also be awaited).
 */
function render (template, locals, callback) {
    const renderer = new Renderer(template.options)
        , target = Object.assign({}, locals)
        ;

    process.nextTick(() => renderer.runTemplate(template, target, 0, renderer.root));

    if (typeof callback === "function") {
        renderer.stream.text().then(
            out => process.nextTick(callback, null, out)
          , err => process.nextTick(callback, err)
        );
    }

    return renderer.stream;
}

/**
 * failedStream
 * Returns a render stream failing with the given error.
 *
 * @name failedStream
 * @function
 * @param {Error} err The error.
 * @param {Function} callback An optional callback function.
 * @returns {RenderStream} The stream.
 */
function failedStream (err, callback) {
    const stream = new RenderStream();
    if (typeof callback === "function") {
        stream.text().catch(e => process.nextTick(callback, e));
    }
    // Give the caller the chance to attach the error handlers (or await it)
    setImmediate(() => stream.fail(err));
    return stream;
}

module.exports = {
    render
  , failedStream
  , RenderStream
  , createScope
};
