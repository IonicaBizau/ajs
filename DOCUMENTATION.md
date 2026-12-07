## Documentation

You can see below the API reference of this module.

### `ajs(opts)` <sup><small><kbd>function</kbd></small></sup>

The main `ajs` export is a Connect/Express middleware function. By adding `ajs()` to your stack, any middleware down the line will have a `res.render("/path", <locals>)` function that accepts a template path and context object, and streams the output to the client.

#### Params
- **Object** `opts`: An object containing the following fields:

 - `dir` (String): The path to the views directory (default: `./views`).
 - Any of the compile options (see `ajs.compile`).

#### Return
- **Function** The middleware function.

### `serve(rootDir, locals, opts)` <sup><small><kbd>function</kbd></small></sup>

If you're looking for a simpler way to build a quick templated site, you can use the `ajs.serve("dir", <locals>)` middleware and ajs will map request URLs directly to file and directory paths. Simply create a context containing a data source and any utilities, and your entire app can live in your templates! If this reminds of you PHP, just remember you're asynchronous now.

The request is available in the templates as `request`. Requests not matching a template are passed to the next middleware.

#### Params
- **String** `rootDir`: The views directory.
- **Object** `locals`: The data to pass.
- **Object** `opts`: The compile options.

#### Return
- **Function** The middleware function.

### `compile(str, opts)` <sup><small><kbd>function</kbd></small></sup>

Compiles the template source into a template function.

The template function can be called with the locals and an optional callback: `template(locals, [callback])`. It returns a readable stream of the output which can also be awaited (`const html = await template(locals)`).

#### Params
- **String** `str`: The content to compile.
- **Object** `opts`: An object containing the following fields:

 - `filename` (String): The filename of the template (used to resolve includes and in errors).
 - `root` (String): The directory used to resolve includes when no `filename` is provided (default: the current working directory).
 - `escape` (Function): The escape function used by `<%= %>` (default: HTML escaping).
 - `delimiter` (String): The delimiter character (default: `%`).
 - `openDelimiter` (String): The open delimiter character (default: `<`).
 - `closeDelimiter` (String): The close delimiter character (default: `>`).
 - `syncCalls` (Array): Extra names of functions/methods which call their inline callbacks synchronously, if at all (like `forEach` and `map` do).
 - `cache` (Boolean): Whether to cache the compiled files (default: `true`).
 - `templates` (Object): Templates which can be included, by name (their sources or compiled templates). They are looked up before the files (in browsers, this is the only way to include templates).

#### Return
- **Function** The template function.

### `render(str, opts, callback)` <sup><small><kbd>function</kbd></small></sup>

Renders the template content.

#### Params
- **String** `str`: The template content.
- **Object** `opts`: The compile options and:

 - `locals` (Object): The template data.
- **Function** `callback`: An optional callback function.

#### Return
- **Stream** A readable stream emitting the `data`, `end` and `error` events. It can also be awaited to get the whole output.

### `renderFile(filename, data, opts, callback)` <sup><small><kbd>function</kbd></small></sup>

Renders a file.

#### Params
- **String** `filename`: The path to the template file.
- **Object** `data`: The template data.
- **Object** `opts`: The compile options.
- **Function** `callback`: An optional callback function.

#### Return
- **Promise\<String>|undefined** A promise resolving with the output, if no callback was provided.

### `compileFile(filename, opts, callback)` <sup><small><kbd>function</kbd></small></sup>

Returns a template function compiled from the requested file. If a cached template is found and the file hasn't been updated, it's reused.

#### Params
- **String** `filename`: The path to the file.
- **Object** `opts`: The compile options.
- **Function** `callback`: An optional callback function.

#### Return
- **Promise\<Function>|undefined** A promise resolving with the template, if no callback was provided.

### `compileFileSync(filename, opts)` <sup><small><kbd>function</kbd></small></sup>

Synchronous version of `ajs.compileFile`.

