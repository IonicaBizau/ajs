"use strict";

const tester = require("tester")
    , path = require("path")
    , ajs = require("..")
    , fsTree = require("fs-file-tree")
    , iterateObject = require("iterate-object")
    , _readFile = require("read-utf8")
    ;

function readFile (path) {
    return _readFile(path).replace(/\r/g, "");
}

// `tester` does not support promises: adapt async tests to its callback style
const async = fn => done => { fn().then(() => done(), done); };

const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));

// Fails instead of hanging forever
const timeout = (promise, ms = 1000) => Promise.race([
    promise
  , wait(ms).then(() => { throw new Error(`Timed out after ${ms}ms`); })
]);

const locals = {
    get: (ms, cb) => setTimeout(() => cb(ms), ms)
  , times: (n, fn) => { for (let i = 0; i < n; i++) { fn(i); } }
  , obj: { get: cb => setTimeout(() => cb("opt"), 5) }
  , nothing: null
  , wait
  , boom: cb => setTimeout(() => cb(), 5)
  , async *gen () { yield 1; await wait(5); yield 2; }
};

const RENDER_CASES = [
    ["keep the output order of nested callbacks", "A<% get(30, x => { %>B<% get(5, y => { %>C<% }) %>D<% }) %>E<% get(1, z => { %>F<% }) %>G", "ABCDEFG"]
  , ["not wait for promise handlers which are never called", "<% Promise.resolve(1).then(v => { %>[<%= v %>]<% }).catch(e => { %>ERR<% }) %>end", "[1]end"]
  , ["support await in async callbacks", "<% get(5, async x => { const y = await wait(10, 2); %><%= x + y %><% }) %>|", "7|"]
  , ["support top-level await", "a<% const v = await wait(10, \"b\") %><%= v %>c", "abc"]
  , ["support for await", "<% for await (const v of gen()) { %><%= v %><% } %>", "12"]
  , ["support setTimeout", "a<% setTimeout(() => { %>b<% }, 10) %>c", "abc"]
  , ["support Promise.all", "<% const xs = await Promise.all([1, 2].map(async n => { await wait(5); return n * 2 })) %><%= xs %>", "2,4"]
  , ["support typeof on missing variables", "<%= typeof missing %>", "undefined"]
  , ["escape JSON output (#38)", "<div><%= JSON.stringify({ aaa: 123 }) %></div>", "<div>{&#34;aaa&#34;:123}</div>"]
  , ["not escape raw JSON output", "<div><%- JSON.stringify({ aaa: 123 }) %></div>", "<div>{\"aaa\":123}</div>"]
  , ["escape non-string values", "<%= 0 %>|<%= false %>|<%= [\"<a>\", 1] %>", "0|false|&lt;a&gt;,1"]
  , ["render null and undefined as empty strings", "[<%= nothing %>|<%- missing %>]", "[|]"]
  , ["keep undeclared assignments in the template scope", "<% leaked = 1 %><%= leaked %>", "1"]
  , ["not wait for sync callbacks which are never called", "<% [].forEach(x => { %>x<% }) %>ok", "ok"]
  , ["support callbacks called synchronously multiple times", "<% times(3, i => { %><%= i %><% }) %>", "012"]
  , ["support optional chaining", "<% obj?.get(v => { %><%= v %><% }) %><% nothing?.get(v => { %>x<% }) %>!", "opt!"]
  , ["support comments and literal tags", "<%# hidden %>a<%% b %>", "a<% b %>"]
  , ["support whitespace slurping", "x\n  <%_ if (true) { _%>\n  y\n  <%_ } _%>\nz", "x\n  y\nz"]
  , ["support newline slurping", "<% if (true) { -%>\na\n<% } -%>\nb", "a\nb"]
  , ["handle ASI hazards between tags", "<% let x = 1 %><% [1].forEach(i => { x += i }) %><%= x %>", "2"]
  , ["support line comments in output tags", "<%= 5 // five %>", "5"]
  , ["support trailing semicolons in output tags", "<%= 1 + 1; %>", "2"]
  , ["keep blank lines", "a\n\n\nb", "a\n\n\nb"]
  , ["support print", "<% print(\"<b>\", 1) %>", "<b>1"]
  , ["expose the locals object", "<%= locals.nothing === null %>", "true"]
  , ["support modern syntax", "<% const { a, ...rest } = { a: 1, b: 2, c: 3 }; class K { #p = 4; get p() { return this.#p } } %><%= a %>-<%= Object.keys(rest).join() %>-<%= new K().p %>-<%= [1, 2, 3].at(-1) %>-<%= nothing ?? \"dflt\" %>", "1-b,c-4-3-dflt"]
];

