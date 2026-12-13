import './pixel-icon.css'

import { forwardRef } from 'react'
import type * as React from 'react'

import { PIXEL_ICONS, type PixelIconName } from '@/lib/pixel-icon-registry'
import { KEEP_CLASSIC, RTL_MIRRORED, TABLER_PIXEL, type TablerAlias } from '@/lib/pixel-icons'

export interface PixelIconProps extends React.SVGProps<SVGSVGElement> {
  name: PixelIconName
}

/** Shared Lucide glyph, with filled variants for selected and stop controls. */
export function PixelIcon({ name, ...props }: PixelIconProps) {
  const Glyph = PIXEL_ICONS[name]

  return (
    <Glyph
      aria-hidden="true"
      data-icon-set="lucide"
      fill={name.endsWith('-filled') || name === 'stop-solid' ? 'currentColor' : 'none'}
      data-pixel-icon={name}
      data-rtl-mirror={RTL_MIRRORED.has(name) ? '' : undefined}
      focusable="false"
      {...props}
    />
  )
}

/** The props a classic icon component (Tabler, lucide) shares with the pixel glyph. */
interface ClassicIconProps extends Omit<React.SVGProps<SVGSVGElement>, 'ref' | 'stroke'> {
  size?: number | string
  stroke?: number | string
  title?: string
}

type ClassicIcon<P> = React.ForwardRefExoticComponent<P & React.RefAttributes<SVGSVGElement>>

/** Preserve the existing component API, including refs, Tabler stroke widths and size. */
export function shellIcon<P extends ClassicIconProps>(classic: ClassicIcon<P>, alias: TablerAlias): ClassicIcon<P> {
  const mapped = TABLER_PIXEL[alias]

  if (mapped === KEEP_CLASSIC) {
    return classic
  }

  const ShellIcon = forwardRef<SVGSVGElement, ClassicIconProps>(function ShellIcon(props, ref) {
    const { color, size = 24, stroke, style, title, ...rest } = props

    return (
      <PixelIcon
        aria-label={title}
        aria-hidden={title ? undefined : true}
        height={size}
        strokeWidth={stroke ?? 2}
        ref={ref}
        width={size}
        {...rest}
        name={mapped}
        style={color === undefined ? style : { color, ...style }}
      />
    )
  })

  ShellIcon.displayName = `ShellIcon(${alias})`

  return ShellIcon as ClassicIcon<P>
}