#### Params
- **String** `filename`: The path to the file.
- **Object** `opts`: The compile options.

#### Return
- **Function** The template function.

### `tokenize(str, opts)` <sup><small><kbd>function</kbd></small></sup>

Returns the tokens of the template (useful for debugging).

#### Params
- **String** `str`: The template content.
- **Object** `opts`: The delimiter options.

#### Return
- **Array** The tokens.

### `clearCache()` <sup><small><kbd>function</kbd></small></sup>

Clears the compiled templates cache.

### `compile(source, options)` <sup><small><kbd>function</kbd></small></sup>

Compiles the template source.

#### Params
- **String** `source`: The template source.
- **Object** `options`: The compile options (see the `ajs.compile` docs).

#### Return
- **Function** The template function: `template(locals, [callback])`.

### `compileFileSync(filename, options)` <sup><small><kbd>function</kbd></small></sup>

Compiles a template file synchronously, using the cache if possible.

#### Params
- **String** `filename`: The template path.
- **Object** `options`: The compile options.

#### Return
- **Function** The template function.

### `compileFileAsync(filename, options)` <sup><small><kbd>function</kbd></small></sup>

Compiles a template file, using the cache if possible.

#### Params
- **String** `filename`: The template path.
- **Object** `options`: The compile options.

#### Return
- **Promise\<Function>** The template function.

### `include(parent, request, fromModules)` <sup><small><kbd>function</kbd></small></sup>

Returns the compiled template included by the parent template. It's looked up in the `templates` option first, then in the file system.

#### Params
- **Function** `parent`: The parent template.
- **String** `request`: The included template path.
- **Boolean** `fromModules`: Whether to resolve the path like `require` does.

#### Return
- **Function** The template.

### `clearCache()` <sup><small><kbd>function</kbd></small></sup>

Clears the compiled templates cache.

### `compile(source, options)` <sup><small><kbd>function</kbd></small></sup>

Compiles the template source.

#### Params
- **String** `source`: The template source.
- **Object** `options`: The compile options (see the `ajs.compile` docs).

#### Return
- **Function** The template function: `template(locals, [callback])`.

### `include(parent, request)` <sup><small><kbd>function</kbd></small></sup>

Returns the compiled template included by the parent template, looking it up in the `templates` option (an object mapping the names to template sources or compiled templates).

#### Params
- **Function** `parent`: The parent template.
- **String** `request`: The included template name.

#### Return
- **Function|null** The template or `null` if it was not found.

### `clearCache()` <sup><small><kbd>function</kbd></small></sup>

Clears the compiled templates cache.

### `notFound(request, filename)` <sup><small><kbd>function</kbd></small></sup>

Creates the error thrown when an included template cannot be found.

#### Params
- **String** `request`: The included template name.
- **String** `filename`: The resolved path (if any).

#### Return
- **Error** The error.

### `generate(tokens)` <sup><small><kbd>function</kbd></small></sup>

Converts the template tokens into JavaScript code, keeping track of the template line corresponding to each generated line.

#### Params
- **Array** `tokens`: The template tokens.

#### Return
- **Object** An object containing the `code` and the `lines` mapping.

### `instrument(code, ast, syncCalls)` <sup><small><kbd>function</kbd></small></sup>

Finds the inline functions passed as arguments to function calls and wraps them so the runtime can track them. Output written by a callback is placed where the call is in the template, no matter when the callback runs.

`getPosts(posts => { ... })` becomes:

```js
__ajs.call((__ajs_f0) => getPosts(__ajs.cb((__ajs) => posts => { ... }, __ajs_f0)))
```

The callback receives its own `__ajs` (bound to its output slot), so the output goes to the right place even where the runtime cannot track the async context (e.g. after `await`s in browsers).

`__ajs.call` lets the runtime know when the call returned (and if it returned a promise, when it settled), so callbacks which are never called (e.g. the `.catch` handler of a resolved promise) do not block the rendering.

