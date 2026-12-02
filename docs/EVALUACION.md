# Reglas de evaluación

La puntuación máxima es de 100 puntos. Se calcula con reglas transparentes y reproducibles a partir del comportamiento real del flujo frente a los seis casos de prueba. No premia la cantidad de componentes ni penaliza la ausencia de una tecnología específica.

Las dimensiones 1 a 5 se calculan con la **versión 1** del flujo, la que estuvo «en producción». La versión 2 se muestra como proyección y solo aporta puntos dentro de la respuesta al incidente.

| Dimensión | Puntos | Cálculo |
|---|---:|---|
| Solución al problema de negocio | 20 | Proporción de casos con el resultado esperado. Decisión correcta con cierre o destino distinto: 60 %. Aprobado sin ejecutar la acción en el sistema de negocio: 75 %. Si un dato extraído con error llega al sistema de negocio, el caso no cuenta como acierto. |
| Eficiencia de la automatización | 15 | 9 puntos por procesamiento directo **correcto**: entre los casos que no requerían intervención humana, solo cuentan los que terminaron sin error, con el resultado y el cierre esperados y sin revisión humana. Un caso aprobado por error no es procesamiento directo. 6 puntos por un diseño sin automatizaciones innecesarias: OCR o extracción sobre datos estructurados, validaciones repetidas, componentes desconectados o RPA donde había una API. Si el flujo aprueba todos los casos, la dimensión se limita a 9 de 15. |
| Calidad de datos y decisiones | 15 | 7 puntos por revisión humana donde el riesgo la exige, 5 por evitar que datos extraídos con error lleguen al sistema de negocio y 3 por aprobaciones del responsable autorizado. Las decisiones contradictorias restan. |
| Gestión de excepciones | 15 | Sobre los casos con excepciones: 8 puntos por resolverlas por una ruta controlada, 4 por registrarlas como evidencia y 3 por comunicar los rechazos al solicitante. |
| Gestión documental y evidencias | 25 | Cobertura ponderada de nueve requisitos: documento original, metadatos mínimos, bitácora, decisiones (con versión de regla y actor), excepciones, vínculo con expediente, transferencia al SGDEA, integridad y control de acceso. Cada caso define sus pesos. Lo capturado sin transferir al SGDEA vale la mitad. Restan la captura indiscriminada (metadatos innecesarios o todo el tráfico técnico), el envío de información reservada por correo y la revisión por roles sin acceso autorizado. |
| Respuesta al incidente crítico | 10 | 5 puntos por respuestas sustentadas en los registros conservados, 2 por identificar las brechas y 3 si la versión 2 conservaría las evidencias exigidas. Mientras el grupo no responda la auditoría, la dimensión figura como **pendiente** (no como 0 definitivo) en Resultados, Presentación e Informe, y la puntuación se muestra sobre 90. |

## Diagnóstico

- **Eficiencia operativa** = (solución + eficiencia + calidad) / 50 × 100.
- **Capacidad probatoria** = (evidencias + incidente) / 35 × 100. Antes del incidente: evidencias / 25 × 100.

Cortes en 50 y 75. El cuadrante dibuja las zonas con exactamente estas condiciones (`categorize()`), y una prueba verifica que ninguna etiqueta del gráfico quede sobre una zona de otra categoría.

| Categoría | Condición | Ubicación en el cuadrante | Qué significa |
|---|---|---|---|
| Automatización gobernada | Eficiencia ≥ 75 y capacidad probatoria ≥ 75 | Arriba a la derecha (esquina) | Eficiente y demostrable. |
| Automatización controlada | Ambas ≥ 50, sin que las dos lleguen a 75 | Banda en «L» alrededor de la gobernada | Resuelve y documenta, con brechas por cerrar. |
| Automatización funcional | Eficiencia ≥ 50 y capacidad probatoria < 50 | Abajo a la derecha | Funciona, pero no demuestra. |
| Automatización documentada | Eficiencia < 50 y capacidad probatoria ≥ 50 | Arriba a la izquierda | Demuestra lo que hizo, pero no resuelve el problema. |
| Automatización frágil | Ambas < 50 | Abajo a la izquierda | No resuelve ni demuestra. |

## Respuestas abiertas

La explicación escrita del incidente y las tres preguntas finales quedan registradas en el informe y en el JSON de la sesión para revisión del docente. No se califican automáticamente.

## Referencias de calibración

Valores calculados por el motor (diciembre de 2026). Entre paréntesis, eficiencia operativa / capacidad probatoria. «Variante» es el relato del incidente que produce el flujo inicial.

| Caso | Flujo inicial | Eficiencia del flujo inicial (de 15) | Variante del incidente | Solución de referencia (antes del incidente) | Solución con el incidente resuelto |
|---|---:|---:|---|---:|---:|
| 01 · Gestión financiera | 20,6 · frágil (39/0) | 8,3 | error | 90 · gobernada | 100 |
| 02 · Gestión humana | 29,4 · funcional (54/0) | 9 | exposure | 90 · gobernada | 100 |
| 03 · Gestión académica | 26,1 · frágil (49/0) | 9,6 | error | 90 · gobernada | 100 |
| 04 · Gestión contractual | 18,5 · frágil (33/0) | 8,3 | critical | 90 · gobernada | 100 |
| 05 · Atención al ciudadano | 22,8 · frágil (43/0) | 8,3 | wrongDetail | 90 · gobernada | 100 |

Criterios que verifican las pruebas automáticas (`npm test`):

- los flujos iniciales quedan en frágil o funcional y por debajo de 45 puntos;
- las soluciones de referencia obtienen 90 puntos antes del incidente y 100 con el incidente resuelto;
- un flujo que aprueba todos los casos no supera 9 de 15 en eficiencia (por ejemplo, el flujo inicial del caso 04 pasó de 12,8 a 8,3).

Cambios frente a la calibración anterior: los flujos iniciales bajan entre 2,2 y 6 puntos, sobre todo porque su procesamiento directo ya no cuenta los casos resueltos con un resultado equivocado.
