"use strict";

const ajs = require("..");

// Callback style
ajs.render(
`<% fruits.forEach(c => { -%>
<%= c %>s are great
<% }) -%>`, {
    locals: {
        fruits: ["Apple", "Pear", "Orange"]
    }
}, (err, data) => {
    console.log(err || data);
    // =>
    // Apples are great
    // Pears are great
    // Oranges are great
});

// Do some async stuff: the output of the callbacks is placed where
// the callbacks are in the template, no matter when they are called.
ajs.render(
`<% fetchData((err, msg) => { -%>
<%   if (err) { -%>
Error: <%= err.message %>
<%   } else { -%>
<%= msg %>
<%   } -%>
<% }) -%>`, {
    locals: {
        fetchData: cb => setTimeout(
            () => cb(null, "Hey there!")
          , 1000
        )
    }
}, (err, data) => {
    console.log(err || data);
    // =>
    // Hey there!
});

// Promises and `await` are supported too. The result can be awaited.
(async () => {
    const html = await ajs.render(
`<% const user = await getUser() -%>
<h1>Hello, <%= user.name %>!</h1>`, {
        locals: {
            getUser: async () => ({ name: "Alice" })
        }
    });

    console.log(html);
    // => <h1>Hello, Alice!</h1>
})();
