export default {
  testEnvironment: 'node',
  // ESM project: let Node's native loader handle .js; no Babel transform needed.
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  testTimeout: 30000,
};
