/** Cálculo unitario en céntimos, con redondeo por impuesto como en Facturación. */
const BASE_MAXIMA = 9_999_999_999
const ESCALA_TASA = 10_000

export function aCentimos(texto: string): number | null {
  const valor = texto.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(valor)) return null
  const [entero, decimales = ''] = valor.split('.')
  const centimos = Number(entero) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2))
    + (Number(decimales[2] ?? 0) >= 5 ? 1 : 0)
  return Number.isSafeInteger(centimos) ? centimos : null
}

export function desdeCentimos(centimos: number): string {
  return (centimos / 100).toFixed(2)
}

type Impuestos = { igv: number; isc: number; icbper: number }

export function desglosarPrecio(base: number, tasas: Impuestos) {
  const igv = Math.floor((base * tasas.igv + ESCALA_TASA / 2) / ESCALA_TASA)
  const isc = Math.floor((base * tasas.isc + ESCALA_TASA / 2) / ESCALA_TASA)
  return { base, igv, isc, icbper: tasas.icbper, total: base + igv + isc + tasas.icbper }
}

export function precioDesdeTotal(total: number, tasas: Impuestos) {
  let menor = 0
  let mayor = BASE_MAXIMA
  while (menor < mayor) {
    const medio = Math.floor((menor + mayor) / 2)
    if (desglosarPrecio(medio, tasas).total < total) menor = medio + 1
    else mayor = medio
  }
  const superior = desglosarPrecio(menor, tasas)
  if (menor === 0 || superior.total === total) return superior
  const inferior = desglosarPrecio(menor - 1, tasas)
  return Math.abs(total - inferior.total) <= Math.abs(total - superior.total) ? inferior : superior
}