const ERROR_CASES = [
    ["report syntax errors with the template line", "line1\n<% if (x { %>\nline3", /^Unexpected token at \(template:2\)/]
  , ["report errors thrown in async callbacks", "a\nb\n<% boom(() => {\n  null.x\n}) %>", /at \(template:4\)$/]
  , ["fail on unhandled promise rejections", "<% Promise.reject(new Error(\"nope\")).then(() => {}) %>", /^nope/]
  , ["report unclosed tags", "a\n<% foo", /matching close tag for "<%" at \(template:2\)/]
  , ["fail on rejected awaits", "<% await Promise.reject(new Error(\"rejected\")) %>", /^rejected at \(template:1\)/]
];

tester.describe("ajs", t => {
    const tree = fsTree.sync(`${__dirname}/specs`, { camelCase: true });

    iterateObject(tree.render, (files, name) => {
        if (name.startsWith("_")) { return; }
        t.should(`render ${name} templates`, cb => {
            ajs.render(readFile(files.inputAjs.path), {
                locals: require(files.inputJs.path)
            }, (err, data) => {
                err && console.log(err.stack);
                t.expect(err).toBe(null);
                t.expect(data).toBe(readFile(files.outputHtml.path));
                cb();
            });
        });
        t.should(`render ${name} templates (renderFile)`, cb => {
            ajs.renderFile(files.inputAjs.path, require(files.inputJs.path), (err, data) => {
                err && console.log(err.stack);
                t.expect(err).toBe(null);
                t.expect(data).toBe(readFile(files.outputHtml.path));
                cb();
            });
        });
    });

    iterateObject(tree.compile, (files, name) => {
        if (name.startsWith("_")) { return; }
        t.should(`compile ${name} cases`, cb => {
            ajs.compileFile(files.inputAjs.path, (err, templ) => {
                err && console.log(err.stack);
                t.expect(err).toBe(null);
                t.expect(templ).toBeA("function");
                templ(require(files.inputJs.path), (err, data) => {
                    if (files.errorTxt) {
                        t.expect(err).toNotBe(null);
                        t.expect(err.message.includes(readFile(files.errorTxt.path).trim())).toBe(true);
                    } else {
                        err && console.log(err.stack);
                        t.expect(err).toBe(null);
                        t.expect(data).toBe(readFile(files.outputHtml.path));
                    }
                    cb();
                });
            });
        });
    });

    let templ = null;
    t.it("compile the file", cb => {
        ajs.compileFile(tree.stream.inputAjs.path, (err, template) => {
            err && console.log(err.stack);
            templ = template;
            cb();
        });
    });

    t.it("reuse the compiled result", cb => {
        templ(require(tree.stream.inputJs.path), (err, data) => {
            err && console.log(err.stack);
            t.expect(data).toBe(readFile(tree.stream.outputHtml.path));
            cb();
        });
    });

    t.it("reuse the compiled result again", cb => {
        templ(require(tree.stream.inputJs.path), (err, data) => {
            err && console.log(err.stack);
            t.expect(data).toBe(readFile(tree.stream.outputHtml.path));
            cb();
        });
    });

    t.it("handle streams", cb => {
        templ(require(tree.stream.inputJs.path)).on("data", chunk => {
            t.expect(chunk).toBeA("string");
        }).on("end", cb);
    });

    t.it("stream the output available before async callbacks complete", cb => {
        const chunks = [];
        ajs.render("head<% get(50, () => { %>body<% }) %>", { locals })
           .on("data", chunk => chunks.push(chunk))
           .on("end", () => {
               t.expect(chunks).toEqual(["head", "body"]);
               cb();
           });
    });
});

