module.exports = {
    root: true,
    extends: '@react-native',
    rules: {
        'comma-dangle': ['error', 'never'],
        'indent': ['error', 4],
        'react/jsx-indent': ['error', 4],
        'react/jsx-indent-props': ['error', 4],
        // Removed in React Native 0.88: InteractionManager throws in dev and is
        // undefined in release; absoluteFillObject is undefined (spreads to nothing).
        'no-restricted-imports': ['error', {
            paths: [{
                name: 'react-native',
                importNames: ['InteractionManager'],
                message: 'Removed in RN 0.88. Use runNextFrame / runWhenIdle from utils/deferWork.'
            }]
        }],
        'no-restricted-properties': ['error', {
            object: 'StyleSheet',
            property: 'absoluteFillObject',
            message: 'Removed in RN 0.88. Use StyleSheet.absoluteFill.'
        }]
    }
};
