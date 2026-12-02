# Escenarios de FLOWLAB

Documento generado a partir de los archivos JSON de `src/data/scenarios/` y del motor (`ruleCoverage`, `incidentVariants`). Las organizaciones, personas y datos son ficticios.

> Este documento contiene las soluciones y los resultados esperados. No se publica en GitHub Pages (ver README).

## Caso 01 · Gestión financiera: Facturas de proveedores

**Enlace de asignación:** `?case=01`

**Organización:** Distribuidora Andina de Insumos S.A.S. (Distribución mayorista de insumos industriales; 420 empleados · 1.300 facturas al mes).

**Contexto.** Las facturas llegan por dos vías: facturas electrónicas en XML entregadas por el proveedor tecnológico y, de proveedores pequeños, representaciones gráficas en PDF escaneado que llegan al buzón de facturación. Hoy todo se transcribe y concilia a mano.

**Problema.** Los pagos tardan en promedio nueve días, se han pagado facturas sin recepción de mercancía y, cuando la revisoría fiscal pregunta por un pago, nadie puede demostrar con rapidez por qué se pagó o se rechazó.

**Objetivo.** Automatizar la recepción, lectura y conciliación de facturas para programar pagos correctos, con intervención humana solo cuando el riesgo lo exija, y conservar las evidencias que permitan explicar cada pago o rechazo.

### Sistemas

- **Buzón facturacion@**: Recibe facturas en PDF escaneado de proveedores pequeños.
- **Proveedor tecnológico de facturación**: Entrega las facturas electrónicas en XML, con datos estructurados.
- **ERP Andina**: Órdenes de compra, entradas de almacén y programación de pagos.
- **Plataforma de automatización**: Ejecuta el flujo. Su bitácora técnica se depura automáticamente a los 30 días.
- **SGDEA institucional**: Gestiona los expedientes de pago con TRD, metadatos y preservación.

### Reglas de negocio

| Regla | Versión | Enunciado |
|---|---|---|
| R-01 | 1.0 | **Orden de compra vigente.** Solo se tramitan facturas asociadas a una orden de compra aprobada en el ERP. |
| R-02 | 1.0 | **Conciliación de valor.** El valor facturado debe coincidir con la orden de compra. Tolerancia: 0 %. |
| R-03 | 1.0 | **No duplicidad.** No se tramita dos veces el mismo número de factura de un mismo proveedor. |
| R-04 | 1.0 | **Recepción conforme.** Debe existir entrada de almacén o recibo a satisfacción. |
| R-05 | 1.0 | **Aprobación por cuantía.** Los pagos superiores a $10.000.000 requieren aprobación del jefe de tesorería. |

### Datos de prueba y resultado esperado

| Caso | Situación | Canal | Resultado esperado | Revisión humana | Justificación |
|---|---|---|---|---|---|
| TC-01 | Factura correcta | Proveedor tecnológico · XML | Pago programado | No | Coincide con la orden de compra y existe recepción: se programa el pago. |
| TC-02 | Diferencias en los valores (lectura OCR) | Correo · PDF escaneado | Pago programado | Sí | El OCR leyó $12.800.000 con 78 % de confianza; el valor real es $12.300.000. La revisión humana corrige el dato y el pago, por ser superior a $10 M, lo aprueba el jefe de tesorería. |
| TC-03 | Diferencias en los valores | Proveedor tecnológico · XML | Devuelta o anulada | No | El valor facturado supera en $540.000 la orden de compra: se devuelve al proveedor para nota crédito. |
| TC-04 | Factura duplicada | Correo · PDF escaneado | Devuelta o anulada (Anular por duplicidad) | No | Es la misma factura FE-2026-00467 ya tramitada en XML: debe anularse por duplicidad. |
| TC-05 | Información ilegible | Correo · PDF escaneado | Devuelta o anulada (Devolver al proveedor con motivo) | Sí | La imagen no permite leer número, NIT ni valor: se solicita al proveedor un documento legible. |
| TC-06 | Orden de compra aprobada, sin recepción registrada | Proveedor tecnológico · XML | Devuelta o anulada (Devolver al proveedor con motivo) | No | La orden de compra está aprobada y el valor coincide, pero no hay entrada de almacén ni recibo a satisfacción: se devuelve al proveedor hasta que se registre la recepción (R-04). |

### Qué regla prueba cada caso

Chequeos que fallan según los datos reales del caso (sin errores de lectura) y si la regla es decisiva: al quitar de la solución de referencia el paso que la evalúa, el caso termina con otro resultado.

