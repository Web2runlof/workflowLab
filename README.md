# FLOWLAB · Intelligent Automation Simulator

**Diseña. Automatiza. Ejecuta. Demuestra.**

Simulador web de automatizaciones empresariales para la sesión 04 «Automatización inteligente» del Diplomado de la Universidad de La Salle (Prof. Sergio Gómez Flórez). Cada grupo completa un flujo de automatización, lo ejecuta contra seis casos de prueba, inspecciona las evidencias que produjo y, tres meses después en la simulación, responde una auditoría con lo que su diseño realmente conservó.

> Automatizar un proceso es fácil. Demostrar que se ejecutó correctamente es otra historia.

- Acceso libre, sin registro, sin claves API ni servicios externos de pago.
- Aplicación estática (SPA) compatible con GitHub Pages. El avance de cada grupo se guarda en su navegador.
- OCR, IDP y clasificación por IA, tiempos, costos y resultados operativos son **simulados** con datos de prueba reproducibles.

## Recorrido (30 minutos)

| Etapa | Tiempo | Pantalla |
|---|---:|---|
| Comprender el caso | 3 min | Dossier del caso: contexto, proceso actual, sistemas, reglas versionadas, riesgos y datos de prueba |
| Diseñar la automatización | 9 min | Editor de nodos (React Flow) con flujo inicial de 3 a 4 componentes |
| Ejecutar y analizar | 6 min | Execution Center (animación, línea de tiempo, inspector) y Evidence Center |
| Resolver el incidente | 7 min | Production Incident: solicitud de auditoría, registros conservados, reconstrucción y versión 2 |
| Socializar | 5 min | Dashboard, informe en PDF y vista de presentación de un minuto |

El cronómetro es orientativo: nunca bloquea la actividad.

## Casos

| Enlace | Caso | Incidente |
|---|---|---|
| `?case=01` | Gestión financiera · facturas de proveedores | Pago duplicado |
| `?case=02` | Gestión humana · vinculación de trabajadores | Acceso indebido a documentos |
| `?case=03` | Gestión académica · requisitos de matrícula | Error de integración y pérdida de registros |
| `?case=04` | Gestión contractual · entregables y pagos | Aprobación sin el responsable autorizado |
| `?case=05` | Atención al ciudadano · clasificación de solicitudes | Decisión incorrecta de clasificación |

Detalle completo en [docs/ESCENARIOS.md](docs/ESCENARIOS.md).

## Modo docente

Abra `?mode=instructor` y escriba la clave del docente (también puede entrar directo con `?mode=instructor&k=<clave>`; la clave se quita de la barra de direcciones). La clave se recuerda solo mientras la pestaña esté abierta (`sessionStorage`) y el botón «Cerrar el modo docente» la olvida. La portada no muestra ningún enlace al modo docente.

Permite consultar los cinco escenarios y sus resultados esperados, todas las variantes del relato del incidente con la condición que activa cada una, copiar los enlaces de asignación, ver las reglas de evaluación y una posible solución de cada caso, importar los JSON exportados por los grupos (la clasificación se recalcula con el motor), consultar las preguntas de discusión y abrir o reiniciar una demostración.

**La clave es solo disuasiva.** FLOWLAB es una aplicación estática: los escenarios, las soluciones y los resultados esperados viajan en el paquete JavaScript que descarga cualquier navegador, y el código guarda solo la huella de la clave. Sirve para que un estudiante no entre por accidente, no para proteger información. Para cambiar la clave, compile con `VITE_INSTRUCTOR_KEY=<nueva clave> npm run build` (o defina esa variable en el flujo de GitHub Actions).

GitHub Pages no tiene servidor: la asignación de casos no es exclusiva entre dispositivos y la coordina el docente. No hay sincronización multiusuario ni rankings globales.

## Instalación local

Requiere Node.js 20 o superior.

```bash
git clone https://github.com/Web2runlof/workflowLab.git
cd workflowLab
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173/dev.html
```

## Compilación y pruebas

