/**
 * Jest usa este módulo en lugar de react-native-mmkv, cuyo índice carga Nitro al
 * importarse. Es el doble en memoria que publica la propia librería.
 */
export { createMockMMKV as createMMKV } from 'react-native-mmkv/lib/createMMKV/createMockMMKV';
