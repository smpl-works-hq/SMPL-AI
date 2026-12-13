import type { Icon } from '@tabler/icons-react'
import type * as React from 'react'

import { pixelForCodicon } from '@/lib/pixel-icons'
import { cn } from '@/lib/utils'

import { PixelIcon } from './pixel-icon'

export interface CodiconProps extends React.HTMLAttributes<HTMLElement> {
  name: string
  size?: number | string
  spinning?: boolean
}

/** Keep codicon classes for sizing and animation. Language marks can use their original font glyph. */
export function Codicon({ className, name, size, spinning, style, ...props }: CodiconProps) {
  const pixel = pixelForCodicon(name)
  const classes = cn('codicon', `codicon-${name}`, spinning && 'codicon-modifier-spin', className)
  const sized = { ...(size != null && size !== '' ? { fontSize: size } : {}), ...style }

  if (pixel) {
    return (
      <PixelIcon
        height="1em"
        width="1em"
        {...(props as React.SVGAttributes<SVGSVGElement>)}
        className={classes}
        name={pixel}
        style={sized}
      />
    )
  }

  return <i aria-hidden="true" className={classes} style={sized} {...props} />
}

/** Wrap a codicon as a Tabler-shaped icon for nav rows that expect `IconComponent`. */
export function codiconIcon(name: string): Icon {
  function CodiconIcon({ className }: { className?: string }) {
    return <Codicon aria-hidden className={cn('leading-none', className)} name={name} size="1em" />
  }

  CodiconIcon.displayName = `Codicon(${name})`

  return CodiconIcon as Icon
}