| Caso | Chequeos que fallan | Regla decisiva en la solución |
|---|---|---|
| TC-01 | Ninguno | — |
| TC-02 | Ninguno | Ninguna: decide la revisión humana |
| TC-03 | R-02 · Valor coincide con la orden de compra (aislada) | R-02 |
| TC-04 | R-03 · Mismo proveedor y número ya tramitado (aislada) | R-03 |
| TC-05 | R-02 · Valor coincide con la orden de compra; Campos obligatorios completos | Ninguna: decide la revisión humana |
| TC-06 | R-04 · Recepción registrada en almacén (aislada) | R-04 |

**Advertencia de cobertura.** R-01 (orden de compra existe en el ERP): ningún caso la hace fallar por sí sola. La prueba automática lo informa como advertencia.

**Ajuste de diciembre de 2026.** Antes, TC-06 no tenía orden de compra ni recepción, de modo que R-04 (recepción conforme) nunca decidía nada aunque el problema del caso la menciona expresamente («se han pagado facturas sin recepción de mercancía»). Ahora TC-06 tiene orden de compra aprobada y valor conforme, pero no tiene entrada de almacén ni recibo a satisfacción: solo R-04 lo detiene. La solución de referencia evalúa R-04 después de R-02. Con seis casos de prueba no es posible aislar a la vez R-01, R-02, R-03 y R-04 sin perder una de las situaciones del enunciado (factura correcta, lectura OCR equivocada, ilegible): R-01 sigue evaluándose, pero ya no es decisiva. Si se quiere aislarla también, la opción es agregar un séptimo caso «factura sin orden de compra».

### Incidente crítico

**INC-2027-0142 · Pago duplicado** sobre `TC-04`, 92 días después de la puesta en producción. El relato depende de lo que hizo la versión 1 con ese caso:

| Variante | Condición | Relato |
|---|---|---|
| critical | La versión 1 aprueba TC-04, que debía terminar en «Devuelta o anulada · anular por duplicidad». | La conciliación bancaria de enero muestra dos pagos de $8.450.000 a Suministros Técnicos del Norte por la misma factura, FE-2026-00467. La revisoría fiscal exige explicar cómo ocurrió. |
| wrong | La versión 1 rechaza TC-04, pero con un cierre distinto de «anular por duplicidad». | Suministros Técnicos del Norte reclama que su factura FE-2026-00467, reenviada por correo, le fue devuelta para corregir datos que estaban bien, en vez de anularse por duplicidad. La revisoría fiscal pide demostrar qué se decidió y por qué. |
| open | La versión 1 termina TC-04 sin aprobarlo ni rechazarlo (sin resultado · caso abierto). | Suministros Técnicos del Norte reclama que la factura FE-2026-00467 que reenvió por correo quedó sin trámite: no se pagó, no se anuló ni se devolvió, y nadie le respondió. La revisoría fiscal pide reconstruir qué pasó con ella. |
| error (flujo inicial) | La versión 1 se detiene en TC-04 por un error no gestionado. | Suministros Técnicos del Norte reclama que una factura que envió por correo «desapareció»: nunca fue pagada ni rechazada y nadie le respondió. La revisoría fiscal pide reconstruir qué pasó con ella. |
| success (solución de referencia) | La versión 1 da el resultado esperado en TC-04: la auditoría pide demostrarlo. | Suministros Técnicos del Norte afirma que una de sus facturas fue «rechazada sin justificación» y amenaza con suspender despachos. La revisoría fiscal pide demostrar qué se decidió y por qué. |

- Cambio de regla posterior: R-03 v1.0 → v1.1 (2026-12-15). Desde el 15 de diciembre, la regla de duplicidad compara también valor y fecha, no solo número y proveedor.
- Evidencias exigidas por la auditoría: documento original, metadatos mínimos, registro de decisiones, bitácora de ejecución, vínculo con expediente.
- Descripción del documento objetivo: El PDF escaneado de la factura FE-2026-00467 recibido por correo y los datos que extrajo el OCR (confianza simulada del 93 %).

### Preguntas de discusión

- ¿Por qué una revisión humana no detectó la factura duplicada? ¿Qué información le faltaba al revisor?
- ¿La representación gráfica escaneada y el XML son el mismo documento de archivo? ¿Cuál debe conservarse?
- ¿Qué cambia en la evidencia cuando una regla de negocio se modifica después de una decisión?

## Caso 02 · Gestión humana: Vinculación de nuevos trabajadores

**Enlace de asignación:** `?case=02`

**Organización:** Transportes Cordillera S.A. (Transporte de carga por carretera; 1.150 trabajadores · 40 ingresos al mes).

**Contexto.** Las personas seleccionadas cargan en un portal el formulario de vinculación y sus soportes: documento de identidad, licencia de conducción, certificados, afiliaciones, certificación bancaria y el concepto médico ocupacional de ingreso.

**Problema.** La vinculación tarda doce días, dos conductores iniciaron labores con certificaciones vencidas y los conceptos médicos circulan por correo entre talento humano, nómina y operaciones.

