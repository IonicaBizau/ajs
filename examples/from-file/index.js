"use strict";

const ajs = require("../..");

ajs.renderFile(`${__dirname}/input.ajs`, {
    fruits: ["Apple", "Pear", "Orange"]
}, (err, data) => {
    console.log(err || data);
});
