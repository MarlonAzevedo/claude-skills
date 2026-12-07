// Uma imagem colada, já convertida em PNG no cache.
export type Previa = { arquivo: string; largura: number; altura: number }

declare module 'claude-code' {
  interface PluginState {
    'previa-imagens': {
      previas: Record<string, Previa[]> // mensagens enviadas, pelo texto
      rascunho: Record<string, Previa> // imagens no campo de digitação, pelo número N de [Image #N]
    }
  }
}
