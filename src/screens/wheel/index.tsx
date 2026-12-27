import { useKeepAwake } from 'expo-keep-awake';

import { useWheelLists } from '@/services/wheel-lists';

import { WheelGame } from './wheel-game';

export function WheelScreen() {
  useKeepAwake();
  const { selected } = useWheelLists();
  // Cambiar de lista, o editar sus opciones, empieza una partida nueva.
  return <WheelGame key={[selected.id, ...selected.options].join('\n')} list={selected} />;
}
