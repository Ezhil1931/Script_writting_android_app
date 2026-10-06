import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

const KEYBOARD_GAP = 12;

export function KeyboardScrollView({
  bottomOffset = KEYBOARD_GAP,
  keyboardShouldPersistTaps = 'handled',
  ...props
}) {
  return (
    <KeyboardAwareScrollView
      bottomOffset={bottomOffset}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      {...props}
    />
  );
}
