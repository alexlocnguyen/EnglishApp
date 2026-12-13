import { act } from 'react';
import { Text } from 'react-native';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { SpeakingButton } from './SpeakingButton';

test('labels the speaking action and reveals its tooltip only during interaction', async () => {
  const press = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<SpeakingButton label="Microphone" tooltip onPress={press}><Text>Mic</Text></SpeakingButton>);
  });
  try {
    const button = tree.root.findAll(node => node.props.accessibilityLabel === 'Microphone' && typeof node.props.onPress === 'function')[0];
    const tooltips = () => tree.root.findAll(node => typeof node.type === 'string' && node.props.children === 'Microphone');
    expect(button.props.accessibilityRole).toBe('button');
    expect(button.props.accessibilityLabel).toBe('Microphone');
    expect(tooltips()).toHaveLength(0);
    await act(async () => button.props.onFocus());
    expect(tooltips()).toHaveLength(1);
    await act(async () => button.props.onBlur());
    expect(tooltips()).toHaveLength(0);
    await act(async () => button.props.onPress());
    expect(press).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree.unmount());
  }
});
