import { useLocalSearchParams } from 'expo-router';

import { WheelListEditorScreen } from '@/screens/wheel/list-editor-screen';

/** El id "new" crea una lista. */
export default function WheelListEditorRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WheelListEditorScreen listId={id === 'new' ? undefined : id} />;
}