```bash
npm test           # pruebas del motor, del incidente, de la cobertura de reglas y del cuadrante (vitest)
npm run build      # compila a dist/ y actualiza la versión compilada de la raíz
npm run preview    # sirve dist/ en http://localhost:4173
```

## Publicación en GitHub Pages

En cada push a `main`, el flujo `.github/workflows/deploy.yml` prueba y compila la aplicación, y deja la versión compilada en dos lugares:

- en la **raíz de `main`** (`index.html`, `assets/`, `brand/`, `favicon.svg`);
- en la rama **`gh-pages`** (solo el contenido de `dist/`).

Por eso el sitio funciona con cualquiera de las dos fuentes de **Settings → Pages → Deploy from a branch**: `main / (root)` o `gh-pages / (root)`. La aplicación queda en `https://web2runlof.github.io/workflowLab/`.

**`docs/` no se publica.** La rama `gh-pages` solo recibe `dist/`. Con la fuente `main / (root)`, GitHub Pages procesa el sitio con Jekyll y `_config.yml` excluye `docs/`, `src/`, `scripts/`, `public/` y los archivos de herramientas; por eso la raíz no lleva `.nojekyll`. Tenga en cuenta que, si el repositorio es público, `docs/ESCENARIOS.md` (con las soluciones) sigue visible en github.com: para ocultarlo del todo, el repositorio debe ser privado o el documento debe guardarse en otro lugar.

Importante: el `index.html` de la raíz es generado; no lo edite. La entrada de desarrollo es `dev.html`, y `npm run build` regenera la raíz con `scripts/publish-root.sh`.

La configuración usa `base: './'` y navegación por hash (`#/editor`), así que funciona en cualquier subcarpeta sin reglas de reescritura.

## Logotipo institucional

El logotipo de la Universidad de La Salle no se recrea. Para mostrarlo, agregue el archivo oficial con fondo transparente en `public/brand/lasalle.png`. Mientras no exista, la interfaz muestra solo el nombre de la institución.

## Arquitectura

```
src/
  engine/            Motor independiente de la interfaz (validación, simulación, evidencias, puntuación, incidente) + pruebas
  data/scenarios/    Cinco escenarios en JSON: datos de prueba, reglas, resultados esperados, flujo inicial, solución e incidente
  state/             Sesión persistida en localStorage (zustand) y cálculos derivados
  screens/           Landing, caso, editor, ejecución, evidencias, incidente, resultados, presentación, informe, docente, fundamentos
  components/        Barra de etapas, nodos y conexiones del lienzo, controles
  visuals/           Ecosistema isométrico, cuadrante, regla de puntuación, diagrama estático del flujo
  styles/            Sistema de diseño propio en CSS
docs/                Escenarios, motor de simulación y reglas de evaluación
```

Stack: React 19, TypeScript, Vite, React Flow (`@xyflow/react`), Motion, Lucide, Zustand y CSS propio. Tipografías Manrope y Geist Mono empaquetadas localmente.

- [docs/MOTOR.md](docs/MOTOR.md): cómo se interpreta y ejecuta un flujo, custodia de evidencias e incidente.
- [docs/EVALUACION.md](docs/EVALUACION.md): reglas de puntuación y diagnóstico.

## Exportación e importación

Desde el menú de la sesión se exporta la sesión completa en JSON y se puede importar después en cualquier navegador. El informe se descarga con «Imprimir o guardar como PDF».

## Referentes conceptuales

ISO 15489, ISO/TR 26122, ISO 16175, ISO 30301, BPMN y DMN (OMG) y la *Hoja de ruta para la gestión de documentos electrónicos en el marco de la automatización* del Archivo General de la Nación de Colombia. La aplicación no cita textualmente sus numerales ni deriva de ellos obligaciones específicas. Ver la sección «Fundamentos» de la aplicación.

## Licencia y créditos

Contenido y código bajo [Creative Commons Atribución 4.0 Internacional (CC BY 4.0)](LICENSE). Recursos de terceros en [ATTRIBUTIONS.md](ATTRIBUTIONS.md).

Diseñado y creado por: [Sergio Gómez Flórez](https://www.linkedin.com/in/sergio-gomez-florez/).
