import * as THREE from 'three';

// Lets a new print spread over the bag from the side facing the viewer.
export function addReveal(material) {
  const uniforms = {
    oldMap: { value: null },
    oldPlace: { value: new THREE.Matrix3() },
    oldTint: { value: new THREE.Color(1, 1, 1) },
    spreadFrom: { value: new THREE.Vector3() },
    spread: { value: 1000 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying vec2 vPlainUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;\nvPlainUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vSpot;
        varying vec2 vPlainUv;
        uniform sampler2D oldMap;
        uniform mat3 oldPlace;
        uniform vec3 oldTint;
        uniform vec3 spreadFrom;
        uniform float spread;`,
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 print = texture2D( map, vMapUv );
          if ( spread < 999.0 ) {
            vec4 old = texture2D( oldMap, ( oldPlace * vec3( vPlainUv, 1.0 ) ).xy );
            old.rgb *= oldTint / max( diffuse, vec3( 0.001 ) );
            float ripple = sin( vSpot.x * 0.7 + vSpot.y * 0.4 ) + sin( vSpot.y * 0.9 - vSpot.x * 0.3 + 2.0 );
            float away = distance( vSpot, spreadFrom ) + ripple * 0.9;
            print = mix( print, old, smoothstep( spread - 2.5, spread, away ) );
          }
          diffuseColor *= print;
        #endif`,
      );
  };
  return uniforms;
}
