# Vitrina y carta artesanal

Demo administrativa para una heladería artesanal. Permite consultar la carta y el estado de la vitrina, administrar productos, revisar propuestas y consultar el historial de cambios. Es una aplicación de demostración que funciona en el navegador; no se conecta a un servidor.

## Requisitos y ejecución

Necesitás Node.js y npm instalados. Desde la raíz del proyecto:

```bash
npm install
npm run dev
```

Vite muestra la dirección local para abrir en el navegador. Para generar y previsualizar la versión de producción:

```bash
npm run build
npm run preview
```

Para ejecutar las pruebas:

```bash
npm test
```

La suite observada ejecuta 25 pruebas: **25 aprobadas, 0 fallidas**. Cubre el dominio, los comandos, las propuestas, la conciliación, la migración y la persistencia local.

## Estructura del proyecto

```text
.
├── index.html                 # Documento HTML de entrada
├── src/
│   ├── main.jsx               # Montaje de React
│   ├── App.jsx                # Acceso demo, navegación y coordinación de acciones
│   ├── domain.js              # Modelo, validaciones, comandos y perfiles
│   ├── demoSeed.js            # Datos iniciales y movimientos sintéticos
│   ├── persistence.js         # Lectura, migración y guardado en localStorage
│   ├── styles.css             # Estilos de la aplicación
│   └── components/            # Vistas y componentes de interfaz
├── tests/
│   ├── domain.test.js         # Pruebas del modelo y reglas de negocio
│   └── persistence.test.js    # Pruebas de carga y persistencia
├── package.json               # Comandos y dependencias
└── dist/                      # Salida generada por npm run build
```

## Pantallas

Después de ingresar con la clave demo, la navegación ofrece:

- **Carta:** catálogo por familia, búsqueda y filtros por familia y estado. Operación puede abrir la edición de un producto.
- **Vitrina:** productos agrupados por familia, cantidades disponibles y alertas cuando quedan menos de tres sabores de una familia. Operación puede cambiar los estados de vitrina.
- **Gestión:** altas y ediciones de productos, historial filtrable por producto y fechas, propuestas, conciliación, exportación CSV/JSON, restauración de copias JSON y restauración de datos de prueba.

Los perfiles seleccionables son **Operación**, **Revisor** y **Auditor**. Operación administra productos y crea propuestas; Revisor decide propuestas; Auditor consulta. Son perfiles locales para recorrer los flujos de la demo, no permisos seguros.

## Funcionalidades simuladas y límites

- **Acceso y perfiles:** la clave predeterminada es `gelateria-marco` y se define en `src/domain.js` (`ACCESS_KEY`). La comprobación y los perfiles se ejecutan localmente. No hay autenticación real, sesiones seguras ni autorización en servidor.
- **Persistencia:** los datos se guardan en `localStorage` del navegador actual. No hay servidor ni sincronización entre dispositivos o navegadores.
- **Correos, pagos y WhatsApp:** no están integrados ni se envían mensajes o pagos. La aplicación tampoco realiza otras comunicaciones externas.
- **Exportaciones y copias:** CSV y JSON se generan como descargas locales del navegador; no se envían a ningún servicio.
- **Propuestas e historial:** son flujos locales de demostración. Las operaciones se validan y registran en la copia del navegador, pero no se comunican con un sistema externo.

La clave de acceso puede cambiarse editando `ACCESS_KEY` en `src/domain.js`. Al estar incluida en el código de la aplicación, no protege información real.

## Datos de demostración y reinicio

La primera carga crea datos sintéticos si no existe la clave `heladeria-vitrina-carta:v2` en `localStorage`. Incluye 24 sabores, seis postres, movimientos de historial y propuestas de ejemplo. Las acciones de ejemplo del historial son datos locales, no operaciones reales de venta.

Desde **Gestión**, el perfil **Operación** puede usar **Restaurar datos de prueba**. El botón pide confirmación y reemplaza la copia local por la semilla sintética inicial.

También se puede volver a cargar la semilla desde la consola del navegador:

```js
localStorage.removeItem('heladeria-vitrina-carta:v2');
location.reload();
```

Esto elimina únicamente la copia de esta aplicación en el navegador actual; al recargar, se crearán de nuevo los datos sintéticos. También se puede borrar esa misma clave desde la sección de almacenamiento local de las herramientas del navegador. Si una copia guardada no se puede leer o validar, la aplicación muestra una pantalla de recuperación con la opción de reiniciar explícitamente con datos de demostración.

