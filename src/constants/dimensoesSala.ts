// Dimensões da sala (em unidades do Three.js, ~1 unidade = 1 metro)

export const DIMENSOES_SALA = {
  largura: 6,
  altura: 3.5,
  profundidade: 6,
};

export const POSICAO_CAMERA: [number, number, number] = [-1.6, 2.8, 1.8];

export const ROTACAO_BASE_CAMERA = {
  yaw: 0.5,     // gira para a direita, em direção ao centro da sala
  pitch: -0.25, // inclina para baixo, já que a câmera está mais alta
};

// Limites de rotação da câmera (em radianos)
export const LIMITES_CAMERA = {
  // Yaw (olhar pros lados) — limita pra não conseguir ver a parede de trás
  yawMin: -Math.PI / 2.3,
  yawMax: Math.PI / 2.3,
  // Pitch (olhar pra cima/baixo) — limita pra não virar de cabeça pra baixo
  pitchMin: -Math.PI / 4,
  pitchMax: Math.PI / 4,
};

// Posição/rotação do livro quando selecionado, em coordenadas LOCAIS
// dentro do grupo da estante (que já está deslocado em z: -2.6)
export const POSICAO_DESTAQUE_LIVRO: [number, number, number] = [0, 0.5, 2.6];
export const ROTACAO_DESTAQUE_LIVRO = -Math.PI / 2;