Only column offsets change, so the line mapping is preserved.

#### Params
- **String** `code`: The generated code.
- **Object** `ast`: The acorn AST of the code.
- **Set** `syncCalls`: The names of the synchronous calls.

#### Return
- **String** The instrumented code.

### `compile(source, options)` <sup><small><kbd>function</kbd></small></sup>

Compiles the template source into an async JavaScript function.

#### Params
- **String** `source`: The template source.
- **Object** `options`: An object containing the following fields:

 - `filename` (String): The template path (used for errors and includes).
 - `delimiter`, `openDelimiter`, `closeDelimiter` (String): Custom delimiters.
 - `syncCalls` (Array): Extra function names whose inline callbacks are called synchronously (and thus should not be tracked as async callbacks).

#### Return
- **Object** An object containing:

 - `fn` (Function): The compiled function.
 - `code` (String): The generated code.

### `tokenize(source, options)` <sup><small><kbd>function</kbd></small></sup>

Splits the template source into tokens. Supported tags:

 - `<% code %>`     Control flow (any JavaScript)
 - `<%= expr %>`    Escaped output
 - `<%- expr %>`    Raw (unescaped) output
 - `<%# comment %>` Comment (not rendered)
 - `<%%`            Literal `<%`
 - `-%>`            Trims the newline following the tag
 - `<%_` / `_%>`    Trims the whitespace before / after the tag

#### Params
- **String** `source`: The template source.
- **Object** `options`: An object containing the following fields:

 - `delimiter` (String): The delimiter character (default: `%`).
 - `openDelimiter` (String): The open delimiter character (default: `<`).
 - `closeDelimiter` (String): The close delimiter character (default: `>`).
 - `displayName` (String): The template name used in error messages.

#### Return
- **Array** An array of `{ type, value, line }` tokens, where `type` is one of `text`, `code`, `escaped` or `raw`.

### `register(scriptName, displayName, lines)` <sup><small><kbd>function</kbd></small></sup>

Registers the line mapping of a compiled template.

#### Params
- **String** `scriptName`: The file name used when compiling the script.
- **String** `displayName`: The template name shown in errors.
- **Array** `lines`: The template line of each generated line.

### `excerpt(source, line)` <sup><small><kbd>function</kbd></small></sup>

Returns a few lines of the source around the given line.

#### Params
- **String** `source`: The template source.
- **Number** `line`: The line to highlight.

#### Return
- **String** The excerpt.

### `templateSyntaxError(message, displayName, line, source)` <sup><small><kbd>function</kbd></small></sup>

Creates a `SyntaxError` pointing to a template location.

#### Params
- **String** `message`: The error message.
- **String** `displayName`: The template name.
- **Number** `line`: The template line.
- **String** `source`: The template source.

#### Return
- **SyntaxError** The error.

### `annotateError(err)` <sup><small><kbd>function</kbd></small></sup>

Rewrites the stack frames pointing to compiled templates so they point to the template lines and appends the template location to the message.

#### Params
- **Error** `err`: The error.

#### Return
- **Error** The annotated error.

### `runScript(code, filename)` <sup><small><kbd>function</kbd></small></sup>

Evaluates the code in the global context.

#### Params
- **String** `code`: The code to run.
- **String** `filename`: The script name (shown in the stack traces).

#### Return
- **\*** The result.

### `createStorage()` <sup><small><kbd>function</kbd></small></sup>

Creates a storage which keeps its value across callbacks, timers and `await`s.

#### Return
- **AsyncLocalStorage** The storage.

### `createScope(target)` <sup><small><kbd>function</kbd></small></sup>

Creates the `with` scope of the template. Unknown variables resolve to `undefined` (so `<%= missing %>` renders nothing) and assignments to undeclared variables stay in the template instead of leaking to `global`. Globals (`JSON`, `Math`, `console`...) and the template helpers work as usual.

