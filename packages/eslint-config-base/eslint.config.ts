import { defineConfig } from "eslint/config";

import { generateBaseConfigs } from "./main.ts";

export default defineConfig([
  generateBaseConfigs({ tsconfigRootDir: import.meta.dirname }),
  {
    files: ["**/*.test.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": "off", // The test runner awaits `describe` and `test` itself
    },
  },
]);
