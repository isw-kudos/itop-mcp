#!/bin/sh
# Builds build/itop.mcpb, the Claude Desktop extension. Run through `pnpm pack:mcpb`.
set -eu

cd "$(dirname "$0")/.."
stage=build/mcpb
rm -rf "$stage" build/itop.mcpb
mkdir -p "$stage"

# Apache-2.0 section 4: a redistribution carries LICENSE and NOTICE.
cp package.json pnpm-lock.yaml LICENSE NOTICE "$stage/"
cp -R dist "$stage/dist"
find "$stage/dist" -name '*.test.js' -delete

# package.json is the one source of the version.
node -e '
  const fs = require("node:fs");
  const [template, pkg, out] = process.argv.slice(1);
  const manifest = JSON.parse(fs.readFileSync(template, "utf8"));
  delete manifest.$schema;
  manifest.version = JSON.parse(fs.readFileSync(pkg, "utf8")).version;
  fs.writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`);
' mcpb/manifest.json package.json "$stage/manifest.json"

# Hoisted: the bundle must hold real files, not pnpm's symlinked store.
(cd "$stage" && pnpm install --prod --frozen-lockfile --ignore-scripts --config.node-linker=hoisted)

pnpm exec mcpb validate "$stage/manifest.json"
pnpm exec mcpb pack "$stage" build/itop.mcpb
