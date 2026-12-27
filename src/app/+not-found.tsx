import { router } from 'expo-router';

import { Button } from '@/components/button';
import { DeadEnd } from '@/components/dead-end';

export default function NotFoundRoute() {
  return (
    <DeadEnd title="Aquí no hay juego" message="Ese enlace no lleva a ningún modo de Zaska.">
      <Button label="Ir al inicio" onPress={() => router.dismissTo('/')} />
    </DeadEnd>
  );
}
