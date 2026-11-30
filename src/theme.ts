import { createTheme } from '@mui/material/styles'

/** Tema con esquema claro y oscuro (variables CSS, cambia con la clase de <html>). */
export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#0f6b5c' },
        secondary: { main: '#7a4fd6' },
        background: { default: '#f4f6f8', paper: '#ffffff' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#4fc3a9' },
        secondary: { main: '#b39cf0' },
        background: { default: '#0f1417', paper: '#171e22' },
      },
    },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Roboto, system-ui, sans-serif',
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
  },
  components: {
    MuiCard: { defaultProps: { variant: 'outlined' } },
    MuiPaper: { styleOverrides: { outlined: { borderRadius: 12 } } },
    MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
  },
})
