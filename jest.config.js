// Unit tests run with Jest (jest-expo). Coverage must be 100% of the app and
// shared code; the build check (and the deploy) fail below that.
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.tsx'],
  testMatch: ['<rootDir>/__tests__/**/*-test.{ts,tsx}'],
  moduleNameMapper: {
    // The Edge Functions import the database client the Deno way.
    '^npm:@supabase/supabase-js@2$': '<rootDir>/__tests__/mocks/supabase-js.ts',
    '^@/assets/(.*)$': '<rootDir>/assets/$1',
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@shared/(.*)$': '<rootDir>/supabase/functions/_shared/$1',
  },
  // Kept inside node_modules so it is ignored without touching .gitignore (which is part of the native build fingerprint).
  coverageDirectory: '<rootDir>/node_modules/.cache/coverage',
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    'supabase/functions/**/*.ts',
    // The web-only twins of native files can't load in the iPhone test environment.
    '!**/*.web.{ts,tsx}',
    '!**/*.d.ts',
    // The widget function is turned into plain text for the widget extension, so coverage counters can't live in it. Its test runs that text instead.
    '!src/widgets/**',
  ],
  coverageThreshold: { global: { statements: 100, branches: 100, functions: 100, lines: 100 } },
};
