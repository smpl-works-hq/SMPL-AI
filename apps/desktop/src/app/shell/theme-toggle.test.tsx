import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { en } from '@/i18n/en'
import { ThemeProvider } from '@/themes/context'

import { ThemeToggle } from './theme-toggle'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

it('switches the rendered theme and persists the new appearance across remounts', () => {
  const mount = () =>
    render(
      <ThemeProvider>
        <ThemeToggle className="portal-chrome-button" />
      </ThemeProvider>
    )
  const first = mount()
  const root = window.document.documentElement
  const wasDark = root.classList.contains('dark')
  const name = en.settings.modeOptions[wasDark ? 'light' : 'dark'].label
  const button = screen.getByRole('button')
  expect(button.getAttribute('aria-label')).toContain(name)
  fireEvent.click(button)
  expect(root.classList.contains('dark')).toBe(!wasDark)
  expect(root.style.getPropertyValue('--theme-background-seed')).toBe(wasDark ? '#f8f5ee' : '#181817')
  first.unmount()
  mount()
  expect(root.classList.contains('dark')).toBe(!wasDark)
  fireEvent.click(screen.getByRole('button'))
  expect(root.classList.contains('dark')).toBe(wasDark)
})