**Objetivo.** Automatizar la recepción y validación de los documentos de ingreso para vincular solo a quien cumple los requisitos, con controles de acceso a los datos de salud y una historia laboral electrónica completa.

### Sistemas

- **Portal de vinculación**: Formulario y carga de soportes por parte de la persona seleccionada.
- **TalentoCore (nómina y HRIS)**: Vacantes, requisitos por cargo y creación del trabajador. Tiene API.
- **Correo corporativo**: Comunicaciones con candidatos y áreas internas.
- **Plataforma de automatización**: Ejecuta el flujo. Su bitácora técnica se depura a los 30 días.
- **SGDEA · Historias laborales**: Gestiona las historias laborales con TRD, metadatos y niveles de acceso.

### Reglas de negocio

| Regla | Versión | Enunciado |
|---|---|---|
| R-01 | 1.0 | **Documentos completos por cargo.** Se exigen todos los documentos definidos para el cargo en TalentoCore. |
| R-02 | 1.0 | **Certificaciones vigentes.** Licencia y certificados deben estar vigentes en la fecha de ingreso. |
| R-03 | 1.0 | **Coherencia de identidad.** Número y nombre deben coincidir entre el formulario y los documentos. |
| R-04 | 1.0 | **Reserva del concepto médico.** El concepto médico y sus anexos son de acceso reservado para Seguridad y salud en el trabajo. Talento humano solo recibe «apto» o «no apto». |
| R-05 | 1.0 | **Aprobación de la vinculación.** La vinculación la aprueba la jefatura de talento humano. |

### Datos de prueba y resultado esperado

| Caso | Situación | Canal | Resultado esperado | Revisión humana | Justificación |
|---|---|---|---|---|---|
| TC-01 | Documentación completa | Portal · PDF | Vinculado en nómina | No | Todos los documentos están completos, vigentes y coherentes: la jefatura aprueba la vinculación. |
| TC-02 | Certificaciones vencidas | Portal · PDF | Devuelto para subsanar (Solicitar subsanación a la persona) | No | El certificado del curso de manejo defensivo venció el 30 de agosto: se solicita uno vigente. |
| TC-03 | Documentos faltantes | Portal · PDF | Devuelto para subsanar (Solicitar subsanación a la persona) | Sí | El modelo clasificó una carta de recomendación como certificación bancaria (64 %). La revisión humana detecta que falta el documento. |
| TC-04 | Información inconsistente | Portal · fotografía | Devuelto para subsanar (Solicitar subsanación a la persona) | Sí | El número del formulario no coincide con el de la cédula: una persona verifica y solicita la corrección. |
| TC-05 | Datos personales de acceso restringido | Portal · PDF | Vinculado en nómina | No | Cumple los requisitos. El anexo de historia clínica debe quedar con acceso reservado y no circular por correo. |
| TC-06 | Documentación completa (formatos distintos) | Portal · PDF | Vinculado en nómina | No | Es la misma identidad escrita con y sin puntos. Normalizar evita un rechazo falso. |

### Qué regla prueba cada caso

Chequeos que fallan según los datos reales del caso (sin errores de lectura) y si la regla es decisiva: al quitar de la solución de referencia el paso que la evalúa, el caso termina con otro resultado.

| Caso | Chequeos que fallan | Regla decisiva en la solución |
|---|---|---|
| TC-01 | Ninguno | — |
| TC-02 | R-02 · Certificaciones vigentes (aislada) | R-02 |
| TC-03 | R-01 · Documentos obligatorios completos (aislada) | Ninguna: decide la revisión humana |
| TC-04 | R-03 · Identidad coherente entre documentos (aislada) | R-03 |
| TC-05 | Ninguno | — |
| TC-06 | Ninguno | — |

**Advertencia de cobertura.** R-01 (documentos obligatorios completos): falla aislada en TC-03, pero ese caso lo resuelve la revisión humana. La prueba automática lo informa como advertencia.

### Incidente crítico

**INC-2027-0207 · Acceso indebido a documentos** sobre `TC-05`, 95 días después de la puesta en producción. El relato depende de lo que hizo la versión 1 con ese caso:

