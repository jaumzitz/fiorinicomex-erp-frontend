export function MensagemErro({ children }: { children: string | null }) {
  if (!children) return null
  return (
    <p role="alert" className="text-destructive text-sm">
      {children}
    </p>
  )
}
