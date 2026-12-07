const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms));

module.exports = {
    getUser: () => wait(10, { name: "Alice" })
  , getFriends: (user, cb) => setTimeout(() => cb(["Bob", "Carol"]), 10)
  , getStatus: name => wait(name === "Bob" ? 30 : 5, name === "Bob" ? "away" : "online")
  , fetchCount: () => wait(5, 42)
};