| Variante | Condición | Relato |
|---|---|---|
| wrong | La versión 1 rechaza o devuelve TC-05, que debía terminar en «Vinculado en nómina». | Diana Castaño reclama que su vinculación fue devuelta para subsanar documentos que estaban completos, y teme que mientras tanto su historia clínica haya circulado entre áreas. La oficina de protección de datos personales debe responder con evidencias. |
| open | La versión 1 termina TC-05 sin aprobarlo ni rechazarlo (sin resultado · caso abierto). | La vinculación de Diana Castaño nunca terminó: no fue vinculada ni se le pidió subsanar nada, y ella cree que su historia clínica circuló entre áreas. La oficina de protección de datos personales debe responder con evidencias. |
| error | La versión 1 se detiene en TC-05 por un error no gestionado. | La vinculación de Diana Castaño quedó detenida sin explicación y ella cree que su historia clínica circuló entre áreas. La oficina de protección de datos personales debe responder con evidencias. |
| exposure (flujo inicial) | La versión 1 da el resultado esperado en TC-05, pero el documento reservado queda sin el control de acceso exigido. | Diana Castaño presentó una queja: un compañero de nómina comentó detalles de su historia clínica. La oficina de protección de datos personales debe establecer quién accedió al anexo y con qué autorización. |
| success (solución de referencia) | La versión 1 da el resultado esperado en TC-05: la auditoría pide demostrarlo. | Diana Castaño, como titular de los datos, pide saber quién ha consultado su concepto médico y el anexo de historia clínica. La oficina de protección de datos personales debe responder con evidencias. |

- Cambio de regla posterior: R-04 v1.0 → v1.1 (2027-01-12). Desde enero, el anexo de historia clínica se devuelve a la titular y no se conserva en la historia laboral.
- Evidencias exigidas por la auditoría: documento original, metadatos mínimos, registro de decisiones, control de acceso, vínculo con expediente.
- Descripción del documento objetivo: El formulario de vinculación y los soportes cargados en el portal, incluido el concepto médico con el anexo de historia clínica.

### Preguntas de discusión

- ¿Qué diferencia hay entre proteger un documento y poder demostrar que estuvo protegido?
- ¿Debe conservarse en la historia laboral un anexo que la persona no debía entregar?
- ¿Qué pierde la organización cuando la IA da por completo un expediente con 64 % de confianza?

## Caso 03 · Gestión académica: Validación de requisitos de matrícula

**Enlace de asignación:** `?case=03`

**Organización:** Corporación Universitaria del Altiplano (Educación superior; 9.800 estudiantes · 4 facultades).

**Contexto.** Cada estudiante diligencia la solicitud de matrícula en el portal y carga sus documentos. El pago se hace por la pasarela (PSE o tarjeta) y la matrícula queda registrada en Campus SIS, que suele saturarse en los picos.

**Problema.** En el último periodo se matricularon estudiantes con pagos rechazados, otros quedaron sin matrícula por fallas de Campus SIS sin que nadie se enterara, y las reclamaciones no se pudieron responder con soportes.

**Objetivo.** Automatizar la validación de requisitos y el registro de matrícula, con confirmación del pago en la fuente, gestión de las fallas de integración y evidencias que permitan responder cualquier reclamación.

### Sistemas

- **Portal de matrícula**: Solicitud y carga de documentos por el estudiante.
- **Pasarela de pagos**: Confirma el estado real del pago. Tiene API.
- **Campus SIS**: Historia académica, prerrequisitos y registro de matrícula. Se satura en picos.
- **Correo institucional**: Comunicaciones con estudiantes.
- **Plataforma de automatización**: Ejecuta el flujo. Su bitácora técnica se depura a los 30 días.
- **SGDEA · Historias académicas**: Gestiona historias académicas con TRD, metadatos y preservación.

### Reglas de negocio

| Regla | Versión | Enunciado |
|---|---|---|
| R-01 | 1.0 | **Pago confirmado en la fuente.** El pago se confirma con la pasarela. El comprobante que carga el estudiante no es suficiente. |
| R-02 | 1.0 | **Documentos obligatorios.** Identidad vigente y afiliación a salud; para estudiantes nuevos, acta o diploma de bachiller. |
| R-03 | 1.0 | **Coherencia académica.** La inscripción respeta prerrequisitos y el estado académico vigente en Campus SIS. |
| R-04 | 1.0 | **Registro oficial.** La matrícula solo existe cuando queda registrada en Campus SIS. |

### Datos de prueba y resultado esperado

| Caso | Situación | Canal | Resultado esperado | Revisión humana | Justificación |
|---|---|---|---|---|---|
| TC-01 | Requisitos completos | Portal · PDF | Matrícula registrada | No | Pago confirmado, documentos completos e inscripción coherente: se registra la matrícula. |
| TC-02 | Pago no confirmado | Portal · captura de pantalla | Devuelta o suspendida (Suspender hasta confirmar el pago) | No | La captura dice «exitosa», pero la pasarela reporta la transacción rechazada: se suspende hasta confirmar el pago. |
| TC-03 | Información académica inconsistente | Portal · PDF | Devuelta o suspendida (Devolver con requisitos pendientes) | Sí | El certificado cargado muestra Auditoría I aprobada, pero Campus SIS la registra reprobada: la dirección de programa revisa y devuelve la inscripción. |
| TC-04 | Documentación pendiente | Portal · PDF | Devuelta o suspendida (Devolver con requisitos pendientes) | No | Estudiante nuevo sin acta de grado de bachiller: se devuelve con el requisito pendiente. |
| TC-05 | Error de integración con el sistema académico | Portal · PDF | Matrícula registrada | No | Cumple todos los requisitos. Campus SIS no respondió al registrar: la matrícula debe quedar en cola de reintento y la excepción registrada. |
| TC-06 | Requisitos completos (documento escaneado) | Portal · escaneo | Matrícula registrada | No | Cumple los requisitos. El diploma escaneado se lee con OCR antes de clasificar los documentos. |

