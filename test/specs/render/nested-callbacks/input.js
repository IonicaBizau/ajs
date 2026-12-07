const items = { fruits: ["apple", "pear"], vegetables: ["carrot"] };

module.exports = {
    getCategories: cb => setTimeout(() => cb(Object.keys(items)), 5)
    // The first category resolves last
  , getItems: (category, cb) => setTimeout(() => cb(items[category]), category === "fruits" ? 30 : 1)
};
