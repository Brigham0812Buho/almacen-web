import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useAuth } from '../auth/authContext'

interface Orden { id: number; numero: string; proveedor_razon_social: string; estado: string }
interface Linea { producto_ref: string; descripcion: string; cantidad: number; pendiente: number }
interface Detalle extends Orden {
  items: Linea[]
  recepciones: { id: number; numero: string; estado_almacen: string }[]
}
interface Proveedor { id: number; razon_social: string }
interface Producto { ref: string; nombre: string; activo: boolean }

export default function ComprasPage() {
  const { session, puede } = useAuth()
  const [ordenes, setOrdenes] = useState<Orden[]>([])
  const [detalle, setDetalle] = useState<Detalle>()
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [proveedor, setProveedor] = useState('')
  const [ruc, setRuc] = useState('')
  const [razon, setRazon] = useState('')
  const [producto, setProducto] = useState('')
  const [costos, setCostos] = useState<{recepcion:string; razon_social:string; costo_unitario:number}[]>([])
  const [cantidad, setCantidad] = useState('1')
  const [costo, setCosto] = useState('')
  const [entrega, setEntrega] = useState('')
  const [items, setItems] = useState<{producto_ref: string; cantidad: number; costo_unitario: string}[]>([])
  const [recibir, setRecibir] = useState<Record<string,string>>({})
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [filtro, setFiltro] = useState('')
  const api = useCallback(async <T,>(ruta: string, datos?: unknown): Promise<T> => {
    const respuesta = await fetch((import.meta.env.VITE_COMPRAS_URL || '/api-compras') + ruta, {
      method: datos === undefined ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + session?.token, 'Content-Type': 'application/json' },
      body: datos === undefined ? undefined : JSON.stringify(datos),
    })
    const valor = await respuesta.json().catch(() => null)
    if (!respuesta.ok || valor === null) throw new Error(valor?.detail?.message || 'Compras no respondió correctamente (' + respuesta.status + ')')
    return valor
  }, [session?.token])
  const cargar = useCallback(() => api<Orden[]>('/ordenes' + filtro).then(setOrdenes), [api, filtro])
  useEffect(() => { cargar().catch(e => setError(String(e))) }, [cargar])
  useEffect(() => {
    api<Proveedor[]>('/proveedores?solo_activos=true').then(setProveedores).catch(e => setError(String(e)))
    api<Producto[]>('/almacen/productos').then(setProductos).catch(e => setError(String(e)))
  }, [api])
  useEffect(() => {
    let vigente = true
    setCostos([])
    if (producto) api<typeof costos>('/reportes/historial-costos?limite=5&producto_ref=' + encodeURIComponent(producto))
      .then(filas => { if (vigente) setCostos(filas) })
      .catch(e => { if (vigente) setError(String(e)) })
    return () => { vigente = false }
  }, [api, producto])
  async function ejecutar(accion: () => Promise<void>) {
    setOcupado(true)
    setError('')
    try { await accion() } catch (e) { setError(String(e)) } finally { setOcupado(false) }
  }
  async function abrir(id: number) {
    setDetalle(await api<Detalle>('/ordenes/' + id))
    setRecibir({})
  }
  return <Stack spacing={3}>
    <Typography variant="h4">Compras</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {puede('compras.ordenes:crear') && <Paper sx={{p: 3}}><Stack spacing={2}>
      {puede('compras.proveedores:editar') && <details><summary>Registrar proveedor</summary><Stack spacing={1} sx={{mt:2}}>
        <TextField label="RUC" value={ruc} onChange={e => setRuc(e.target.value)}/>
        <TextField label="Razón social" value={razon} onChange={e => setRazon(e.target.value)}/>
        <Button disabled={ocupado || !/^\d{11}$/.test(ruc) || !razon.trim()} onClick={() => ejecutar(async () => {
          const p = await api<Proveedor>('/proveedores',{ruc,razon_social:razon.trim()})
          setProveedores(prev => [...prev,p]); setProveedor(String(p.id)); setRuc(''); setRazon('')
        })}>Guardar proveedor</Button>
      </Stack></details>}
      <Typography variant="h6">Nueva orden</Typography>
      <TextField select label="Proveedor" value={proveedor} onChange={e => setProveedor(e.target.value)}>
        {proveedores.map(p => <MenuItem key={p.id} value={String(p.id)}>{p.razon_social}</MenuItem>)}
      </TextField>
      <TextField label="Fecha de entrega" type="date" slotProps={{inputLabel:{shrink:true}}} value={entrega} onChange={e => setEntrega(e.target.value)}/>
      <Stack direction={{xs:'column',md:'row'}} spacing={1}>
        <TextField fullWidth select label="Producto" value={producto} onChange={e => setProducto(e.target.value)}>
          {productos.filter(p => p.activo).map(p => <MenuItem key={p.ref} value={p.ref}>{p.nombre} · {p.ref}</MenuItem>)}
        </TextField>
        <TextField label="Cantidad" type="number" value={cantidad} onChange={e => setCantidad(e.target.value)}/>
        <TextField label="Costo sin IGV (S/)" type="number" value={costo} onChange={e => setCosto(e.target.value)}/>
        <Button disabled={!producto || !Number.isInteger(+cantidad) || +cantidad <= 0 || !costo || +costo < 0 || items.some(i => i.producto_ref === producto)}
          onClick={() => setItems([...items,{producto_ref:producto,cantidad:+cantidad,costo_unitario:costo}])}>Agregar</Button>
      </Stack>
      {costos.length > 0 && <details><summary>Últimos costos recibidos</summary>
        {costos.map(c => <Typography key={c.recepcion}>{c.recepcion} · {c.razon_social} · S/ {c.costo_unitario}</Typography>)}</details>}
      {items.map(i => <div key={i.producto_ref}>{i.producto_ref} · {i.cantidad} × S/ {i.costo_unitario}
        <Button onClick={() => setItems(items.filter(x => x !== i))}>Quitar</Button></div>)}
      <Button variant="contained" disabled={ocupado || !proveedor || !items.length} onClick={() => ejecutar(async () => {
        const nueva = await api<Detalle>('/ordenes',{proveedor_id:+proveedor,fecha_entrega:entrega || null,items})
        setItems([]); setDetalle(nueva); setRecibir({}); await cargar()
      })}>Guardar borrador</Button>
    </Stack></Paper>}
    <Paper sx={{p:3}}><Stack spacing={1}>
      <Typography variant="h6">Órdenes de compra</Typography>
      <TextField select label="Mostrar" value={filtro} onChange={e => setFiltro(e.target.value)}>
        <MenuItem value="">Todas</MenuItem><MenuItem value="?solo_vencidas=true">Entregas vencidas</MenuItem>
      </TextField>
      {ordenes.length === 0 && <Typography>Sin órdenes para esta consulta.</Typography>}
      {ordenes.map(o => <Button sx={{justifyContent:'start'}} key={o.id} disabled={ocupado} onClick={() => ejecutar(() => abrir(o.id))}>
        {o.numero} · {o.proveedor_razon_social} · {o.estado}</Button>)}
    </Stack></Paper>
    {detalle && <Paper sx={{p:3}}><Stack spacing={2}>
      <Typography variant="h6">{detalle.numero} · {detalle.estado}</Typography>
      {detalle.items.map(i => <Stack key={i.producto_ref} spacing={1}>
        <Typography>{i.descripcion} · Pedido {i.cantidad} · Recibido {i.cantidad-i.pendiente} · Pendiente {i.pendiente}</Typography>
        {['ENVIADA','PARCIAL'].includes(detalle.estado) && i.pendiente > 0 && puede('compras.recepciones:registrar') &&
          <TextField label={'Recibir ' + i.producto_ref} type="number" value={recibir[i.producto_ref] || ''} onChange={e => setRecibir({...recibir,[i.producto_ref]:e.target.value})}/>}
      </Stack>)}
      {detalle.estado === 'BORRADOR' && puede('compras.ordenes:aprobar') && <Button disabled={ocupado} onClick={() => ejecutar(async () => {
        await api('/ordenes/' + detalle.id + '/aprobar',{}); await abrir(detalle.id); await cargar()
      })}>Aprobar orden</Button>}
      {['ENVIADA','PARCIAL'].includes(detalle.estado) && puede('compras.recepciones:registrar') && <Button variant="contained" disabled={ocupado || !Object.values(recibir).some(v => +v > 0) || detalle.items.some(i => {
        const n = +(recibir[i.producto_ref] || 0); return !Number.isInteger(n) || n < 0 || n > i.pendiente
      })} onClick={() => ejecutar(async () => {
        await api('/recepciones',{orden_id:detalle.id,items:Object.entries(recibir).filter(([,v]) => +v > 0).map(([producto_ref,v]) => ({producto_ref,cantidad:+v}))})
        await abrir(detalle.id); await cargar()
      })}>Registrar recepción</Button>}
      {detalle.recepciones.map(r => <Typography key={r.id}>{r.numero} · Almacén {r.estado_almacen}
        {['PENDIENTE','RECHAZADA'].includes(r.estado_almacen) && puede('compras.recepciones:registrar') && <Button disabled={ocupado} onClick={() => ejecutar(async () => {
          await api('/recepciones/' + r.id + '/registrar-almacen',{}); await abrir(detalle.id)
        })}>Reintentar entrada</Button>}</Typography>)}
    </Stack></Paper>}
  </Stack>
}
