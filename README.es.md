[![Decision Autopsy — Legacy Decision Parity & Evidence Engine](docs/banner-title.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Tu nuevo sistema puede tomar la decisión equivocada en silencio — Decision Autopsy muestra dónde y cuánto dinero está en riesgo](docs/banner-value.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[![Abrir la demo en vivo](docs/banner-open.svg)](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)

[English](README.md) · [Русский](README.ru.md) · **Español** · [中文](README.zh.md)

*Este proyecto fue creado por Nurlan Dyussembayev especialmente para Kiroween 2026 y no se ha utilizado en ningún otro lugar.*

**[🔆 Abrir la demo en vivo](https://nurready-cmyk.github.io/decision-autopsy-Kiroween2026/)** · [El problema](#-el-problema) · [Dinero en riesgo](#-cuánto-dinero-está-en-riesgo) · [Cómo funciona](#-cómo-funciona) · [La tabla revivida](#-la-tecnología-revivida-una-tabla-de-decisión-viva) · [Pruebas](#-compruébalo-tú-mismo) · [Hecho con Kiro](#-cómo-lo-construimos-con-kiro) · [Trabajemos juntos](#-trabajemos-juntos)

Categoría: **Resurrection** &nbsp;·&nbsp; Estado: demo de hackathon (no es un producto terminado) &nbsp;·&nbsp; 72 pruebas pasan &nbsp;·&nbsp; Licencia MIT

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

Una decisión equivocada es un problema. Cientos de ellas son un desastre. **Batch Check** procesa un lote entero de pedidos por ambos sistemas a la vez y muestra el resultado de negocio en números claros: cuántas decisiones cambiarían y **cuánto dinero pone eso en riesgo**.

![Batch Check: 24 pedidos, 5 decisiones cambiarían, $92,500 en riesgo](docs/screenshots/batch-check.png)

Este es el corazón del producto: no "reescribimos algo de código", sino **"salir a producción tal cual liberaría $92,500 que deberían haberse retenido".**

## 💡 Cómo funciona

Tres pasos simples — y el resultado se entiende sin ninguna formación técnica:

1. **Introduce un pedido** (o carga el ejemplo listo / un lote entero).
2. **Pulsa un botón.** Ambos sistemas deciden, de forma independiente.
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

Decision Autopsy revive una herramienta clásica y casi olvidada: la **tabla de decisión basada en reglas** — la sencilla hoja de reglas de sí/no (Y / N / –) que usaban los primeros sistemas empresariales. No solo dibujamos una imagen de ella. La aplicación **la lee de un archivo y la ejecuta de verdad** — y puedes ver exactamente qué regla se activó.

![La tabla de decisión, leída de un archivo y ejecutada, con la regla coincidente resaltada](docs/screenshots/decision-table.png)

Incluso puedes **reescribir las reglas tú mismo** dentro de la aplicación y ver cómo cambian las decisiones — la prueba de que es un motor real y general, no lógica programada a mano para un solo ejemplo. Eso también lo hace útil para empresas cuyas reglas solo viven en papel o en la cabeza de alguien: escribe la regla como una tabla y comprueba si el software nuevo todavía la sigue.

## 🧪 Compruébalo tú mismo

No te pedimos que confíes en nuestra palabra. Un **Test Lab** integrado ejecuta cada escenario con los motores reales, directamente en tu navegador, y 72 pruebas automáticas respaldan la lógica.

![El panel del Test Lab: pass/fail, match/discrepancy y la tasa de paridad](docs/screenshots/test-lab.png)

Cada resultado se puede exportar como informe de auditoría JSON y compartir directamente por **WhatsApp, Telegram o correo** como un resumen breve con el enlace en vivo.

## 🛠 Cómo lo construimos con Kiro

- Primero construimos y probamos el **motor central** (el analizador, los dos motores, la comparación, la evidencia).
- Luego Kiro escribió las **especificaciones** del proyecto — requisitos, diseño y tareas — a partir de la arquitectura real, y esas especificaciones guiaron la interfaz y las etapas de publicación.
- Los **archivos de steering** mantuvieron el trabajo coherente entre etapas.

Describimos solo las funciones de Kiro que realmente usamos. Revivimos la *idea* de la tabla de decisión; no afirmamos ejecutar COBOL histórico auténtico. El defecto de migración en el motor moderno es deliberado — es precisamente lo que el producto está hecho para detectar.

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
node --test     # ejecutar todo el conjunto de pruebas (72 pruebas)
```

### Estado
Una demo de hackathon creada para **Kiroween 2026** (categoría Resurrection). No es un producto comercial terminado.

### Licencia
MIT © 2026 Nurlan Dyussembayev
