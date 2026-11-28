import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
const paths=["g.svg","e.svg","lifecycle.json"];
const hash=createHash("sha256");
for(const name of paths){hash.update(readFileSync("src/data/maps/"+name));}
const metadata=JSON.parse(readFileSync("src/data/maps/lifecycle.json","utf8"));
mkdirSync("public",{recursive:true});
writeFileSync("public/k-move-atlas-revision.json",JSON.stringify({digest:hash.digest("hex"),lastSyncedAt:metadata.lastSyncedAt??null})+"\n");