## Reglas de vitrina y recuperación

Los productos con estado **Agotado hoy** vuelven a **En vitrina** al abrir la aplicación en una fecha local posterior a la fecha de agotamiento. **Fuera de temporada** no se reactiva automáticamente; se debe cambiar manualmente desde la edición.

Los sabores se organizan en estas familias:

- Frutales al agua
- Frutas a la crema
- Cremas
- Dulce de leche
- Chocolate
- Sin azúcar

En **Vitrina**, cada familia muestra la cantidad de sabores disponibles sobre el total. Si una familia tiene menos de tres sabores en estado **En vitrina**, se muestra una alerta con el nombre de la familia y la cantidad disponible. El aviso se calcula en cada render a partir del estado actual.

Para probar el reinicio de **Agotado hoy** sin esperar al día siguiente, abrí la consola del navegador y ejecutá:

```js
const key = 'heladeria-vitrina-carta:v2';
const snapshot = JSON.parse(localStorage.getItem(key));
const flavor = snapshot.entities.find((item) => item.name === 'Limón');
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const localDate = [
  yesterday.getFullYear(),
  String(yesterday.getMonth() + 1).padStart(2, '0'),
  String(yesterday.getDate()).padStart(2, '0'),
].join('-');
flavor.status = 'agotado';
flavor.outSince = localDate;
localStorage.setItem(key, JSON.stringify(snapshot));
location.reload();
```

Al recargar, `loadSnapshot` detecta que `outSince` corresponde a una fecha anterior, cambia Limón a **En vitrina** y guarda el estado actualizado. Si querés repetir la prueba con otro sabor, cambiá el nombre buscado.

La aplicación no reemplaza automáticamente una copia local que no se pueda leer o validar. Desde la pantalla de recuperación se puede descargar el contenido existente, reintentar la carga, restaurar una copia JSON válida o reiniciar con datos sintéticos.

## Especificación breve del dominio

El snapshot persistido contiene entidades, revisión, comandos aplicados, eventos, comandos rechazados y propuestas:

- **Entidad:** sabor o postre. Los sabores pertenecen a una de las seis familias y tienen estado de vitrina; los postres tienen precio y permanecen en vitrina.
- **Comando:** alta, edición, cambio de estado o eliminación. Incluye identificador, entidad, perfil, revisión esperada, fecha, datos y motivo.
- **Evento:** registro inmutable del cambio aplicado, con estado anterior, estado posterior, actor, motivo y referencia al comando de origen.
- **Propuesta:** cambio solicitado por Operación que Revisor puede aprobar o rechazar. Una aprobación ejecuta el cambio correspondiente; Revisor no puede aprobar una propuesta propia.

Las transiciones de estado de los sabores son `in_vitrina`, `agotado` y `temporada`. `agotado` registra la fecha local en `outSince`; al abrir la aplicación en una fecha posterior, vuelve a `in_vitrina`. `temporada` solo vuelve a `in_vitrina` mediante edición. Los comandos verifican perfil, entidad, revisión, datos y reglas de duplicidad antes de producir un nuevo snapshot.

Cada comando se aplica de forma atómica: el dominio valida todo el cambio y devuelve un estado nuevo con la entidad, revisión, comando y evento actualizados juntos. Si una validación falla, lanza un error y no modifica el estado anterior; el rechazo se registra por separado. Antes de actualizar la interfaz, la aplicación intenta guardar el nuevo snapshot completo en `localStorage`. Así, una falla de escritura conserva el estado anterior visible y evita presentar el cambio como guardado.

## Recorrido guiado de la demo

1. Ingresá con la clave `gelateria-marco` y elegí el perfil **Operación**.
2. En **Vitrina**, cambiá un sabor a **Agotado hoy** y observá la actualización del contador y de las alertas por familia.
3. Abrí **Gestión** y revisá el movimiento generado en el historial; después probá la edición de un producto y una alta.
4. Creá una propuesta de cambio desde Gestión. Cambiá el perfil a **Revisor**, abrí la propuesta y aprobala o recházala.
5. Cambiá el perfil a **Auditor** para confirmar que solo puede consultar los datos.
6. Exportá el CSV o la copia JSON desde Gestión. La descarga se guarda localmente en el navegador.
7. Para volver al estado inicial, usá **Restaurar datos de prueba** y confirma la acción.
