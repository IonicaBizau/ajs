"use strict";

const http = require("http")
    , ajs = require("../..")
    ;

const getPosts = cb => {
    setTimeout(() => {
        cb(null, [
            { id: 1, title: "10 Quick Photography Tips", body: "<p>Some Sample Text</p>" }
          , { id: 2, title: "Some Post Title", body: "<p>With Sample Content</p>" }
          , { id: 3, title: "Another Interesting Post", body: "<p>Welcome to our blog!</p>" }
        ]);
    }, 50);
};

// `ajs()` adds `res.render` (works with Connect and Express too)
const withAjs = ajs({ dir: `${__dirname}/views` });

const server = http.createServer((req, res) => {
    withAjs(req, res, () => {
        res.render("index", { title: "Hello World!", getPosts });
    });
});

if (require.main === module) {
    const port = process.argv[2] || 3000;
    server.listen(port);
    console.log(`Server running at http://127.0.0.1:${port}/`);
} else {
    module.exports = server;
}
