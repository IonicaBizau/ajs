module.exports = {
    title: "Blog"
  , getPosts: cb => setTimeout(() => cb(null, [
        { id: 1, title: "First" }
      , { id: 2, title: "Second" }
    ]), 20)
    // The first post's comments arrive last
  , countComments: id => new Promise(resolve => setTimeout(() => resolve(id * 10), 50 / id))
};
