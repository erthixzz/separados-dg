# Separados e Inventario · Dulce Guadalupe (sistema temporal)

Sistema en tiempo real para 5 asesores, 2 administradores y 1 separador.
SvelteKit + SQLite. No depende de ninguna base de datos externa.

## Qué trae

- **Tres inventarios sincronizados**: disponible, separados y unificado, cargados desde los tres archivos de `seed/`.
- **Pedidos sin sobreventa**: el inventario se descuenta en una sola transacción, todo o nada. Si dos asesores piden lo mismo a la vez, solo se aprueba lo que alcanza y el otro recibe el detalle exacto de lo que falta.
- **Sin duplicados**: un doble clic o un reintento por mala señal no crea el pedido dos veces.
- **Tiempo real**: existencias, pedidos, cola del separador y actividad se actualizan solos en todas las pantallas.
- **Roles**: administrador, asesor y separador, cada uno con sus permisos.
- **Respaldo**: copia automática cada 6 horas y descarga manual desde Ajustes.

## Usuarios iniciales

Están en `seed/usuarios.json`. Puedes cambiar nombres y claves **antes del primer arranque**; después se administran desde *Ajustes → Usuarios*.

| Usuario | Rol |
|---|---|
| admin1, admin2 | Administrador |
| asesor1 … asesor5 | Asesor |
| separador | Separador |

## Probar en tu computador

Requiere Node 20 o superior.

```bash
npm install
npm run build
npm start          # abre http://localhost:3000
```

La base se crea sola en `./data/separados.db` la primera vez, con los inventarios de `seed/`.

## Subirlo a Railway (recomendado)

1. Sube esta carpeta a un repositorio privado de GitHub.
2. En railway.com: **New Project → Deploy from GitHub repo**. Railway detecta el `Dockerfile`.
3. En el servicio: **Volumes → Add Volume**, ruta de montaje `/data`. Sin este paso los datos se pierden en cada despliegue.
4. **Settings → Networking → Generate Domain**.
5. Entra con `admin1`, cambia las claves y descarga un respaldo al final de cada día.

Debe correr **una sola instancia** (así viene configurado en `railway.json`): el tiempo real y la base viven en ese proceso.

### Otro hosting

Sirve cualquiera que corra Docker con disco persistente (Render con *Disk*, Fly.io con *Volume*, un VPS):

```bash
docker build -t separados-dg .
docker run -d -p 3000:3000 -v separados_data:/data separados-dg
```

No sirven Vercel, Netlify ni Heroku sin disco: borran el archivo de la base.

## Variables

| Variable | Para qué | Por defecto |
|---|---|---|
| `DATA_DIR` | Carpeta de la base y los respaldos | `./data` (`/data` en Docker) |
| `PORT` | Puerto | `3000` |
| `ORIGIN` | URL pública, solo si corres `node build` sin Docker detrás de un dominio | — |

## Notas sobre los datos importados

- **Disponible**: 835 filas, 2.614 unidades, con precios.
- **Separados**: 276 pedidos abiertos con su número original, 982 unidades. El archivo no trae cliente, precio ni fecha límite, así que quedan como «cliente por asignar», sin valor y sin vencimiento. Se completan desde *Editar datos* en cada pedido.
- **Unificado**: se usa como catálogo de referencias (2.389), incluidas las que están en cero.
- Los pedidos nuevos continúan la numeración desde el 116731.
- Clientes y usuarios no venían en los archivos: se registran de nuevo.

## Volver a cargar desde cero

Detén el servidor, borra `data/separados.db*` y arranca de nuevo: se vuelve a importar `seed/`.
