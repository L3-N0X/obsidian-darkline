// Opens a pull request with a new version. Once it is merged, CI builds and publishes the release.
//   node scripts/release.mjs patch|minor|major|1.2.3
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const run = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const read = (name) => JSON.parse(fs.readFileSync(name, "utf8"));
const write = (name, data) => fs.writeFileSync(name, JSON.stringify(data, null, 2) + "\n");

process.chdir(new URL("..", import.meta.url).pathname);
const [asked = ""] = process.argv.slice(2);
const manifest = read("manifest.json");
const now = manifest.version.split(".").map(Number);
const at = ["major", "minor", "patch"].indexOf(asked);
const next = at < 0 ? asked : now.map((n, i) => (i < at ? n : i === at ? n + 1 : 0)).join(".");
if (!/^\d+\.\d+\.\d+$/.test(next)) stop("release.mjs patch|minor|major|1.2.3");
const [older] = next.split(".").flatMap((n, i) => (Number(n) === now[i] ? [] : [Number(n) < now[i]]));
if (older !== false) stop(`${next} does not come after ${manifest.version}`);

if (run("status", "--porcelain")) stop("there are changes that are not committed");
if (run("branch", "--show-current") !== "main") stop("releases are made from main");
run("fetch", "-q", "origin", "main");
if (run("rev-parse", "HEAD") !== run("rev-parse", "origin/main")) stop("main is not the same as on GitHub");

write("manifest.json", { ...manifest, version: next });
write("package.json", { ...read("package.json"), version: next });
write("versions.json", { ...read("versions.json"), [next]: manifest.minAppVersion });
const branch = `release-${next}`;
run("switch", "-qc", branch);
run("commit", "-qam", `Release ${next}`);
run("push", "-q", "-u", "origin", branch);
run("switch", "-q", "main");
const text = "Merging this publishes the release, once CI has built it on main.";
const pr = ["pr", "create", "--head", branch, "--title", `Release ${next}`, "--body", text];
console.log(execFileSync("gh", pr, { encoding: "utf8" }).trim());