tester.describe("features", t => {
    RENDER_CASES.forEach(([name, source, expected]) => {
        t.should(name, async(async () => {
            t.expect(await timeout(ajs.render(source, { locals }))).toBe(expected);
        }));
    });

    t.should("not leak undeclared assignments to the global object", () => {
        t.expect(typeof globalThis.leaked).toBe("undefined");
    });

    t.should("support custom delimiters", async(async () => {
        const out = await ajs.render("<? if (ok) { ?><?= name ?><? } ?>", {
            delimiter: "?"
          , locals: { ok: true, name: "<ajs>" }
        });
        t.expect(out).toBe("&lt;ajs&gt;");
    }));

    t.should("support custom open/close delimiters", async(async () => {
        const out = await ajs.render("[%= name %] [% if (true) { %]yes[% } %]", {
            openDelimiter: "["
          , closeDelimiter: "]"
          , locals: { name: "ajs" }
        });
        t.expect(out).toBe("ajs yes");
    }));

    t.should("support custom escape functions", async(async () => {
        const out = await ajs.render("<%= name %>", {
            escape: str => String(str).toUpperCase()
          , locals: { name: "ajs" }
        });
        t.expect(out).toBe("AJS");
    }));

    t.should("escape quotes", () => {
        t.expect(ajs.escape(`<a href="x" title='y'>&</a>`)).toBe("&lt;a href=&#34;x&#34; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
    });

    t.should("support includes relative to the root option", async(async () => {
        const out = await ajs.render("<% include(\"partial\") -%>", {
            root: path.join(__dirname, "specs/compile/simple-include")
        });
        t.expect(out).toBe("Content from partial.\n");
    }));

    t.should("support rendering strings inline", async(async () => {
        const out = await ajs.render("a<% render(sub, { x: 1 }) %>b", { locals: { sub: "<%= x %>" } });
        t.expect(out).toBe("a1b");
    }));

    t.should("limit the include depth", async(async () => {
        let error = null;
        try {
            await timeout(ajs.render("<% render(src) %>", { locals: { src: "<% render(src) %>" } }));
        } catch (err) {
            error = err;
        }
        t.expect(error).toNotBe(null);
    }));

    t.should("support require() on .ajs files", async(async () => {
        const template = require("./specs/compile/simple-include/input.ajs");
        t.expect(await template({ title: "Foo" })).toBe("Welcome to Foo!\nContent from partial.\n");
    }));

    t.should("return promises when no callback is provided", async(async () => {
        const file = path.join(__dirname, "specs/render/simple/input.ajs");
        t.expect(await ajs.renderFile(file, { title: "Foo" })).toBe("Welcome to Foo!\n");
        const template = await ajs.compileFile(file);
        t.expect(await template({ title: "Bar" })).toBe("Welcome to Bar!\n");
        t.expect(await ajs.compileFileSync(file)({ title: "Baz" })).toBe("Welcome to Baz!\n");
    }));

    t.should("report missing includes", async(async () => {
        let error = null;
        try {
            await ajs.render("<% include('nope') %>");
        } catch (err) {
            error = err;
        }
        t.expect(error.message).toMatch(/Cannot find include "nope\.ajs"/);
    }));
});

tester.describe("errors", t => {
    ERROR_CASES.forEach(([name, source, regex]) => {
        t.should(name, async(async () => {
            let error = null;
            try {
                await timeout(ajs.render(source, { locals }));
            } catch (err) {
                error = err;
            }
            t.expect(error).toNotBe(null);
            t.expect(error.message).toMatch(regex);
        }));
    });

    t.should("pass compile errors to the render callback", cb => {
        ajs.render("<% if ( %>", {}, err => {
            t.expect(err).toBeA(SyntaxError);
            cb();
        });
    });

    t.should("rewrite the stack frames to point to the template lines", async(async () => {
        const file = path.join(__dirname, "specs/compile/runtime-errors-in-partials/input.ajs");
        let error = null;
        try {
            await ajs.renderFile(file, { title: "Foo" });
        } catch (err) {
            error = err;
        }
        t.expect(error.templateFile).toMatch(/bar\.ajs$/);
        t.expect(error.templateLine).toBe(3);
        t.expect(error.stack).toMatch(/bar\.ajs:3\)?\n/);
    }));
});

tester.describe("middleware", t => {
    const viewsDir = path.join(__dirname, "specs/render/simple");

    const mockResponse = () => {
        const res = {
            statusCode: 200
          , headers: {}
          , body: ""
          , headersSent: false
          , getHeader: name => res.headers[name.toLowerCase()]
          , setHeader: (name, value) => { res.headers[name.toLowerCase()] = value; }
          , write: data => { res.headersSent = true; res.body += data; }
        };
        res.finished = new Promise(resolve => { res.end = () => resolve(res); });
        return res;
    };

    t.should("call next and add res.render", async(async () => {
        const req = {}
            , res = mockResponse()
            ;

        let nextCalled = false;
        ajs({ dir: viewsDir })(req, res, () => { nextCalled = true; });
        t.expect(nextCalled).toBe(true);

        res.render("input", { title: "Foo" });
        await timeout(res.finished);
        t.expect(res.body).toBe("Welcome to Foo!\n");
        t.expect(res.headers["content-type"]).toBe("text/html; charset=UTF-8");
    }));

    t.should("serve templates mapped to urls", async(async () => {
        const res = mockResponse();
        ajs.serve(viewsDir, { title: "Served" })({ url: "/input?x=1" }, res, err => { throw err || new Error("next called"); });
        await timeout(res.finished);
        t.expect(res.body).toBe("Welcome to Served!\n");
    }));

    t.should("not serve files outside the root directory", async(async () => {
        const urls = ["/../simple-include/partial", "/..%2fsimple-include/partial", "/%2e%2e/simple-include/partial"];
        for (const url of urls) {
            const res = mockResponse();
            const result = await timeout(new Promise(resolve => {
                ajs.serve(viewsDir, {})({ url }, res, err => resolve(err || "next"));
                res.finished.then(() => resolve("served"));
            }));
            t.expect(result).toBe("next");
        }
    }));

    t.should("call next for missing templates", async(async () => {
        const result = await timeout(new Promise(resolve => {
            ajs.serve(viewsDir, {})({ url: "/missing" }, mockResponse(), err => resolve(err || "next"));
        }));
        t.expect(result).toBe("next");
    }));
});