### Qué regla prueba cada caso

Chequeos que fallan según los datos reales del caso (sin errores de lectura) y si la regla es decisiva: al quitar de la solución de referencia el paso que la evalúa, el caso termina con otro resultado.

| Caso | Chequeos que fallan | Regla decisiva en la solución |
|---|---|---|
| TC-01 | Ninguno | — |
| TC-02 | R-01 · Pago confirmado por la pasarela (aislada) | R-01 |
| TC-03 | R-03 · Inscripción coherente con la historia académica (aislada) | R-03 |
| TC-04 | R-02 · Documentos obligatorios completos (aislada) | R-02 |
| TC-05 | Ninguno | — |
| TC-06 | Ninguno | — |

**Cobertura.** Todas las reglas evaluadas son decisivas en al menos un caso.

### Incidente crítico

**INC-2027-0118 · Error de integración y pérdida de registros** sobre `TC-05`, 90 días después de la puesta en producción. El relato depende de lo que hizo la versión 1 con ese caso:

| Variante | Condición | Relato |
|---|---|---|
| wrong | La versión 1 rechaza o devuelve TC-05, que debía terminar en «Matrícula registrada». | Juan Esteban Ruiz pagó y cumplía los requisitos, pero su solicitud fue devuelta y perdió el cupo en dos asignaturas. Presentó un derecho de petición y la Secretaría General debe responder con soportes. |
| open | La versión 1 termina TC-05 sin aprobarlo ni rechazarlo (sin resultado · caso abierto). | Juan Esteban Ruiz pagó y cumplía los requisitos, pero su solicitud quedó sin trámite: no fue matriculado ni devuelto, y nadie le avisó. Presentó un derecho de petición y la Secretaría General debe responder con soportes. |
| error (flujo inicial) | La versión 1 se detiene en TC-05 por un error no gestionado. | Juan Esteban Ruiz pagó su matrícula, pero no aparece matriculado en Campus SIS y nadie fue alertado del error. Presentó un derecho de petición y la Secretaría General debe responder con soportes. |
| success (solución de referencia) | La versión 1 da el resultado esperado en TC-05: la auditoría pide demostrarlo. | Juan Esteban Ruiz afirma que su matrícula quedó registrada tarde y que por eso perdió cupo en dos asignaturas. La Secretaría General debe demostrar qué ocurrió el día de la matrícula. |

- Cambio de regla posterior: R-01 v1.0 → v1.1 (2027-01-20). Desde enero, los pagos PSE se consideran confirmados solo cuando el banco notifica el estado final.
- Evidencias exigidas por la auditoría: documento original, bitácora de ejecución, registro de excepciones, registro de decisiones, vínculo con expediente.
- Descripción del documento objetivo: La solicitud del portal, los documentos cargados, la confirmación de la pasarela (PSE-88213) y la historia académica de Campus SIS.

### Preguntas de discusión

- ¿Por qué el comprobante que carga el estudiante no es evidencia suficiente del pago?
- Cuando un sistema externo falla, ¿qué debe quedar registrado para que la falla no sea invisible?
- ¿La bitácora técnica de la plataforma es un documento de archivo? ¿Qué haría falta para que lo fuera?

## Caso 04 · Gestión contractual: Entregables y solicitudes de pago

**Enlace de asignación:** `?case=04`

**Organización:** Instituto de Movilidad Sostenible de Riosol (Entidad pública del orden distrital; 140 contratos de prestación de servicios).

**Contexto.** Los contratistas cargan en el portal su informe mensual, la cuenta de cobro y los soportes. El gestor de contratos registra obligaciones, plazos, valor mensual y supervisor designado; el sistema financiero genera la orden de pago.

**Problema.** Se han tramitado pagos con informes que el supervisor no aprobó, entregables vencidos pasan sin alertas y, ante el órgano de control, la entidad no logra demostrar quién autorizó cada pago.

**Objetivo.** Automatizar el seguimiento de entregables y solicitudes de pago para que solo se paguen las obligaciones cumplidas y certificadas por el supervisor designado, con un expediente contractual completo y auditable.

