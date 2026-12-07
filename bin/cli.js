#!/usr/bin/env node

"use strict";

const fs = require("fs")
    , path = require("path")
    , ajs = require("..")
    , Tilda = require("tilda")
    ;

new Tilda(`${__dirname}/../package.json`, {
    options: [
        {
            opts: ["tree", "t"]
          , desc: "Output the template tokens"
        }
      , {
            opts: ["source", "s"]
          , desc: "Output the compiled JavaScript source"
        }
      , {
            name: "locals"
          , opts: ["locals", "l"]
          , desc: "The template data as JSON."
        }
    ]
  , examples: [
        "ajs template.ajs"
      , "ajs -l '{\"title\": \"Hello\"}' template.ajs"
      , "ajs -t template.ajs"
      , "ajs -s template.ajs"
    ]
}).main(app => {

    // The parser treats the argument following a flag (`-t file.ajs`)
    // as the flag value, so find the template path manually.
    const positional = [];
    for (let i = 0; i < app.argv.length; ++i) {
        const arg = app.argv[i];
        if (arg === "-l" || arg === "--locals") { i++; continue; }
        if (arg.startsWith("-")) { continue; }
        positional.push(arg);
    }

    const filename = positional[0];
    if (!filename) {
        return app.exit(new Error("Please provide a template path."));
    }

    let locals = {};
    try {
        locals = JSON.parse(app.options.locals.value || "{}");
    } catch (e) {
        return app.exit(new Error(`Invalid JSON locals: ${e.message}`));
    }

    const fullPath = path.resolve(filename);

    if (app.options.tree.value) {
        return console.log(JSON.stringify(ajs.tokenize(fs.readFileSync(fullPath, "utf8")), null, 2));
    }

    ajs.compileFile(fullPath).then(template => {
        if (app.options.source.value) {
            return console.log(template.source);
        }

        template(locals).on("data", data => {
            process.stdout.write(data);
        }).on("error", err => {
            console.error(err.stack);
            process.exitCode = 1;
        });
    }, err => {
        console.error(err.stack);
        process.exitCode = 1;
    });
});
