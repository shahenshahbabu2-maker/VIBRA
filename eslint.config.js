import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.jobs/**/*', '.media/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
