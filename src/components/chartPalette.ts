import { useColorScheme } from '@mui/material/styles'

/**
 * Paleta categórica validada (orden fijo, nunca cíclico) con un paso propio
 * para el modo oscuro. Más de 5 categorías se agrupan en "Otros".
 */
const LIGHT = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4']
const DARK = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181']
export const OTHER = { light: '#8a8984', dark: '#7d7c76' }

export function useChartPalette() {
  const { mode, systemMode } = useColorScheme()
  const dark = (mode === 'system' ? systemMode : mode) === 'dark'
  return { series: dark ? DARK : LIGHT, other: dark ? OTHER.dark : OTHER.light, dark }
}
