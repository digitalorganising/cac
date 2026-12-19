import nextJest from "next/jest.js";

const createJestConfig = nextJest({ dir: "./" });

// Pure-function tests only: no UI tests
const config = {
  testEnvironment: "node",
  moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
};

export default async () => {
  const jestConfig = await createJestConfig(config)();
  // nuqs ships only as ESM, so Jest must compile it
  return {
    ...jestConfig,
    transformIgnorePatterns: ["/node_modules/(?!nuqs/)"],
  };
};
