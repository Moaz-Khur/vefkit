import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

interface PackageJson {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
}

interface Lockfile {
  packages?: Record<string, { dev?: boolean; devOptional?: boolean }>;
}

const HELP = "vefkit has no runtime dependencies. Open an issue first (see CONTRIBUTING.md, Ground rules).";
const INSTALL_SCRIPTS = ["preinstall", "install", "postinstall"];

/** Returns one message per way the zero-runtime-dependency promise is broken. */
export function checkZeroRuntimeDependencies(pkg: PackageJson, lock: Lockfile): string[] {
  const problems: string[] = [];
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"] as const) {
    if (Object.keys(pkg[field] ?? {}).length > 0) {
      problems.push(`package.json has a non-empty "${field}". ${HELP}`);
    }
  }
  for (const [location, entry] of Object.entries(lock.packages ?? {})) {
    if (location !== "" && entry.dev !== true && entry.devOptional !== true) {
      problems.push(`package-lock.json lists "${location}", which is not a dev dependency. ${HELP}`);
    }
  }
  for (const name of INSTALL_SCRIPTS) {
    if (pkg.scripts?.[name] !== undefined) {
      problems.push(`package.json defines the "${name}" script, which runs on users' machines. ${HELP}`);
    }
  }
  return problems;
}

test("package.json and the lockfile keep vefkit free of runtime dependencies", () => {
  const read = (file: string): unknown => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"));
  assert.deepEqual(checkZeroRuntimeDependencies(read("package.json") as PackageJson, read("package-lock.json") as Lockfile), []);
});

test("accepts a package with only dev dependencies", () => {
  const lock = { packages: { "": {}, "node_modules/typescript": { dev: true }, "node_modules/x": { devOptional: true } } };
  assert.deepEqual(checkZeroRuntimeDependencies({ scripts: { build: "tsc" } }, lock), []);
});

test("rejects runtime, optional and peer dependencies", () => {
  for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    const problems = checkZeroRuntimeDependencies({ [field]: { left_pad: "^1.0.0" } }, {});
    assert.equal(problems.length, 1, field);
    assert.match(problems[0] ?? "", new RegExp(`"${field}"`));
    assert.match(problems[0] ?? "", /CONTRIBUTING\.md/);
  }
});

test("rejects a lockfile package that is not a dev dependency", () => {
  const problems = checkZeroRuntimeDependencies({}, { packages: { "": {}, "node_modules/left-pad": {} } });
  assert.equal(problems.length, 1);
  assert.match(problems[0] ?? "", /node_modules\/left-pad/);
});

test("rejects install scripts but allows build scripts", () => {
  for (const name of ["preinstall", "install", "postinstall"]) {
    assert.equal(checkZeroRuntimeDependencies({ scripts: { [name]: "node setup.js" } }, {}).length, 1, name);
  }
  assert.deepEqual(checkZeroRuntimeDependencies({ scripts: { prepublishOnly: "npm test", build: "tsc" } }, {}), []);
});
