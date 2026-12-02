module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json' }],
  },
  moduleNameMapper: {
    '^@nestjs/(common|core)(/.*)?$': '<rootDir>/node_modules/@nestjs/$1$2',
    '^@app/shared/(.*)$': '<rootDir>/../../../libs/shared/src/$1',
    '^@nestjs/common$': '<rootDir>/node_modules/@nestjs/common',
    '^@nestjs/config$': '<rootDir>/node_modules/@nestjs/config',
    '^@nestjs/core$': '<rootDir>/node_modules/@nestjs/core',
  },
};