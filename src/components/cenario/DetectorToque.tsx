import React, { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber/native';
import * as THREE from 'three';
import { Toque } from '@/hooks/useControleCamera';

interface DetectorToqueProps {
  toque: Toque;
  onLivroTocado: (livroId: string) => void;
}

export function DetectorToque({ toque, onLivroTocado }: DetectorToqueProps) {
  const { camera, scene, size } = useThree();
  const raycaster = useRef(new THREE.Raycaster());
  const ultimaVersaoProcessada = useRef(0);

  useEffect(() => {
    if (toque.versao === 0 || toque.versao === ultimaVersaoProcessada.current) {
      return;
    }
    ultimaVersaoProcessada.current = toque.versao;

    const coordenadasNormalizadas = new THREE.Vector2(
      (toque.x / size.width) * 2 - 1,
      -(toque.y / size.height) * 2 + 1
    );

    raycaster.current.setFromCamera(coordenadasNormalizadas, camera);
    const intersecoes = raycaster.current.intersectObjects(scene.children, true);

    for (const intersecao of intersecoes) {
      let objeto: THREE.Object3D | null = intersecao.object;
      while (objeto) {
        if (objeto.userData?.livroId) {
          onLivroTocado(objeto.userData.livroId as string);
          return;
        }
        objeto = objeto.parent;
      }
    }
  }, [toque]);

  return null;
}