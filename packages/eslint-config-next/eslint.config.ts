import { defineConfig } from "eslint/config";

import { generateNextConfigs } from "./main.ts";

export default defineConfig([
  generateNextConfigs({ tsconfigRootDir: import.meta.dirname }),
  {
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": "off", // The test runner awaits `describe` and `test` itself
    },
  },
]);
