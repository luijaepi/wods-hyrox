# De 0 a HYROX

App de entrenamiento (PWA, sin build ni dependencias) que continúa el [plan del 15K de Valencia](https://github.com/luijaepi/wods-21k).
Empieza el **26 de abril de 2027**, el día después de la carrera, y dura **25 semanas**.

## El plan

| Fase | Semanas | Para qué |
|---|---|---|
| Reset | 1-2 | Recuperar del 15K y conocer las máquinas |
| Base | 3-9 | Fuerza y técnica de las 8 estaciones, descansado |
| Build | 10-16 | Correr justo después de cada estación; media simulación |
| Específico | 17-22 | Peso, orden y ritmo de carrera; simulación 6+6 y ensayo general |
| Afine | 23-25 | Bajar volumen y competir |

Semana tipo: **lunes** gym · **miércoles** carrera de calidad · **viernes** Z2 · **sábado** carrera + estaciones.

## Por confirmar

- **Fecha:** el 17/10/2027 es una suposición; el calendario 27/28 no estaba publicado en diciembre de 2026. Se cambia en la pestaña SIM y el plan se recoloca (20 a 40 semanas).
- **Pesos:** los de la temporada 26/27, tomados de guías que citan el reglamento, no del PDF oficial. Están en `LOADS` (`js/plan.js`).

## Estructura

- `js/plan.js` — semanas, fases, controles y cálculo de fechas. **Para cambiar el entreno, se edita aquí.**
- `js/content.js` — gym, estaciones, movilidad, lecciones y glosario.
- `js/app.js` — pantallas, registro, cronómetro y reporte.
- `sw.js` — funciona sin cobertura. Al publicar cambios grandes, sube la versión de `CACHE`.

```bash
node --test                  # valida fechas, descargas y controles
python3 -m http.server 8000  # verla en local
```

Los datos se guardan solo en el dispositivo (`localStorage`, prefijo `hx_`). Copia de seguridad en SIM.
