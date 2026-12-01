import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dev-dist/**/*', 'node_modules/**/*', 'build/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
