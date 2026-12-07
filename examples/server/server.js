"use strict";

const http = require("http")
    , ajs = require("../..")
    , context = require("./context")
    ;

// Maps the urls to the templates in ./public (e.g. `/` → `public/index.ajs`)
const serve = ajs.serve(`${__dirname}/public`, context);

const server = http.createServer((req, res) => {
    serve(req, res, err => {
        res.statusCode = err ? 500 : 404;
        res.end(err ? "Internal Server Error" : "Not Found");
    });
});

if (require.main === module) {
    const port = process.argv[2] || 3000;
    server.listen(port);
    console.log(`Server running at http://127.0.0.1:${port}/`);
} else {
    module.exports = server;
}
