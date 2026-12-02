# Motor de simulación

El motor vive en `src/engine/` y no depende de la interfaz. Recibe un flujo (nodos y conexiones) y un escenario (JSON) y devuelve, para cada caso de prueba, la ruta recorrida, los eventos, las decisiones, las evidencias y el resultado. Es determinista: el mismo flujo produce siempre el mismo resultado, de modo que dos grupos que construyan la misma solución obtienen resultados comparables.

## Archivos

| Archivo | Función |
|---|---|
| `types.ts` | Tipos del dominio: escenario, flujo, eventos, evidencias, puntuación. |
| `catalog.ts` | Catálogo de los 32 componentes: categoría, salidas, duración y costo simulados, campos de configuración. |
| `validate.ts` | Validación estática del flujo antes de ejecutar. |
| `simulate.ts` | Ejecución de los casos de prueba. |
| `evidence.ts` | Custodia y cobertura de los requisitos documentales. |
| `scoring.ts` | Puntuación por dimensión y diagnóstico. |
| `incident.ts` | Construcción del incidente y calificación de la reconstrucción. |
| `engine.test.ts` | Pruebas (`npm test`). |

## Validación previa

Antes de ejecutar se detectan, con mensajes para personas no técnicas:

- lienzo vacío, ausencia de entrada o más de una entrada;
- bucles (el simulador solo admite flujos dirigidos que avanzan);
- componentes desconectados (advertencia);
- decisiones e integraciones sin configurar;
- salidas de decisión sin conectar y rutas que terminan en un paso que no produce resultado;
- configuraciones incompatibles: validaciones que comparan contra un sistema que ningún paso anterior consultó, verificación de integridad sin original capturado, transferencia sin metadatos, registro de decisiones ubicado antes de cualquier decisión.

Los errores bloquean la ejecución; las advertencias no.

## Cómo se ejecuta un caso

1. El flujo se ordena topológicamente. El caso entra por el único punto de entrada.
2. Cada nodo activo se ejecuta una vez. Los nodos de una salida activan todas sus conexiones (rutas paralelas); las decisiones activan solo la salida que corresponde.
3. El estado del caso registra si sus datos son legibles (estructurados, extraídos o verificados por una persona), si fue clasificado o normalizado, qué datos de referencia se consultaron, la decisión vigente y quién la tomó.
4. Cada validación toma su resultado del JSON del caso. Si los datos provienen de OCR, IDP o clasificación automática y nadie los verificó, se usa el valor `machine`; si son estructurados o verificados, el valor `truth`. Así un OCR equivocado produce decisiones equivocadas, y una revisión humana las corrige.
5. Si un paso necesita datos que no existen (por ejemplo, validar una imagen sin OCR), el caso se detiene con un error no gestionado. Si un sistema externo falla y el paso tiene conectada su salida de excepción, el caso sigue por esa ruta; si no, se detiene.
6. Al final se determina el resultado (aprobado, rechazado o error) y se compara con el resultado esperado del JSON.

### Capacidades simuladas

OCR, extracción (IDP) y clasificación por IA no se conectan a ningún servicio. Cada caso de prueba trae su resultado predeterminado: campos extraídos, confianza simulada y si el resultado es correcto. Una confianza alta puede acompañar un dato equivocado, para mostrar que la confianza no garantiza exactitud. La interfaz identifica estas capacidades como simuladas.

### Revisión humana simulada

La persona revisora decide según el resultado esperado del caso y verifica los datos. Hay excepciones deliberadas: si nadie consultó el historial, un revisor no detecta una factura o una solicitud duplicada. La revisión cuesta 30 minutos simulados y $18.000 simulados.

## Evidencias y custodia

Cada objeto de evidencia tiene una custodia:

| Custodia | Significado | ¿Sobrevive al incidente (+90 días)? |
|---|---|---|
| `process` | Generada por el proceso; solo existió durante la ejecución. | No |
| `platform` | Capturada por un paso de evidencia, pero guardada en la bitácora de la plataforma (retención de 30 días). Se muestra como registro técnico pendiente de valoración documental. | No |
| `sgdea` | Capturada y transferida al SGDEA: gestionada. | Sí |
| `business` | Registro que queda en un sistema de negocio (ERP, CRM, etc.). | Sí |

Reglas de posición:

- «Registrar decisión» y «Registrar excepción» registran solo lo ocurrido **antes** de ellos en la ruta.
- «Capturar documento original» con la opción de derivadas conserva también las representaciones generadas después.
- «Registrar evento de ejecución» captura la bitácora completa del caso si está en su ruta.
- «Transferir al SGDEA» marca el caso: al final, todo lo capturado pasa al SGDEA.
- Un caso que no pasa por un paso de evidencia no obtiene esa evidencia: ubicar la gestión documental solo en la rama de aprobación deja sin evidencias los rechazos.

El inspector técnico (Evidence Center) muestra todo lo generado durante la prueba, pero la puntuación y el incidente solo cuentan lo conservado.

## Incidente

El incidente toma un caso de prueba objetivo, simula que han pasado unos 90 días y deja disponible solo lo que estaba en el SGDEA o en los sistemas de negocio. Las preguntas se construyen con los hechos reales de la ejecución de la versión 1 (quién decidió, qué regla y en qué versión, cuándo). Si la evidencia necesaria no se conservó, la respuesta correcta es «no puede determinarse con los registros conservados». La versión 2 del flujo se ejecuta aparte: mejora la proyección, pero no modifica lo que la versión 1 conservó.

## Agregar o modificar un escenario

1. Copie un archivo de `src/data/scenarios/` y cambie su contenido.
2. Regístrelo en `src/data/scenarios/index.ts`.
3. Ejecute `npm test`: las pruebas verifican que el flujo inicial sea ejecutable y obtenga una puntuación baja, y que la solución de referencia resuelva todos los casos, alcance la categoría «gobernada» y permita reconstruir el incidente por completo.