#### Params
- **Object** `target`: The locals object.

#### Return
- **Proxy** The scope.

### Slot <sup><small><kbd>class</kbd></small></sup>

A piece of output: a list of strings and child slots. A child slot is created wherever an async callback or an include starts, and the output is streamed in the template order as the slots get completed.

### RenderStream <sup><small><kbd>class</kbd></small></sup>

A readable (string) stream of the rendered output. It's also a thenable, so it can be awaited: `const html = await template(locals)`.

### `fail(err)` <sup><small><kbd>function</kbd></small></sup>

Destroys the stream with the given error.

#### Params
- **Error** `err`: The error.

### `text()` <sup><small><kbd>function</kbd></small></sup>

Collects the whole output.

#### Return
- **Promise\<String>** The rendered output.

### `Renderer(options)` <sup><small><kbd>function</kbd></small></sup>

Runs a template (and its includes) and streams the output.

#### Params
- **Object** `options`: The template options.

### `api(slot)` <sup><small><kbd>function</kbd></small></sup>

Creates the runtime API (`__ajs`) used by the code writing in the given slot.

#### Params
- **Slot** `slot`: The output slot.

#### Return
- **Object** The runtime API.

### `wrapCallback(factory, frame, parentSlot)` <sup><small><kbd>function</kbd></small></sup>

Wraps a callback so its output is written in its own slot.

#### Params
- **Function** `factory`: A function receiving the runtime API of the callback and returning the callback.
- **Array** `frame`: The frame of the call (if any) receiving the callback.
- **Slot** `parentSlot`: The slot of the code creating the callback.

#### Return
- **Function** The wrapped callback.

### `call(fn, discarded)` <sup><small><kbd>function</kbd></small></sup>

Runs a call receiving callbacks. When the call is done, callbacks which already ran are complete. If the call returned a promise, the callbacks which were not called when it settled (e.g. `.catch` handlers of resolved promises) are released.

#### Params
- **Function** `fn`: A function running the call.
- **Boolean** `discarded`: Whether the template ignores the result.

#### Return
- **\*** The call result.

### `runTemplate(template, target, depth, slot)` <sup><small><kbd>function</kbd></small></sup>

Runs a compiled template in the given slot.

#### Params
- **Function** `template`: The template.
- **Object** `target`: The locals.
- **Number** `depth`: The include depth.
- **Slot** `slot`: The output slot.

### `render(template, locals, callback)` <sup><small><kbd>function</kbd></small></sup>

Renders a compiled template.

#### Params
- **Function** `template`: The compiled template.
- **Object** `locals`: The template data.
- **Function** `callback`: An optional callback function called with the error and the output.

#### Return
- **RenderStream** The output stream (which can also be awaited).

### `failedStream(err, callback)` <sup><small><kbd>function</kbd></small></sup>

Returns a render stream failing with the given error.

#### Params
- **Error** `err`: The error.
- **Function** `callback`: An optional callback function.

#### Return
- **RenderStream** The stream.

### `escape(value)` <sup><small><kbd>function</kbd></small></sup>

Escapes the HTML special characters (`&`, `<`, `>`, `"` and `'`). `null` and `undefined` become empty strings.

#### Params
- **\*** `value`: The value to escape.

#### Return
- **String** The escaped result.

### `normalizeFilename(filename)` <sup><small><kbd>function</kbd></small></sup>

Appends `index` to directory paths and the `.ajs` extension when missing.

#### Params
- **String** `filename`: The path.

#### Return
- **String** The normalized path.

### `callbackify(promise, callback)` <sup><small><kbd>function</kbd></small></sup>

Calls the callback (if provided) with the promise result. Otherwise, returns the promise.

#### Params
- **Promise** `promise`: The promise.
- **Function** `callback`: The callback function.

#### Return
- **Promise|undefined** The promise, if no callback was provided.

