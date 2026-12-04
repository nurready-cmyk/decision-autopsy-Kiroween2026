**▶ [Ver el video de demostración](https://youtu.be/YfSWUcXF7R4)**

[![Decision Autopsy — Legacy Decision Parity & Evidence Engine](docs/banner-title.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Tu nuevo sistema puede tomar la decisión equivocada en silencio — Decision Autopsy muestra dónde y cuánto dinero está en riesgo](docs/banner-value.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Abrir la demo en vivo](docs/banner-open.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[English](README.md) · [Русский](README.ru.md) · **Español** · [中文](README.zh.md)

[![tests](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml/badge.svg)](https://github.com/nurready-cmyk/decision-autopsy-Kiroween2026/actions/workflows/test.yml)

*Este proyecto fue creado por Nurlan Dyussembayev especialmente para Kiroween 2026 y no se ha utilizado en ningún otro lugar.*

**[🔆 Abrir la demo en vivo](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)** · [El problema](#-el-problema) · [Dinero en riesgo](#-cuánto-dinero-está-en-riesgo) · [Cómo funciona](#-cómo-funciona) · [La tabla revivida](#-la-tecnología-revivida-una-tabla-de-decisión-viva) · [Pruebas](#-compruébalo-tú-mismo) · [Hecho con Kiro](#-cómo-lo-construimos-con-kiro) · [Trabajemos juntos](#-trabajemos-juntos)

Categoría: **Resurrection** &nbsp;·&nbsp; Estado: demo de hackathon (no es un producto terminado) &nbsp;·&nbsp; 151 pruebas pasan &nbsp;·&nbsp; Licencia MIT

---

## 🎯 El problema

Las empresas reemplazan software antiguo por software nuevo todo el tiempo. El sistema nuevo se ve más rápido y más limpio. Pero cuando se reescribe el código, **también se reescriben las reglas de negocio** — y a veces una de ellas se rompe en silencio.

El sistema nuevo puede pasar todas las pruebas técnicas y aun así tomar la **decisión de negocio equivocada**. Normalmente nadie lo verifica — y el error queda oculto hasta que cuesta dinero.

Aquí está el **mismo cliente**, visto por **ambos** sistemas:

| | 🏛️ Sistema antiguo | 🆕 Sistema nuevo |
|---|---|---|
| El cliente ya debe | $92,000 | $92,000 |
| Nuevo pedido | $15,000 | $15,000 |
| Qué cuenta | la deuda **+ el nuevo pedido** | **solo la deuda** (ignora el nuevo pedido) |
| Total que comprueba | **$107,000** | **$92,000** |
| Límite de crédito | $100,000 | $100,000 |
| **Decisión** | ⛔ **RETENER** (correcto) | ✅ **ENVIAR** (incorrecto) |

Nada falló. No apareció ningún error. El sistema nuevo simplemente, con total confianza, aprobó un pedido que debería haber detenido.

![La pantalla de análisis: los dos motores llegan a decisiones diferentes, con el dinero en riesgo](docs/screenshots/analysis.png)

## 💸 Cuánto dinero está en riesgo

Una decisión equivocada es un problema. Cientos de ellas son un desastre. **Batch Check** procesa un lote entero de pedidos por ambos sistemas a la vez y muestra el resultado de negocio en números claros: cuántas decisiones cambiarían y **cuánto dinero pone eso en riesgo**. Pega los pedidos, **elige un archivo CSV** (se lee en tu navegador — no se sube nada) o **descarga una plantilla**; una quinta columna opcional comprueba la decisión de tu propio sistema contra la tabla heredada. Cuando esas decisiones externas están presentes, un panel de **causa de la muerte** deduce qué comportamiento simple es coherente con todas ellas (por ejemplo, ignorar el valor del envío) y ofrece el conjunto más pequeño de pedidos de sondeo para separar los candidatos supervivientes (y avisa cuando ninguno de los pedidos de sondeo probados separa a dos de ellos) — expresado como «coherente con N de N», nunca como prueba.

![Batch Check: 24 pedidos, 5 decisiones cambiarían, $92,500 en riesgo](docs/screenshots/batch-check.png)

Este es el corazón del producto: no "reescribimos algo de código", sino **"salir a producción tal cual liberaría $92,500 que deberían haberse retenido".**

## 💡 Cómo funciona

Tres pasos simples — y el resultado se entiende sin ninguna formación técnica:

1. **Introduce un pedido** (o carga el ejemplo listo / un lote entero).
2. **Se actualiza mientras escribes.** Ambos motores se recalculan automáticamente en cada cambio — sin botón que pulsar (hay un botón “Ejecutar” si lo prefieres).
3. **Ve las dos decisiones lado a lado** — con la razón exacta de la diferencia y el dinero en riesgo.

```mermaid
flowchart LR
    A[Un pedido] --> B["Motor heredado<br/>lee la tabla de decisión"]
    A --> C["Motor moderno<br/>tiene un defecto oculto"]
    B --> D{"Compara decisiones<br/>y evidencia"}
    C --> D
    D --> E["Veredicto claro<br/>+ dinero en riesgo<br/>+ pruebas"]
```

Los dos motores nunca ven el trabajo del otro. Un paso de comparación aparte explica la diferencia **a partir de lo que realmente ocurrió** — ninguna IA externa ni generativa toma decisión alguna.

## 🔎 La tecnología revivida: una tabla de decisión viva

Las tablas de decisión nunca desaparecieron — hoy siguen vivas en estándares como DMN. Lo que Decision Autopsy revive es la tabla más antigua, de texto plano y **una columna por regla**, al estilo de la familia DETAB de los años 60 (DETAB-X, presentada en 1962 por el Systems Group de CODASYL; más tarde el preprocesador DETAB/65 compilaba esas tablas a COBOL): la sencilla hoja de reglas de sí/no (Y / N / –) de los primeros sistemas empresariales. Está **inspirada en ese estilo, no es una reproducción auténtica**, y no ejecuta ningún COBOL histórico. No solo dibujamos una imagen de ella — la aplicación **la lee de un archivo y la ejecuta directamente**, y puedes ver exactamente qué regla se activó.

![La tabla de decisión, leída de un archivo y ejecutada, con la regla coincidente resaltada](docs/screenshots/decision-table.png)

Incluso puedes **reescribir las reglas tú mismo** dentro de la aplicación y ver cómo cambian las decisiones — la prueba de que es un motor real y general, no lógica programada a mano para un solo ejemplo. Eso también lo hace útil para empresas cuyas reglas solo viven en papel o en la cabeza de alguien: escribe la regla como una tabla y comprueba si el software nuevo todavía la sigue.

## ▶️ Ejecutar en local

Es un sitio estático — sin compilación ni dependencias. Desde la carpeta del proyecto, sírvelo por HTTP y ábrelo en el navegador:

```
python3 -m http.server 8000
```

Luego abre **http://localhost:8000**. Sirve cualquier servidor de archivos estáticos; debe servirse por HTTP (no abrirse como ruta `file://`) para que el navegador cargue los módulos ES y obtenga la tabla de decisión con `fetch` bajo la Content-Security-Policy estricta.

Ejecuta todo el conjunto de pruebas con:

```
node --test        # 151 pruebas, el ejecutor integrado de Node, sin dependencias
```

## ⏱ Recorrido para el jurado en 60 segundos

¿Con poco tiempo? Un botón de **tour de 60 segundos** en la app recorre estas cinco vistas por ti. O hazlo a mano:

1. **Analysis** abre con el escenario GOLDEN: heredado **RETENER**, moderno **ENVIAR**, **$15,000 en riesgo**, con una causa raíz de una línea en lenguaje claro arriba. Cambia cualquier importe — el veredicto se actualiza mientras escribes.
2. **Batch Check → Load sample batch → Run batch:** 24 pedidos, 5 decisiones cambian, **$92,500 en riesgo**. Añade una 5.ª columna (`HOLD` o `SHIP`) para comprobar *tu propio* sistema contra la tabla heredada en lugar del motor de demostración.
3. **Decision Table:** las reglas se leen de un archivo y se ejecutan, con la regla coincidente resaltada. Edita una regla y observa cómo Analysis y Batch Check la siguen.
4. **Evidence:** exactamente qué leyó, calculó y decidió cada motor, lado a lado.
5. **Test Lab:** cada escenario por los motores reales, más un barrido de 1.000 pedidos junto al límite con el contraejemplo más pequeño de un céntimo.

## 🧪 Compruébalo tú mismo

No te pedimos que confíes en nuestra palabra. Un **Test Lab** integrado ejecuta cada escenario con los motores reales, directamente en tu navegador, más un barrido determinista de 1.000 pedidos junto al límite que reporta el contraejemplo más pequeño, de un céntimo por encima — y 151 pruebas automáticas respaldan la lógica. La página Decision Table también ejecuta una **comprobación lógica** de las reglas (reglas inalcanzables, huecos hacia ELSE, conflictos ocultos por el orden, condiciones muertas), y puedes **verificar cualquier informe** que hayas descargado volviéndolo a cargar: re-ejecuta los motores sobre la tabla y las entradas guardadas en el propio informe y te dice si se reproduce.

![El panel del Test Lab: pass/fail, match/discrepancy y la tasa de paridad](docs/screenshots/test-lab.png)

**Qué puedes exportar:** el informe de auditoría de un pedido (JSON — la entrada, las trazas de ambos motores, la comparación, tu revisión y el código fuente de la tabla de decisión con su SHA-256) y el informe de lote (JSON — las decisiones de cada pedido, su estado y el dinero en riesgo, los totales y las filas omitidas). **Qué puedes compartir:** un resumen de texto de una línea y el enlace en vivo, abiertos en **WhatsApp, Telegram o correo** — nunca el propio archivo JSON.

## 🛠 Cómo lo construimos con Kiro

Solo lo que está en el repositorio — cada punto enlaza a archivos que puedes abrir y verificar:

- **Primero el motor, luego la especificación.** El analizador, los dos motores, la comparación y la evidencia se construyeron y probaron primero; después Kiro escribió la especificación *a partir de esa arquitectura real* — [requisitos](.kiro/specs/decision-autopsy/requirements.md), [diseño](.kiro/specs/decision-autopsy/design.md), [tareas](.kiro/specs/decision-autopsy/tasks.md) en [`.kiro/specs/decision-autopsy/`](.kiro/specs/decision-autopsy/).
- **La ronda de correcciones fue primero la especificación.** Para la ronda de correcciones previa al envío, la especificación de arreglos con criterios de aceptación en estilo EARS se escribió *antes* de los arreglos, en [`.kiro/specs/stage1-hardening/`](.kiro/specs/stage1-hardening/).
- **La siguiente ronda de funciones, también.** [`.kiro/specs/wave2-features/`](.kiro/specs/wave2-features/) (comprobación de la tabla, verificación de informes, el tour, carga de CSV) se confirmó en su propio commit *antes* del código de esas funciones — el historial de git muestra primero el commit de la especificación.
- **El steering mantiene la coherencia.** [`.kiro/steering/product.md`](.kiro/steering/product.md) fija las reglas de negocio; [`.kiro/steering/tech.md`](.kiro/steering/tech.md) fija las restricciones (módulos ES puros, sin dependencias ni `package.json`, código de negocio que corre tanto en Node como en el navegador).

Describimos solo lo que está en el repositorio. Revivimos la *idea* de la tabla de decisión de texto plano; no ejecutamos COBOL histórico auténtico. El defecto de migración en el motor moderno es deliberado — es precisamente lo que el producto está hecho para detectar.

## 🤝 Trabajemos juntos

Soy **Nurlan Dyussembayev**. Me encantaría trabajar con:

- empresas que modernizan sus sistemas antiguos,
- equipos que quieran probar esto en un proyecto piloto,
- socios en automatización de negocios e IA,
- la **comunidad de Kiro** — me gustaría ayudar a dar a conocer Kiro y el desarrollo asistido por IA a empresas y desarrolladores de **Asia Central y la CEI**, como futuro embajador de Kiro.

📧 **kaznurlan@gmail.com**

---

### En resumen
Verificación de decisiones de negocio · modernización de sistemas heredados · validación de reglas de negocio · paridad de decisiones · motor de tablas de decisión · riesgo de migración · dinero en riesgo · evidencia de auditoría · hecho con Kiro · Kiroween 2026 · Resurrection.

### Construido con
HTML, CSS, JavaScript puro (módulos ES), ejecutor de pruebas integrado de Node.js, localStorage del navegador. Sin frameworks, sin servidor, sin base de datos, sin IA externa. Funciona como sitio estático en GitHub Pages.

```
node --test     # ejecutar todo el conjunto de pruebas (151 pruebas)
```

### Estado
Una demo de hackathon creada para **Kiroween 2026** (categoría Resurrection). No es un producto comercial terminado.

### Licencia
MIT © 2026 Nurlan Dyussembayev
