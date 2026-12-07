"use strict";

// Browser versions of the Node.js specific APIs used by ajs (see `platform.js`).

const nextTick = (fn, ...args) => queueMicrotask(() => fn(...args))
    , setImmediate = (fn, ...args) => setTimeout(fn, 0, ...args)
    ;

/**
 * SyncStorage
 * Browsers do not have `AsyncLocalStorage`, so the value is only kept during
 * the synchronous execution of `run`. The runtime falls back to the slot of the
 * code which is running (lexically) after `await`s and in callbacks.
 */
class SyncStorage {
    constructor () {
        this.store = undefined;
    }

    getStore () {
        return this.store;
    }

    run (store, fn) {
        const previous = this.store;
        this.store = store;
        try {
            return fn();
        } finally {
            this.store = previous;
        }
    }
}

/**
 * Readable
 * A minimal readable stream, emitting the `data`, `end` and `error` events.
 * Like the Node.js streams, the data is buffered until a `data` listener is added.
 */
class Readable {
    constructor () {
        this._listeners = {};
        this._buffer = [];
        this._flowing = false;
        this._ended = false;
        this._endEmitted = false;
        this.destroyed = false;
    }

    on (event, listener) {
        (this._listeners[event] = this._listeners[event] || []).push(listener);
        if (event === "data" && !this._flowing) {
            this._flowing = true;
            queueMicrotask(() => this._flush());
        }
        return this;
    }

    once (event, listener) {
        const wrapped = (...args) => {
            this.off(event, wrapped);
            listener.apply(this, args);
        };
        return this.on(event, wrapped);
    }

    off (event, listener) {
        const listeners = this._listeners[event] || [];
        const index = listeners.indexOf(listener);
        if (index !== -1) { listeners.splice(index, 1); }
        return this;
    }

    removeListener (event, listener) {
        return this.off(event, listener);
    }

    emit (event, ...args) {
        const listeners = (this._listeners[event] || []).slice();
        listeners.forEach(listener => listener.apply(this, args));
        return listeners.length > 0;
    }

    push (chunk) {
        if (this.destroyed || this._ended) { return false; }
        if (chunk === null) {
            this._ended = true;
        } else {
            this._buffer.push(chunk);
        }
        if (this._flowing) { this._flush(); }
        return true;
    }

    _flush () {
        while (this._buffer.length && !this.destroyed) {
            this.emit("data", this._buffer.shift());
        }
        if (this._ended && !this._endEmitted && !this.destroyed) {
            this._endEmitted = true;
            this.emit("end");
        }
    }

    destroy (err) {
        if (this.destroyed) { return this; }
        this.destroyed = true;
        this._buffer = [];
        queueMicrotask(() => {
            if (err) { this.emit("error", err); }
            this.emit("close");
        });
        return this;
    }
}

module.exports = {
    // Indirect eval runs the code in the global scope (like `vm.runInThisContext`)
    runScript: (code, filename) => (0, eval)(`${code}\n//# sourceURL=${String(filename).replace(/[\r\n]/g, " ")}`)
  , createStorage: () => new SyncStorage()
  , Readable
  , setImmediate
  , nextTick
};
