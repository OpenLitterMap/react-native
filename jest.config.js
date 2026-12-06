module.exports = {
    preset: '@react-native/jest-preset',
    // Extend the RN preset's allowlist so Jest also transforms RTK + immer
    // (shipped as ESM), letting reducer/thunk tests import the slices, and
    // react-redux so hook tests can render under a real store.
    transformIgnorePatterns: [
        'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@reduxjs/toolkit|immer|redux|react-redux|reselect)/)'
    ]
};
