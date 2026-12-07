"use strict";

const ajs = require("../..");

ajs.renderFile(`${__dirname}/input.ajs`, {
    getFruits (cb) {
        setTimeout(() => cb(["Apple", "Pear", "Orange"]), 100);
    }
  , getVegetables: () => new Promise(resolve => {
        setTimeout(() => resolve(["Carrot", "Potato"]), 50);
    })
}).then(data => {
    console.log(data);
}).catch(err => {
    console.error(err);
});
