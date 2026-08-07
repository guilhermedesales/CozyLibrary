import { useEffect, useState } from 'react';
import * as THREE from 'three';

export function useCapaTextura(uri: string | null) {
  const [textura, setTextura] = useState<THREE.Texture | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!uri) return;

    let cancelado = false;
    const loader = new THREE.TextureLoader();

    loader.load(
      uri,
      (texturaCarregada) => {
        if (cancelado) return;
        texturaCarregada.colorSpace = THREE.SRGBColorSpace;
        setTextura(texturaCarregada);
      },
      undefined,
      (erroCarregamento) => {
        if (cancelado) return;
        console.warn('Falha ao carregar capa do livro:', uri, erroCarregamento);
        setErro('Não foi possível carregar a capa');
      }
    );

    return () => {
      cancelado = true;
    };
  }, [uri]);

  return { textura, erro };
}