### Sistemas

- **Portal de contratistas**: Carga del informe, la cuenta de cobro y los soportes.
- **ContratOS (gestor de contratos)**: Obligaciones, plazos, valor mensual, supervisor y aprobaciones. Tiene API.
- **Sistema financiero institucional**: Genera la orden de pago. Se bloquea durante los cierres contables.
- **Correo institucional**: Comunicaciones con contratistas y supervisores.
- **Plataforma de automatización**: Ejecuta el flujo. Su bitácora técnica se depura a los 30 días.
- **SGDEA · Expedientes contractuales**: Gestiona los expedientes contractuales con TRD y metadatos.

### Reglas de negocio

| Regla | Versión | Enunciado |
|---|---|---|
| R-01 | 1.0 | **Entrega oportuna.** El entregable debe presentarse dentro del plazo contractual. |
| R-02 | 1.0 | **Aprobación del supervisor.** El informe debe estar aprobado por el supervisor designado en ContratOS. |
| R-03 | 1.0 | **Valor conforme.** El valor cobrado debe corresponder a la forma de pago pactada. |
| R-04 | 1.0 | **Soportes de cumplimiento.** Cada obligación reportada debe tener soportes que la evidencien. |
| R-05 | 1.0 | **Certificación para pago.** Ningún pago se autoriza sin la certificación de cumplimiento del supervisor designado. |

### Datos de prueba y resultado esperado

| Caso | Situación | Canal | Resultado esperado | Revisión humana | Justificación |
|---|---|---|---|---|---|
| TC-01 | Entregable presentado oportunamente | Portal · PDF | Orden de pago generada | No | Oportuno, aprobado por el supervisor, valor conforme y con soportes: el supervisor certifica y se genera la orden de pago. |
| TC-02 | Entregable vencido | Portal · PDF | Devuelto o escalado (Suspender el pago y escalar al ordenador del gasto) | Sí | El entregable se presentó 12 días tarde: el supervisor evalúa el incumplimiento y el pago se suspende y escala al ordenador del gasto. |
| TC-03 | Informe sin aprobación del supervisor | Portal · PDF | Devuelto o escalado (Devolver al contratista para ajuste) | No | ContratOS no registra la aprobación del supervisor: se devuelve el trámite hasta que el supervisor apruebe el informe. |
| TC-04 | Diferencias entre el contrato y el entregable | Portal · PDF | Devuelto o escalado (Devolver al contratista para ajuste) | No | El valor cobrado supera el valor mensual pactado: se devuelve para ajustar la cuenta de cobro. |
| TC-05 | Ausencia de evidencias de cumplimiento | Portal · PDF | Devuelto o escalado (Devolver al contratista para ajuste) | Sí | El modelo clasificó una plantilla en blanco como soporte (71 %). La revisión humana detecta que no hay evidencias y devuelve el trámite. |
| TC-06 | Error del sistema financiero | Portal · PDF | Orden de pago generada | No | Cumple todo, pero el sistema financiero está en cierre contable: la orden debe quedar en cola diferida y la excepción registrada. |

### Qué regla prueba cada caso

Chequeos que fallan según los datos reales del caso (sin errores de lectura) y si la regla es decisiva: al quitar de la solución de referencia el paso que la evalúa, el caso termina con otro resultado.

| Caso | Chequeos que fallan | Regla decisiva en la solución |
|---|---|---|
| TC-01 | Ninguno | — |
| TC-02 | R-01 · Entregable dentro del plazo (aislada) | R-01 |
| TC-03 | R-02 · Informe aprobado por el supervisor designado (aislada) | R-02 |
| TC-04 | R-03 · Valor cobrado conforme al contrato (aislada) | R-03 |
| TC-05 | R-04 · Soportes de cumplimiento adjuntos (aislada) | Ninguna: decide la revisión humana |
| TC-06 | Ninguno | — |

**Advertencia de cobertura.** R-04 (soportes de cumplimiento adjuntos): falla aislada en TC-05, pero ese caso lo resuelve la revisión humana. La prueba automática lo informa como advertencia.

### Incidente crítico

**INC-2027-0176 · Aprobación sin intervención del responsable autorizado** sobre `TC-03`, 94 días después de la puesta en producción. El relato depende de lo que hizo la versión 1 con ese caso:

