module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  collectCoverageFrom: ['src/**/*.ts', '!**/*.spec.ts', '!**/*.e2e-spec.ts', '!**/main.ts', '!**/*.module.ts', '!**/*.entity.ts', '!**/*.dto.ts', '!**/swagger/**'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
  coverageThreshold: { global: { statements: 70, lines: 70 } },
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json' }],
  },
  moduleNameMapper: {
    '^@app/shared/(.*)$': '<rootDir>/../../../libs/shared/src/$1',
  },
};