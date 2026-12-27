const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'expo.android.cmakeObjectPathMax';

/**
 * Expo sube CMAKE_OBJECT_PATH_MAX a 1024, pero el Ninja que acompaña a CMake 3.22 falla en
 * Windows a partir de 260 caracteres. Con 0, CMake usa su límite por plataforma y acorta con
 * un hash las rutas que no caben.
 */
module.exports = function withCmakeDefaultObjectPathMax(config) {
  return withGradleProperties(config, (gradle) => {
    gradle.modResults = gradle.modResults.filter(
      (item) => item.type !== 'property' || item.key !== KEY,
    );
    gradle.modResults.push({ type: 'property', key: KEY, value: '0' });
    return gradle;
  });
};
