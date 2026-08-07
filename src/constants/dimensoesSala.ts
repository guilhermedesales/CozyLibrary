export const DIMENSOES_SALA = {
  largura: 6,
  altura: 3.5,
  profundidade: 6,
};

export const POSICAO_CAMERA: [number, number, number] = [-1.6, 1.8, 1.8];

// Calculado apontando da câmera para o centro da estante (0, 1, -2.6)
export const ROTACAO_BASE_CAMERA = {
  yaw: 0.349,   // ~20°, calculado para olhar direto para a estante
  pitch: -0.17, // leve inclinação para baixo, já que a câmera está mais alta
};

export const LIMITES_CAMERA = {
  yawMin: ROTACAO_BASE_CAMERA.yaw - Math.PI / 2.3,
  yawMax: ROTACAO_BASE_CAMERA.yaw + Math.PI / 2.3,
  pitchMin: ROTACAO_BASE_CAMERA.pitch - Math.PI / 4,
  pitchMax: ROTACAO_BASE_CAMERA.pitch + Math.PI / 4,
};

// Distância na frente da câmera onde o livro selecionado deve aparecer
export const DISTANCIA_DESTAQUE_LIVRO = 0.9;