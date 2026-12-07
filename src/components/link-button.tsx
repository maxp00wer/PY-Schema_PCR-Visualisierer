import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * A Verweis as button: mono text, dotted underline (solid on hover), focus ring. Shared by the PCR-Ansicht and the
 * Fundstellenlisten; `className` adds colour, weight or size.
 */
export function LinkButton({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn(
        'rounded-sm font-mono underline decoration-dotted underline-offset-2 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      {...props}
    />
  )
}
