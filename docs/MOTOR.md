# Motor de simulación

El motor vive en `src/engine/` y no depende de la interfaz. Recibe un flujo (nodos y conexiones) y un escenario (JSON) y devuelve, para cada caso de prueba, la ruta recorrida, los eventos, las decisiones, las evidencias y el resultado. Es determinista: el mismo flujo produce siempre el mismo resultado, de modo que dos grupos que construyan la misma solución obtienen resultados comparables.

## Archivos

| Archivo | Función |
|---|---|
| `types.ts` | Tipos del dominio: escenario, flujo, eventos, evidencias, puntuación. |
| `catalog.ts` | Catálogo de los 32 componentes: categoría, salidas, duración y costo simulados, campos de configuración. |
| `outcome.ts` | Única definición de qué pasos fijan el resultado del caso (la usan la validación y la simulación). |
| `validate.ts` | Validación estática del flujo antes de ejecutar. |
| `simulate.ts` | Ejecución de los casos de prueba. |
| `evidence.ts` | Custodia y cobertura de los requisitos documentales. |
| `scoring.ts` | Puntuación por dimensión y diagnóstico. |
| `incident.ts` | Construcción del incidente (variante del relato, preguntas y explicaciones) y calificación de la reconstrucción. |
| `coverage.ts` | Análisis de cobertura de reglas: qué chequeo falla de forma aislada y cuál es decisivo. |
| `engine.test.ts`, `review.test.ts` | Pruebas (`npm test`). |

## Validación previa

Antes de ejecutar se detectan, con mensajes para personas no técnicas:

- lienzo vacío, ausencia de entrada o más de una entrada;
- bucles (el simulador solo admite flujos dirigidos que avanzan);
- componentes desconectados (advertencia);
- decisiones e integraciones sin configurar;
- salidas de decisión sin conectar y rutas que terminan en un paso que no produce resultado;
- **rutas sin cierre** (`no-closure`, error): toda ruta desde la entrada hasta un paso final debe pasar por un paso que fije el resultado del caso. Mensaje: «La ruta termina en … sin aprobar ni rechazar el caso. Agrega una Aprobación, un Rechazo o la acción en el sistema de negocio antes de los pasos de evidencia». Se recorren todas las conexiones, incluidas las salidas de excepción;
- configuraciones incompatibles: validaciones que comparan contra un sistema que ningún paso anterior consultó, verificación de integridad sin original capturado, transferencia sin metadatos, registro de decisiones ubicado antes de cualquier decisión.

Los errores bloquean la ejecución; las advertencias no.

### Qué pasos cierran un caso

`outcome.ts` define, en un solo lugar, qué pasos fijan el resultado. La simulación usa esa misma función para asignar la decisión, de modo que validación y ejecución no pueden contradecirse:

| Paso | Efecto sobre el caso |
|---|---|
| Aprobación | Aprueba. |
| Rechazo | Rechaza, con el tipo de cierre configurado. |
| Validación humana | Decide: aprueba o rechaza según el revisor. |
| Integración cuya operación ejecuta la acción de negocio (programar pago, registrar matrícula, asignar dependencia, crear trabajador, generar orden de pago) | Aprueba, aunque nadie lo haya aprobado antes de forma explícita. |

Los pasos de evidencia, las consultas y las notificaciones no cierran el caso. Por eso «entrada → capturar original → transferir al SGDEA» queda bloqueado en los cinco escenarios.

Como respaldo, si una ejecución termina sin error y sin decisión, el caso se marca **«Sin resultado · caso abierto»** en Execution Center, Evidence Center, Resultados e Informe. No cuenta como resultado correcto ni como procesamiento directo.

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

El incidente toma un caso de prueba objetivo, simula que han pasado unos 90 días y deja disponible solo lo que estaba en el SGDEA o en los sistemas de negocio.

### Relato según lo que hizo la versión 1

`incidentVariant()` elige el relato del escenario (`incident.framing` en el JSON) según el resultado real del caso objetivo en la versión 1:

| Variante | Condición |
|---|---|
| `critical` · aprobación indebida | El caso se aprobó y debía rechazarse, o un dato extraído con error llegó al sistema de negocio. |
| `wrong` · resultado equivocado | Se rechazó un caso que debía aprobarse, o se cerró de una forma distinta a la esperada. |
| `wrongDetail` · destino equivocado (opcional) | La decisión fue la esperada, pero el destino o cierre no. Si el escenario no lo define, se usa `wrong`. |
| `open` · sin resultado | Terminó sin error, pero nadie aprobó ni rechazó. |
| `error` · error no gestionado | La ejecución se detuvo por un error sin ruta de excepción. |
| `exposure` · exposición (opcional) | Resultado esperado, pero el documento reservado quedó sin el control de acceso exigido (caso 02). |
| `success` · acierto | Resultado esperado: la auditoría pide demostrarlo. |

El texto `{detalle}` se reemplaza por el destino o cierre real (por ejemplo, la dependencia a la que se asignó). El modo docente muestra todas las variantes con su condición.

### Preguntas

Las preguntas se construyen con los hechos reales de la ejecución de la versión 1. Si la evidencia necesaria no se conservó, la respuesta correcta es «no puede determinarse con los registros conservados».

- **Información usada.** Se arma con lo que la ejecución realmente usó: documentos recibidos, OCR o extracción con su confianza simulada, clasificación, revisión humana y consultas a sistemas de referencia según los eventos. `facts.info` del JSON queda solo como descripción del documento. Se puede demostrar si se conservó el original y, cuando hubo lectura automática, la representación derivada o la bitácora.
- **Tiempo y actor.** Si hubo decisión, se pregunta quién decidió y cuándo. Si no hubo decisión (error o caso abierto), el enunciado cambia a «¿Cuándo se detuvo o quedó sin trámite el caso?» y «¿Qué paso fue el último en actuar sobre el caso?»; solo la bitácora conservada lo responde.
- **Decisión frente a efecto.** Cuando el caso ejecutó la acción de negocio, se agrega una pregunta sobre el registro del sistema de negocio: prueba cuándo se ejecutó la acción, pero no quién decidió ni con qué regla. La tarjeta de la auditoría muestra la «recepción del caso», que indica cuándo llegó el caso y no cuándo se decidió; las explicaciones lo dicen expresamente.
- **Explicaciones.** Cuando la respuesta es «no puede determinarse», la explicación depende del tipo de pregunta (original, regla y su versión, actor, fecha, accesos). La de accesos puede definirse en el JSON (`facts.access.unknownExplanation`).

La versión 2 del flujo se ejecuta aparte: mejora la proyección, pero no modifica lo que la versión 1 conservó. Execution Center y Evidence Center indican siempre qué versión se está viendo y permiten alternar entre ambas cuando las dos se ejecutaron.

## Cobertura de reglas

`ruleCoverage()` informa, para cada chequeo del escenario, en qué casos de prueba falla de forma aislada (es el único chequeo que falla según los datos reales) y si es **decisivo**: al quitar de la solución de referencia el paso que lo evalúa, al menos un caso termina con otro resultado. La prueba automática lista esta información y advierte las reglas que nunca son decisivas. `docs/ESCENARIOS.md` la resume caso por caso.

## Agregar o modificar un escenario

1. Copie un archivo de `src/data/scenarios/` y cambie su contenido.
2. Regístrelo en `src/data/scenarios/index.ts`.
3. Redacte en `incident.framing` al menos las variantes `wrong`, `open`, `error` y `success` (y `critical` si el caso objetivo debe rechazarse).
4. Ejecute `npm test`: las pruebas verifican que el flujo inicial sea ejecutable y obtenga una puntuación baja, que la solución de referencia resuelva todos los casos, obtenga 90 puntos y permita reconstruir el incidente por completo, que el relato del incidente corresponda al resultado real en mutaciones de la solución, y listan la cobertura de reglas.
