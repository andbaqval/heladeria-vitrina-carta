# Vitrina y carta artesanal

Demo administrativa de una heladería artesanal. Incluye catálogo editable, estados de vitrina, reapertura automática por fecha local, perfiles de demostración, propuestas, historial filtrable, conciliación y copias JSON.

## Ejecutar

```bash
npm install
npm run dev
```

Para generar el sitio estático:

```bash
npm run build
npm run preview
```

## Datos sintéticos

La primera carga usa la clave local `heladeria-vitrina-carta:v2`. Si esa clave no existe, se carga una semilla con los sabores y postres indicados en el briefing, además de movimientos sintéticos y propuestas.

Para reiniciar los datos en el navegador, abrí las herramientas de desarrollo y eliminá únicamente esa clave. La aplicación volverá a sembrar el catálogo al recargar.

## Cómo cambiar la clave

La clave de acceso local se define en `src/domain.js`, en la constante `ACCESS_KEY`. Para cambiarla, editá ese archivo y reemplazá el valor predeterminado `gelateria-marco`.

Esta clave es una protección local de demostración escrita en el código. **No verifica identidad**, no crea sesiones seguras ni sustituye autenticación de servidor. Cualquier persona con acceso al código o al navegador puede modificarla o eludirla.

## Persistencia y perfiles

Todo se guarda en `localStorage` en una instantánea versionada con entidades, revisión, eventos, comandos aplicados, intentos rechazados y propuestas. Las altas, ediciones, cambios de estado y retiros pasan por el motor de comandos y generan eventos. Si falla `setItem`, la aplicación conserva el estado y el formulario; un reintento inmediato reutiliza el id de operación.

Operación gestiona productos y crea propuestas; Revisor decide propuestas con el motor; Auditor sólo consulta. El historial permite filtrar por producto y período. La conciliación contrasta comandos aplicados con sus eventos de origen y verifica que los intentos rechazados no generen eventos.

Los perfiles son actores sintéticos locales: no representan autenticación ni permisos seguros entre dispositivos. Los datos no se sincronizan entre navegadores.

Si la copia local no se puede leer o validar, la aplicación no la reemplaza automáticamente por datos de demostración. Muestra una pantalla de recuperación para descargar la copia existente, reintentar, restaurar una copia válida o reiniciar explícitamente con datos sintéticos.

## Reapertura

Los productos marcados como “Agotado hoy” vuelven a “En vitrina” al abrir la aplicación en una fecha local distinta. “Fuera de temporada” no cambia hasta una acción manual. La fecha del agotamiento se guarda por producto.
