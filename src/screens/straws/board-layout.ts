/** 48 dp de objetivo táctil más 8 dp de separación con el vecino. */
export const minPitch = 56;
/** Alto mínimo de una fila: lo que asoma la pajita más el vaso que la tapa. */
export const minRowHeight = 60;
const maxPitch = 88;
const maxRowHeight = 190;

export interface BoardLayout {
  /** Índices de las pajitas de cada fila, de arriba abajo. */
  readonly rows: readonly (readonly number[])[];
  readonly pitch: number;
  readonly rowHeight: number;
  /** No caben a lo ancho con objetivos de 48 dp: el tablero se desplaza en horizontal. */
  readonly scrolls: boolean;
}

/**
 * Usa las filas justas para que cada pajita sea lo más grande posible. Si ni así caben, llena el
 * alto y desborda en horizontal: sacar una pajita es un gesto vertical y no compite con ese
 * desplazamiento.
 */
export function layOutBoard(count: number, width: number, height: number): BoardLayout {
  const maxRows = Math.max(1, Math.floor(height / minRowHeight));
  const columnsThatFit = Math.max(1, Math.floor(width / minPitch));
  const rowsNeeded = Math.ceil(count / columnsThatFit);
  const scrolls = rowsNeeded > maxRows;
  const rowCount = Math.min(rowsNeeded, maxRows);
  const columns = Math.ceil(count / rowCount);

  const pitch = scrolls
    ? // Deja media pajita a la vista en el borde: se entiende que hay más.
      Math.max(minPitch, width / (columnsThatFit - 0.5))
    : Math.min(maxPitch, width / columns);

  let next = 0;
  const rows = Array.from({ length: rowCount }, (_, row) => {
    const length = Math.ceil((count - next) / (rowCount - row));
    const indexes = Array.from({ length }, (__, i) => next + i);
    next += length;
    return indexes;
  });
  return { rows, pitch, rowHeight: Math.min(maxRowHeight, height / rowCount), scrolls };
}

/** Medidas de una pajita y del vaso que la tapa, en función del alto de la fila. */
export function measureStraw(index: number, rowHeight: number, pitch: number) {
  const cup = rowHeight * 0.58;
  // Asoman un poco desiguales, como un manojo. Depende solo de la posición: no da pistas.
  const unevenness = ((index * 7) % 5) * 0.04;
  const peek = (rowHeight - cup - 4) * (1 - unevenness);
  const longLength = peek + cup - 4;
  const drawThreshold = Math.min(28, cup * 0.35);
  // Con el tirón que la saca, su extremo aún no asoma: todas parecen iguales hasta entonces.
  const shortLength = peek + drawThreshold + 4;
  return {
    cup,
    peek,
    longLength,
    shortLength,
    drawThreshold,
    width: Math.min(22, pitch * 0.28),
    /** Subida con la que una larga queda entera fuera del vaso. */
    lift: cup + 8,
    /** Vuelta al vaso, la corta se hunde pero deja ver la punta. */
    shortSink: Math.min(longLength - shortLength, peek - 10),
  };
}
