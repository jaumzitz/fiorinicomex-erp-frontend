import { useCallback, useRef, useState, type RefObject } from 'react'

/**
 * `useState` com um ref sempre em dia. As escritas na API rodam em fila e
 * precisam ler o que o servidor acabou de devolver, antes mesmo do re-render.
 */
export function useEstadoAtual<T>(
  inicial: T,
): [T, RefObject<T>, (mudar: (atual: T) => T) => void] {
  const [estado, setEstado] = useState(inicial)
  const ref = useRef(inicial)
  const atualizar = useCallback((mudar: (atual: T) => T) => {
    ref.current = mudar(ref.current)
    setEstado(ref.current)
  }, [])
  return [estado, ref, atualizar]
}
