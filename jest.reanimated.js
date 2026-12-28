// Reanimated 4 runs on worklets, whose native module does not exist under Jest: use the library's own mock and set up
// its test helpers, so components that animate render with their resting styles.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
require('react-native-reanimated').setUpTests();
