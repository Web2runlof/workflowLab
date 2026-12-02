# Reglas de evaluación

La puntuación máxima es de 100 puntos. Se calcula con reglas transparentes y reproducibles a partir del comportamiento real del flujo frente a los seis casos de prueba. No premia la cantidad de componentes ni penaliza la ausencia de una tecnología específica.

Las dimensiones 1 a 5 se calculan con la **versión 1** del flujo, la que estuvo «en producción». La versión 2 se muestra como proyección y solo aporta puntos dentro de la respuesta al incidente.

| Dimensión | Puntos | Cálculo |
|---|---:|---|
| Solución al problema de negocio | 20 | Proporción de casos con el resultado esperado. Decisión correcta con cierre o destino distinto: 60 %. Aprobado sin ejecutar la acción en el sistema de negocio: 75 %. Si un dato extraído con error llega al sistema de negocio, el caso no cuenta como acierto. |
| Eficiencia de la automatización | 15 | 9 puntos por procesamiento directo de los casos que no requerían intervención humana. 6 puntos por un diseño sin automatizaciones innecesarias: OCR o extracción sobre datos estructurados, validaciones repetidas, componentes desconectados o RPA donde había una API. |
| Calidad de datos y decisiones | 15 | 7 puntos por revisión humana donde el riesgo la exige, 5 por evitar que datos extraídos con error lleguen al sistema de negocio y 3 por aprobaciones del responsable autorizado. Las decisiones contradictorias restan. |
| Gestión de excepciones | 15 | Sobre los casos con excepciones: 8 puntos por resolverlas por una ruta controlada, 4 por registrarlas como evidencia y 3 por comunicar los rechazos al solicitante. |
| Gestión documental y evidencias | 25 | Cobertura ponderada de nueve requisitos: documento original, metadatos mínimos, bitácora, decisiones (con versión de regla y actor), excepciones, vínculo con expediente, transferencia al SGDEA, integridad y control de acceso. Cada caso define sus pesos. Lo capturado sin transferir al SGDEA vale la mitad. Restan la captura indiscriminada (metadatos innecesarios o todo el tráfico técnico), el envío de información reservada por correo y la revisión por roles sin acceso autorizado. |
| Respuesta al incidente crítico | 10 | 5 puntos por respuestas sustentadas en los registros conservados, 2 por identificar las brechas y 3 si la versión 2 conservaría las evidencias exigidas. |

## Diagnóstico

- **Eficiencia operativa** = (solución + eficiencia + calidad) / 50 × 100.
- **Capacidad probatoria** = (evidencias + incidente) / 35 × 100. Antes del incidente: evidencias / 25 × 100.

| Categoría | Condición |
|---|---|
| Automatización gobernada | Eficiencia ≥ 75 y capacidad probatoria ≥ 75 |
| Automatización controlada | Ambas ≥ 50 |
| Automatización funcional | Eficiencia ≥ 50 y capacidad probatoria < 50 |
| Automatización frágil | Eficiencia < 50 |

## Respuestas abiertas

La explicación escrita del incidente y las tres preguntas finales quedan registradas en el informe y en el JSON de la sesión para revisión del docente. No se califican automáticamente.

## Referencias de calibración

| Caso | Flujo inicial | Solución de referencia (antes del incidente) |
|---|---:|---:|
| 01 · Gestión financiera | 25,1 · frágil | 90 · gobernada |
| 02 · Gestión humana | 35,4 · funcional | 90 · gobernada |
| 03 · Gestión académica | 29,7 · funcional | 90 · gobernada |
| 04 · Gestión contractual | 23,0 · frágil | 90 · gobernada |
| 05 · Atención al ciudadano | 25,0 · frágil | 90 · gobernada |

Con el incidente resuelto correctamente, la solución de referencia alcanza 100 puntos. Las pruebas automáticas (`npm test`) verifican estos valores.
