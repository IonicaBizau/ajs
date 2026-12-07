"use strict";

// This could be any asynchronous data source (e.g. a database client)
module.exports.db = {
    query: (query, cb) => {
        setTimeout(() => {
            cb(null, [
                { id: 1, title: "10 Quick Photography Tips", body: "<p>Some Sample Text</p>" }
              , { id: 2, title: "Some Post Title", body: "<p>With Sample Content</p>" }
              , { id: 3, title: "Another Interesting Post", body: "<p>Welcome to our blog!</p>" }
            ]);
        }, 10);
    }
};
