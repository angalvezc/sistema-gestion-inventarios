#!/usr/bin/env python3
"""Arma las tablas de resultados de Andrés a partir de lo que dejó k6.

  resultados/RESULTADOS.md   -> resultados finales (Entrega 4), con la columna Tipo
  resultados/COMPARACION.md  -> antes (Entrega 3, resultados/entrega3/) vs. después

Lo llama run-all.sh al final; también se puede correr solo:
  python3 perf/andres/comparar.py "Docker Compose en Linux ..." "nota opcional"
"""
import json
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
RESULTS = HERE / "resultados"
BEFORE = RESULTS / "entrega3"
IDS = [f"A{n:02d}" for n in range(1, 16)]

# Qué tipo de prueba es cada una (el enunciado pide carga, estrés y comparación).
TYPES = {
    "A01": "Carga", "A02": "Carga", "A03": "Concurrencia", "A04": "Estrés",
    "A05": "Carga", "A06": "Carga", "A07": "Carga", "A08": "Carga",
    "A09": "Mensajería", "A10": "Pico", "A11": "Carga", "A12": "Integridad",
    "A13": "Carga", "A14": "Carga", "A15": "Resiliencia",
}


def row_cells(folder, test_id):
    """Celdas de la fila que escribió summary() en <ID>.md (sin los bordes)."""
    path = folder / f"{test_id}.md"
    if not path.exists():
        return None
    line = path.read_text(encoding="utf-8").strip()
    return [c.strip() for c in line.strip("|").split("|")]


def metrics(folder, test_id):
    path = folder / f"{test_id}.json"
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))["metrics"]
    get = lambda name: data.get(name, {}).get("values", {})
    return {
        "p95": get("http_req_duration{name:main}").get("p(95)"),
        "rate": get("http_reqs{name:main}").get("rate"),
        "errors": get("http_req_failed{name:main}").get("rate"),
    }


def num(v, digits=1):
    return "-" if v is None else f"{v:,.{digits}f}".replace(",", " ")


def change(before, after, lower_is_better):
    if before in (None, 0) or after is None:
        return "-"
    pct = (after - before) / before * 100
    if abs(pct) < 5:  # diferencias menores al 5 % son ruido de medición
        return f"≈ {abs(pct):.0f} % (igual)"
    better = pct < 0 if lower_is_better else pct > 0
    arrow = "▼" if pct < 0 else "▲"
    return f"{arrow} {abs(pct):.0f} % ({'mejor' if better else 'peor'})"


def write_results(env, note):
    lines = [
        "# Resultados finales de rendimiento — Andrés Felipe Gálvez Carmona (Entrega 4)",
        "",
        f"Fecha: {datetime.now():%Y-%m-%d %H:%M} · Herramienta: k6 (grafana/k6:0.54.0) · Entorno: {env}",
        "",
        "Tiempos en milisegundos, medidos sobre la petición principal de cada prueba (sin login ni preparación de datos).",
        "",
        "| ID | Tipo | Escenario | Peticiones | Req/s | Mediana | p95 | p99 | Errores | Checks | Resultado | Observaciones |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for test_id in IDS:
        cells = row_cells(RESULTS, test_id)
        if cells:
            cells.insert(1, TYPES[test_id])
            lines.append("| " + " | ".join(cells) + " |")
    if note:
        lines += ["", note]
    (RESULTS / "RESULTADOS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_comparison():
    lines = [
        "# Comparación antes / después — Andrés Felipe Gálvez Carmona",
        "",
        "**Antes:** resultados preliminares de la Entrega 3 (`resultados/entrega3/`), Apache con su configuración por defecto.",
        "**Después:** resultados finales de la Entrega 4 (`resultados/`), con Apache ajustado (20 procesos listos)",
        "y caché de rutas de Laravel en el gateway. Mismo entorno (Docker Compose, 1 réplica por servicio).",
        "",
        "En p95 un ▼ es mejor (menos tiempo); en req/s un ▲ es mejor (más capacidad).",
        "",
        "| ID | Tipo | p95 antes | p95 después | Cambio p95 | Req/s antes | Req/s después | Cambio req/s | Resultado antes | Resultado después |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for test_id in IDS:
        b, a = metrics(BEFORE, test_id), metrics(RESULTS, test_id)
        if not b or not a:
            continue
        rb, ra = row_cells(BEFORE, test_id), row_cells(RESULTS, test_id)
        verdict = lambda cells: cells[9] if cells and len(cells) > 9 else "-"
        lines.append(
            f"| {test_id} | {TYPES[test_id]} | {num(b['p95'])} | {num(a['p95'])} | "
            f"{change(b['p95'], a['p95'], True)} | {num(b['rate'])} | {num(a['rate'])} | "
            f"{change(b['rate'], a['rate'], False)} | {verdict(rb)} | {verdict(ra)} |"
        )
    lines += [
        "",
        "Nota: A04 cambió de alcance (Entrega 3: 100 VUs fijos; Entrega 4: estrés de 50 a 200 VUs), así",
        "que su comparación de p95 y req/s no es directa: ver la curva por nivel en RESULTADOS.md.",
    ]
    (RESULTS / "COMPARACION.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    environment = sys.argv[1] if len(sys.argv) > 1 else "Docker Compose"
    extra_note = sys.argv[2] if len(sys.argv) > 2 else ""
    write_results(environment, extra_note)
    write_comparison()
    print(">> Tablas generadas: perf/andres/resultados/RESULTADOS.md y COMPARACION.md")