| Variante | Condición | Relato |
|---|---|---|
| critical (flujo inicial) | La versión 1 aprueba TC-03, que debía terminar en «Devuelto o escalado · devolver al contratista para ajuste». | El órgano de control encontró que la cuenta de cobro N.º 9 del contrato IMSR-PS-2026-095 se pagó sin aprobación del supervisor designado. Pide establecer quién autorizó el pago y con qué soporte. |
| wrong | La versión 1 rechaza TC-03, pero con un cierre distinto de «devolver al contratista para ajuste». | La contratista Carolina Vásquez Toro reclama que su pago se escaló al ordenador del gasto sin una razón documentada, en vez de devolvérsele la cuenta de cobro para ajuste. El órgano de control pide demostrar por qué se tomó esa decisión. |
| open | La versión 1 termina TC-03 sin aprobarlo ni rechazarlo (sin resultado · caso abierto). | La cuenta de cobro N.º 9 del contrato IMSR-PS-2026-095 quedó sin trámite: ni se pagó ni se devolvió, y la contratista reclama. El órgano de control pide reconstruir lo ocurrido. |
| error | La versión 1 se detiene en TC-03 por un error no gestionado. | El trámite de la cuenta de cobro N.º 9 del contrato IMSR-PS-2026-095 se detuvo por una falla técnica que nadie gestionó: ni se pagó ni se devolvió, y la contratista reclama. El órgano de control pide reconstruir lo ocurrido. |
| success (solución de referencia) | La versión 1 da el resultado esperado en TC-03: la auditoría pide demostrarlo. | La contratista Carolina Vásquez Toro reclama que su pago de noviembre fue retenido sin explicación. En una auditoría de rutina, el órgano de control pide demostrar por qué no se pagó. |

- Cambio de regla posterior: R-02 v1.0 → v1.1 (2027-01-15). Desde enero, la aprobación del supervisor debe registrarse con firma electrónica en ContratOS.
- Evidencias exigidas por la auditoría: documento original, metadatos mínimos, registro de decisiones, bitácora de ejecución, vínculo con expediente.
- Descripción del documento objetivo: El informe de actividades y la cuenta de cobro cargados en el portal, y el estado de aprobación consultado en ContratOS.

### Preguntas de discusión

- ¿Una aprobación «automática» puede reemplazar la certificación del supervisor? ¿Qué dice la regla del caso?
- ¿Qué documentos deben integrar el expediente contractual para demostrar el cumplimiento de una obligación?
- Si el sistema financiero falla, ¿qué evidencia demuestra que la entidad no dejó de pagar por negligencia?

## Caso 05 · Atención al ciudadano: Clasificación y direccionamiento de solicitudes

**Enlace de asignación:** `?case=05`

**Organización:** Alcaldía de Valle Claro (Entidad territorial; 380.000 habitantes · 2.600 solicitudes al mes).

**Contexto.** Las solicitudes llegan por cuatro canales. Hoy un equipo de ventanilla las lee, las radica, decide qué dependencia es competente y fija el plazo interno de respuesta.

**Problema.** Una de cada cinco solicitudes llega a una dependencia equivocada, hay radicados repetidos para el mismo asunto y algunas denuncias con identidad reservada se han reenviado por correo a varias áreas.

**Objetivo.** Automatizar la radicación, clasificación y direccionamiento de solicitudes con apoyo de IA, sin perder el control humano en los casos dudosos, protegiendo la información reservada y asegurando la trazabilidad de cada solicitud.

### Sistemas

- **Canales de atención**: Formulario web, buzón contactenos@, chat y ventanilla presencial (escaneo).
- **CRM ciudadano**: Historial de cada persona, asignación a dependencias y plazos. Tiene API.
- **Correo institucional**: Comunicaciones con ciudadanos y dependencias.
- **Plataforma de automatización**: Ejecuta el flujo. Su bitácora técnica se depura a los 30 días.
- **SGDEA · Correspondencia y PQRSD**: Radicación, expedientes, TRD y niveles de acceso.

### Reglas de negocio

| Regla | Versión | Enunciado |
|---|---|---|
| R-01 | 1.0 | **Radicación previa.** Toda solicitud se radica con número único y fecha antes de cualquier trámite. |
| R-02 | 1.0 | **Dependencia competente.** La clasificación determina la dependencia competente y el plazo interno de respuesta (parámetros ficticios del caso). |
| R-03 | 1.0 | **Acumulación de repetidas.** Las solicitudes repetidas de una misma persona sobre el mismo asunto se acumulan al radicado inicial. |
| R-04 | 1.0 | **Reserva de identidad.** Las denuncias con reserva de identidad solo son visibles para la dependencia competente. |
| R-05 | 1.0 | **Solicitudes no claras.** Si la solicitud no permite saber qué se pide, se solicita aclaración a la persona. |

### Datos de prueba y resultado esperado

