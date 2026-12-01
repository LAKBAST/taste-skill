# LAKBAST · Modo cliente

Este fork adapta Taste Skill a webs de clientes con una identidad o datos ya definidos. Conserva los cambios cerca de los scripts y las instrucciones originales para facilitar la integración de upstream.

Prepara el [brief mínimo](#brief-mínimo) al iniciar una web en modo cliente.

## Qué cambia

- Los datos del brief se publican completos. El gate guarda `--address-allow` y pasa la lista al checker en cada ronda.
- El gate limita las rápidas a 5 ejecuciones o 10 minutos desde la primera por build. Al agotarse el presupuesto, toca la ronda completa.
- Las decisiones de cliente se respetan y se marcan como `client` en la línea 2 del plan. El sorteo habitual cubre los huecos.
- `start.mjs brand` admite familias de Google Fonts del cliente. `start.mjs css` admite las mismas opciones para combinarlas con una paleta sorteada.
- `.taste-skill/client.json` registra los IDs de los momentos fijados por el cliente para que los checkers los reconozcan.

## Brief mínimo

Completa siempre `Kind` y `Trade` con los valores que debe usar la build. Anota los datos
del cliente tal como deben publicarse y marca los que falten como «no facilitado».

```text
Cliente / nombre comercial:
Kind (software, gaming, tech, product, service o place):
Trade (p. ej., garage, barber o bakery):
Qué ofrece y a quién:
Acción principal y destino (enlace o contacto):
Dirección completa, teléfono, correo y horario:
Servicios, precios y demás datos confirmados:
Logo, fotos y otros archivos del cliente:
Decisiones de diseño fijadas por el cliente:
```

## Actualizar desde upstream

Desde la rama del fork que quieras actualizar, con el remoto `upstream` apuntando a `Leonxlnx/taste-skill`:

```bash
git fetch upstream && git merge upstream/main
```

## Ejemplo

> Taller Mirlo. Kind `service`, trade `bike`, acción principal «Reservar una reparación». Dirección ficticia
> de ejemplo «Calle del Mirlo 42, 28013 Madrid», teléfono de ejemplo «+1 202 555 0142».
> Fondo `#f8f2e8`, tinta `#221f1b`, acento `#9c392d`. Titulares en Playfair Display 600,
> texto en Source Sans 3. Héroe split, nav `nav-split`, logo `mirlo.svg`, botones `pill`,
> radio `round` y momento `counter-rolls` para mostrar 12 años en el barrio y 3 puestos
> de reparación. El resto queda abierto.

Ejecuta los comandos desde el proyecto que contiene la web. Sustituye `SKILL` por la ruta de la skill.

```bash
node "$SKILL/scripts/gate.mjs" --start index.html --kind service --category "reparación de bicicletas" --primary "Reservar una reparación" --address-allow "Calle del Mirlo 42, 28013 Madrid|+1 202 555 0142"
node "$SKILL/scripts/start.mjs" brand --page service --bg "#f8f2e8" --ink "#221f1b" --accent "#9c392d" --display "Playfair Display" --text "Source Sans 3" --display-weight 600 --radius round
```

Publica la dirección y el teléfono como figuran en el brief y enlaza el teléfono con
`href="tel:+12025550142"`. Copia el enlace de Google Fonts y el bloque `:root` que imprime
`brand`. Si ya hay una build abierta, una ronda manual con `--address-allow` sustituye la lista.

En la línea 2 del plan, marca con `client` el kind, los colores, la tipografía, el héroe, la
nav, el logo, los botones, el radio y el momento. Sortea el footer, el cierre y el ritmo con las
listas de `service`. Si hace falta un segundo momento, usa `moments.mjs pick --count 1` con
`--exclude counter-rolls` y los filtros habituales.

En la carpeta del proyecto crea `.taste-skill/client.json` con los momentos fijados:

```json
{
  "moments": ["counter-rolls"]
}
```

`moments` es un array de IDs que coinciden con `data-moment`. Las demás elecciones se
registran en el plan. Si un momento es propio, añade `assets/moments/<id>/moment.js` y
`moment.css` al proyecto siguiendo el contrato del loader. Sigue pasando los checks de
montaje, movimiento y efectos de la skill.
