import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // The GoCharting page's client code (ported from niveshmarg-edge) talks to GoCharting's SDK,
  // which ships no types: its objects are `any` on purpose.
  {
    files: ["src/gochart/**/*.ts", "tests/gochart/**/*.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  // The study engines (ported line for line from niveshmarg-edge's Python) build loose JSON
  // payloads with edge's field names; their `Record<string, any>` mirrors Python's dicts. The
  // trader bar's context reads Binance's futures JSON the same way.
  {
    files: ["src/lib/quant/**/*.ts", "src/server/market/studies.ts", "src/server/market/context.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Design prototype source, kept for reference only.
    "UI_PROTO/**",
  ]),
]);

export default eslintConfig;