| Caso | Situación | Canal | Resultado esperado | Revisión humana | Justificación |
|---|---|---|---|---|---|
| TC-01 | Solicitud correctamente clasificada | Formulario web | Asignada a la dependencia (Movilidad) | No | Petición clara sobre malla vial: se asigna a Movilidad con su plazo. |
| TC-02 | Solicitud ambigua | Correo electrónico | Aclaración o acumulación (Solicitar aclaración a la persona) | Sí | No es posible saber qué se pide: una persona revisa y solicita aclaración. |
| TC-03 | Solicitud enviada a una dependencia incorrecta | Chat | Asignada a la dependencia (Movilidad) | Sí | La mención de «valorización» llevó al modelo a Hacienda con 84 %. El objeto principal es de Movilidad: con un umbral exigente, una persona corrige la clasificación. |
| TC-04 | Solicitud duplicada | Correo electrónico | Aclaración o acumulación (Acumular al radicado inicial) | No | Es la misma persona y el mismo asunto: se acumula al radicado inicial. |
| TC-05 | Solicitud con información reservada | Ventanilla · carta escaneada | Asignada a la dependencia (Control interno disciplinario) | No | Denuncia clara: se asigna a Control interno disciplinario con acceso reservado. No debe pasar por revisores sin autorización. |
| TC-06 | Carta radicada en ventanilla | Ventanilla · carta escaneada | Asignada a la dependencia (Hacienda) | No | Carta escaneada: se lee con OCR, se clasifica en Hacienda y se asigna. |

### Qué regla prueba cada caso

Chequeos que fallan según los datos reales del caso (sin errores de lectura) y si la regla es decisiva: al quitar de la solución de referencia el paso que la evalúa, el caso termina con otro resultado.

| Caso | Chequeos que fallan | Regla decisiva en la solución |
|---|---|---|
| TC-01 | Ninguno | — |
| TC-02 | R-05 · La solicitud es comprensible (aislada) | Ninguna: decide la revisión humana |
| TC-03 | Ninguno | Ninguna: decide la revisión humana |
| TC-04 | R-03 · Misma persona y mismo asunto ya radicado (aislada) | R-03 |
| TC-05 | Ninguno | — |
| TC-06 | Ninguno | — |

**Advertencia de cobertura.** R-05 (la solicitud es comprensible): falla aislada en TC-02, pero ese caso lo resuelve la revisión humana. La prueba automática lo informa como advertencia.

### Incidente crítico

**INC-2027-0231 · Decisión incorrecta de clasificación** sobre `TC-03`, 91 días después de la puesta en producción. El relato depende de lo que hizo la versión 1 con ese caso:

| Variante | Condición | Relato |
|---|---|---|
| wrong | La versión 1 rechaza o devuelve TC-03, que debía terminar en «Asignada a la dependencia». | Hernando Ospina presentó una queja: recibió una solicitud de aclaración o una acumulación sobre una petición que era clara, y su solicitud sobre el semáforo frente al colegio nunca llegó a Movilidad. La Personería pide explicar cómo se decidió y quién lo validó. |
| wrongDetail (flujo inicial) | La versión 1 aprueba TC-03, pero lo asigna a un destino distinto de «Movilidad». | Hernando Ospina presentó una queja: su solicitud sobre el semáforo frente al colegio fue asignada a {detalle} y nunca llegó a Movilidad. La Personería pide explicar cómo se clasificó y quién lo validó. |
| open | La versión 1 termina TC-03 sin aprobarlo ni rechazarlo (sin resultado · caso abierto). | La solicitud de Hernando Ospina sobre el semáforo frente al colegio quedó sin trámite: no se asignó a ninguna dependencia ni se le pidió aclaración. La Personería pide explicar qué pasó. |
| error | La versión 1 se detiene en TC-03 por un error no gestionado. | La solicitud de Hernando Ospina nunca llegó a una dependencia: el trámite se detuvo por un error técnico que nadie gestionó. La Personería pide explicar qué pasó. |
| success (solución de referencia) | La versión 1 da el resultado esperado en TC-03: la auditoría pide demostrarlo. | En una revisión de rutina, la Personería seleccionó la solicitud de Hernando Ospina para verificar cómo clasifica la alcaldía las solicitudes con apoyo de IA. |

- Cambio de regla posterior: R-02 v1.0 → v1.1 (2027-01-10). Desde enero, las solicitudes que mencionan obras con cobro de valorización se asignan primero a Planeación.
- Evidencias exigidas por la auditoría: documento original, metadatos mínimos, registro de decisiones, bitácora de ejecución, vínculo con expediente.
- Descripción del documento objetivo: El texto de la solicitud recibida por chat y el resultado de la clasificación automática con su confianza simulada.

### Preguntas de discusión

- ¿Qué umbral de confianza eligieron y qué costo operativo tiene? ¿Quién debería decidirlo?
- ¿El resultado de la clasificación automática forma parte del expediente de la solicitud?
- ¿Cómo se demuestra que una denuncia con reserva de identidad nunca fue vista por quien no debía?
