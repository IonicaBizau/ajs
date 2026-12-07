## Documentation

You can see below the API reference of this module.

### Template syntax

| Tag | Description |
|-----|-------------|
| `<% code %>` | Control flow. Any JavaScript (including `await`). |
| `<%= expr %>` | Outputs the HTML-escaped value (`null` and `undefined` output nothing). |
| `<%- expr %>` | Outputs the raw (unescaped) value. |
| `<%# comment %>` | Comment, not rendered. |
| `<%%` | Outputs a literal `<%`. |
| `-%>` | Trims the newline following the tag. |
| `<%_` / `_%>` | Trims the whitespace before / after the tag. |

Inside the templates, the following helpers are available:

 - `include(path, [locals])`: Renders another template in place. The path is relative to the current template (the `.ajs` extension is optional). The included template has access to the current locals, extended with the `locals` argument.
 - `mod(request, [locals])`: Like `include`, but the template is resolved from `node_modules` (e.g. `mod("some-package/views/header")`).
 - `render(str, [locals])`: Renders a template string in place.
 - `print(...values)`: Outputs the raw values.
 - `locals`: The locals object.
 - `__filename`, `__dirname`: The path of the current template and its directory.

Undeclared variables are `undefined` (so `<%= missing %>` outputs nothing and `typeof missing` works), and assignments to undeclared variables stay in the template scope.

### Asynchronous templates

Anywhere in a template you can use `await`, and pass inline callbacks to asynchronous functions:

```ejs
<% const user = await getUser() %>
<h1><%= user.name %></h1>

<% getPosts((err, posts) => { %>
  <% posts.forEach(post => { %>
    <h2><%= post.title %></h2>
  <% }) %>
<% }) %>

<% fetchStats().then(stats => { %>
  <p><%= stats.visits %> visits</p>
<% }).catch(err => { %>
  <p>Could not load the stats.</p>
<% }) %>
```

The output of a callback is placed where the callback is in the template, no matter when (or in which order) the callbacks are called. The output is streamed as soon as possible, in the template order.

The inline functions (`function () {}` and arrow functions) passed as arguments to function calls are tracked as asynchronous callbacks. The rendering ends when the template and all the tracked callbacks are done. A few things to keep in mind:

 - The inline functions passed to known synchronous methods (`forEach`, `map`, `filter`, `reduce`, `some`, `every`, `find`, `sort`, `replace` and others) and to `_.*` (underscore/lodash) are not tracked. You can add more names using the `syncCalls` option.
 - If a call returns a promise, its callbacks which were not called by the time the promise settles (e.g. the `.catch` handler of a resolved promise) are ignored.
 - Other tracked callbacks which are never called will keep the rendering waiting.
 - Callbacks passed by reference (e.g. `getPosts(renderPosts)`) are not tracked: pass inline functions instead.

### `ajs(opts)`
The main `ajs` export is a Connect/Express middleware function. By adding
`ajs()` to your stack, any middleware down the line will have a
`res.render("/path", <locals>)` function that accepts a template
path and context object, and streams the output to the client.

#### Params
- **Object** `opts`: An object containing the following fields:
 - `dir` (String): The path to the views directory (default: `./views`).
 - Any of the compile options (see `ajs.compile`).

#### Return
- **Function** The middleware function.

To use ajs as an Express view engine, use `ajs.__express`:

```js
app.engine("ajs", ajs.__express);
app.set("view engine", "ajs");
```

### `serve(rootDir, locals, opts)`
If you're looking for a simpler way to build a quick templated site,
you can use the `ajs.serve("dir", <locals>)` middleware and ajs will map request URLs
directly to file and directory paths. Simply create a context containing
a data source and any utilities, and your entire app can live in your templates!
If this reminds of you PHP, just remember you're asynchronous now.

The request is available in the templates as `request`. Requests not matching
a template are passed to the next middleware.

#### Params
- **String** `rootDir`: The views directory.
- **Object** `locals`: The data to pass.
- **Object** `opts`: The compile options.

#### Return
- **Function** The middleware function.

### `compile(str, opts)`
Compiles the template source into a template function.

The template function can be called with the locals and an optional callback:
`template(locals, [callback])`. It returns a readable stream of the output
which can also be awaited (`const html = await template(locals)`).

#### Params
- **String** `str`: The content to compile.
- **Object** `opts`: An object containing the following fields:
 - `filename` (String): The filename of the template (used to resolve includes and in errors).
 - `root` (String): The directory used to resolve includes when no `filename` is provided (default: the current working directory).
 - `escape` (Function): The escape function used by `<%= %>` (default: HTML escaping).
 - `delimiter` (String): The delimiter character (default: `%`).
 - `openDelimiter` (String): The open delimiter character (default: `<`).
 - `closeDelimiter` (String): The close delimiter character (default: `>`).
 - `syncCalls` (Array): Extra names of functions/methods which call their
   inline callbacks synchronously, if at all (like `forEach` and `map` do).
 - `cache` (Boolean): Whether to cache the compiled files (default: `true`).

#### Return
- **Function** The template function.

### `render(str, opts, callback)`
Renders the template content.

#### Params
- **String** `str`: The template content.
- **Object** `opts`: The compile options and:
 - `locals` (Object): The template data.
- **Function** `callback`: An optional callback function.

#### Return
- **Stream** A readable stream emitting the `data`, `end` and `error` events. It can also be awaited to get the whole output.

### `renderFile(filename, data, opts, callback)`
Renders a file.

#### Params
- **String** `filename`: The path to the template file.
- **Object** `data`: The template data.
- **Object** `opts`: The compile options.
- **Function** `callback`: An optional callback function.

#### Return
- **Promise** A promise resolving with the output, if no callback was provided.

### `compileFile(filename, opts, callback)`
Returns a template function compiled from the requested file.
If a cached template is found and the file hasn't been updated, it's reused.

#### Params
- **String** `filename`: The path to the file.
- **Object** `opts`: The compile options.
- **Function** `callback`: An optional callback function.

#### Return
- **Promise** A promise resolving with the template, if no callback was provided.

### `compileFileSync(filename, opts)`
Synchronous version of `ajs.compileFile`.

Note that `require("./view.ajs")` returns the compiled template as well.

#### Params
- **String** `filename`: The path to the file.
- **Object** `opts`: The compile options.

#### Return
- **Function** The template function.

### `tokenize(str, opts)`
Returns the tokens of the template (useful for debugging).

#### Params
- **String** `str`: The template content.
- **Object** `opts`: The delimiter options.

#### Return
- **Array** The tokens.

### `clearCache()`
Clears the compiled templates cache.

### `escape(value)`
The default escape function. Escapes `&`, `<`, `>`, `"` and `'`.

#### Params
- **Any** `value`: The value to escape.

#### Return
- **String** The escaped result.
