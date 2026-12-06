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

## Estructura del proyecto

```text
.
├── index.html                 # Documento HTML de entrada
├── src/
│   ├── main.jsx               # Montaje de React
│   ├── App.jsx                # Acceso demo, navegación y coordinación de acciones
│   ├── domain.js              # Modelo, validaciones, comandos, perfiles y persistencia de dominio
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
- **Gestión:** altas y ediciones de productos, historial filtrable por producto y fechas, propuestas, conciliación, exportación CSV/JSON y restauración de copias JSON.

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

Para volver a cargar la semilla, abrí las herramientas de desarrollo del navegador, seleccioná la pestaña **Consola** y ejecutá:

```js
localStorage.removeItem('heladeria-vitrina-carta:v2');
location.reload();
```

Esto elimina únicamente la copia de esta aplicación en el navegador actual; al recargar, se crearán de nuevo los datos sintéticos. También se puede borrar esa misma clave desde la sección de almacenamiento local de las herramientas del navegador. Si una copia guardada no se puede leer o validar, la aplicación muestra una pantalla de recuperación con la opción de reiniciar explícitamente con datos de demostración.

## Reglas de vitrina y recuperación

Los productos con estado **Agotado hoy** vuelven a **En vitrina** al abrir la aplicación en una fecha local posterior a la fecha de agotamiento. **Fuera de temporada** no se reactiva automáticamente; se debe cambiar manualmente desde la edición.

La aplicación no reemplaza automáticamente una copia local que no se pueda leer o validar. Desde la pantalla de recuperación se puede descargar el contenido existente, reintentar la carga, restaurar una copia JSON válida o reiniciar con datos sintéticos.
