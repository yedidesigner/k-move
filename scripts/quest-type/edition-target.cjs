// One entry point for all offline regression suites. Never load a remote URL.
const revision = process.env.A06_EDITION || "5";
if (!["5", "7", "71"].includes(revision)) throw new Error("Unknown A06 test edition");
const facing = revision === "71",
  seventh = revision !== "5";
const dir = seventh ? `quest-type-r${revision}` : "quest-type";
const prefix = seventh ? `a06:v${revision}:` : "a06:v4:";
module.exports = {
  facing,
  seventh,
  prefix,
  htmlPath: require("node:path").resolve(__dirname, "../../dist", dir, "index.html"),
  record: `quest:isolated:15:${prefix}0`,
};
