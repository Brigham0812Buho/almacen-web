import { Box, CircularProgress } from '@mui/material'

export function PageLoader() {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}>
      <CircularProgress />
    </Box>
  )
}
