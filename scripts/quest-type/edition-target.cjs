// One entry point for all offline regression suites. Never load a remote URL.
const revision = process.env.A06_EDITION || "5";
if (!["5", "7", "71", "72"].includes(revision)) throw new Error("Unknown A06 test edition");
const revised = revision === "72",
  facing = revised || revision === "71",
  seventh = revision !== "5";
const dir = seventh ? `quest-type-r${revision}` : "quest-type";
const prefix = seventh ? `a06:v${revision}:` : "a06:v4:";
module.exports = {
  facing,
  revised,
  seventh,
  prefix,
  htmlPath: require("node:path").resolve(__dirname, "../../dist", dir, "index.html"),
  record: `quest:isolated:15:${prefix}0`,
};
