import type { SelectionOutcome } from '@/core/selection';
import { modes } from '@/modes';
import { teamIdentities } from '@/theme/colors';

/** El número que cada dedo lleva junto a su anillo. */
export function fingerLabel(slot: number): string {
  return String(slot + 1);
}

export function missingFingersMessage(missing: number): string {
  return missing === 1 ? 'Falta 1 dedo' : `Faltan ${missing} dedos`;
}

/** Sin asegurar la causa: puede ser el límite del móvil o un gesto del sistema. */
export const crowdedMessage = `El móvil ha soltado los dedos. Si son muchos, prueba ${modes.straws.title}.`;

/** Lo que oye quien no ve la pantalla. */
export function describeOutcome(outcome: SelectionOutcome<number>): string {
  switch (outcome.kind) {
    case 'winner':
      return `Gana el dedo ${fingerLabel(outcome.winner)}.`;
    case 'teams':
      return outcome.teams
        .map((team, index) => {
          const members = [...team].sort((a, b) => a - b).map(fingerLabel);
          const noun = members.length === 1 ? 'dedo' : 'dedos';
          return `Equipo ${teamIdentities[index]?.label}: ${noun} ${members.join(', ')}.`;
        })
        .join(' ');
    case 'order':
      return `Orden de los dedos: ${outcome.order.map(fingerLabel).join(', ')}.`;
  }
}
