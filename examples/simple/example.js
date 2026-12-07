"use strict";

const ajs = require("../..");

const str = `<% posts.forEach(c => { -%>
    <%= c -%>
s are great
<% }) -%>`;

ajs.render(str, {
    locals: {
        posts: ["Apple", "Pear", "Orange"]
    }
}, (err, data) => {
    console.log(err || data);
});
