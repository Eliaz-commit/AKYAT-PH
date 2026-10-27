import { Alert, Platform } from 'react-native';

/**
 * Asks the user to confirm an action, destructive unless `destructive` is false. Resolves
 * true if they agree.
 */
export function confirm(
  title: string,
  message: string,
  action: string,
  { cancel = 'Keep it', destructive = true }: { cancel?: string; destructive?: boolean } = {},
): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(
      title,
      message,
      [
        { text: cancel, style: 'cancel', onPress: () => resolve(false) },
        {
          text: action,
          style: destructive ? 'destructive' : 'default',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
