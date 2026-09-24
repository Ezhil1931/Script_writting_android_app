import { useLocalSearchParams } from 'expo-router';
import { SceneNavigator } from '../../components/SceneNavigator';

export default function RouterScene() {
  const { id } = useLocalSearchParams();
  return <SceneNavigator scriptId={id ? String(id) : undefined} />;
}