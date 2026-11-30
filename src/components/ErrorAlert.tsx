import { Alert, AlertTitle, Button, Typography } from '@mui/material'
import { ApiError, errorMessage, errorTitle } from '../api/http'

/** Muestra un error del backend ({"detail":{"code","message"}}) de forma legible. */
export function ErrorAlert({ error, onRetry, onClose }: { error: unknown; onRetry?: () => void; onClose?: () => void }) {
  if (!error) return null
  const fields = error instanceof ApiError ? error.fieldErrors : []
  return (
    <Alert
      severity="error"
      onClose={onClose}
      action={onRetry ? <Button color="inherit" size="small" onClick={onRetry}>Reintentar</Button> : undefined}
      sx={{ mb: 2 }}
    >
      <AlertTitle>{errorTitle(error)}</AlertTitle>
      {fields.length > 1 ? (
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {fields.map((f) => (
            <li key={`${f.field}-${f.message}`}><strong>{f.field}</strong>: {f.message}</li>
          ))}
        </ul>
      ) : (
        errorMessage(error)
      )}
      {error instanceof ApiError && error.code && !error.code.startsWith('HTTP_') && (
        <Typography component="span" variant="caption" sx={{ display: 'block', opacity: 0.7, mt: 0.5 }}>
          Código: {error.code}
        </Typography>
      )}
    </Alert>
  )
}
