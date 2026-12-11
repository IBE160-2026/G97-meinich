# /// script
# requires-python = ">=3.12"
# dependencies = []
# ///
"""Re-measure the spike's consistency baseline with step 1's reader (Story 2.3, SM-2).

The spike (`ocr_accuracy.py`, report `analysis/output/ocr-consistency.md`)
read 89 generated filings for 2021-2025 with Tesseract 5 and its own parser.
This reads the same filings again with step 1's `read_document`
(Tesseract 5.5, `nor` from `tessdata_best`) and reconciles each column with
step 1's own code (`write.document_outcome`, `reconcile.within_document_checks`
and `column_status`), under the bound in `ingest/config.toml`.

- The filings: the companies in `filing-eras.md` (as `ocr_accuracy.py` lists
  them) x the years 2021-2025 in each one's `-aar.json`. PDFs come from
  `analysis/.cache/ocr/` (gitignored) and are fetched, with
  `Accept: application/octet-stream`, only when missing. The spike's old
  Tesseract TSVs are never read.
- Nothing is stored in the database: the 89 filings are not on the
  allow-list, and their figures are not written anywhere. The output holds
  the checks and statuses only.
- No API comparison: there is no key-figures filing at hand for these
  columns, so each column's status is `column_status` with the API check
  `not_evaluable` (within-document checks c1-c5 only).

Writes `analysis/output/ocr-consistency-2026.json`, which
`pnpm analysis:sm2` (`scripts/ocr-sm2.ts`) turns into the report.

Run (host, from the repository root, after `docker build --tag peerless-ingest:local ingest`):
    uv run analysis/ocr/consistency.py
It runs itself inside the image with `--in-image`; that mode is not for
direct use.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CACHE = ROOT / ".cache" / "ocr"
OUTPUT = ROOT / "output"
OUT_FILE = OUTPUT / "ocr-consistency-2026.json"

KOPI = "https://data.brreg.no/regnskapsregisteret/regnskap/aarsregnskap/kopi"
USER_AGENT = "Peerless student project (IBE160, Hogskolen i Molde)"
YEARS = range(2021, 2026)
IMAGE = "peerless-ingest:local"  # step 1's image (ingest/Dockerfile)
TODO = "consistency_todo.json"


# --- Host ------------------------------------------------------------------------


def fetch(url: str, target: Path) -> bool:
    """The document at `url` into `target`, unless cached. The register
    refuses `Accept: application/pdf` (406); it serves octet-stream."""
    if target.exists():
        return target.stat().st_size > 0
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/octet-stream"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                target.write_bytes(response.read())
            time.sleep(0.2)
            return True
        except urllib.error.HTTPError as error:
            if error.code == 404:
                target.write_bytes(b"")
                return False
            if attempt < 3:
                time.sleep(2**attempt)
                continue
            raise
    return False


def companies_from_era_report() -> list[str]:
    """The spike's companies, exactly as `ocr_accuracy.py` reads them."""
    text = (OUTPUT / "filing-eras.md").read_text(encoding="utf-8")
    return sorted(set(re.findall(r"^\| \d{5} \| (\d{9}) \|", text, re.M)))


def filings() -> list[tuple[str, int]]:
    """(orgnr, year) for each spike company and each 2021-2025 year in its
    cached `-aar.json`, with the PDF in the cache."""
    out: list[tuple[str, int]] = []
    for orgnr in companies_from_era_report():
        years_file = CACHE / f"{orgnr}-aar.json"
        if not years_file.exists():
            raise SystemExit(f"{years_file} is missing: run analysis/ocr/era_screening.py first")
        years = set(json.loads(years_file.read_bytes() or b"[]"))
        for year in YEARS:
            if str(year) in years and fetch(f"{KOPI}/{orgnr}/{year}", CACHE / f"{orgnr}-{year}.pdf"):
                out.append((orgnr, year))
    return out


def host() -> None:
    todo = [{"orgnr": orgnr, "year": year} for orgnr, year in filings()]
    print(f"{len(todo)} filings; reading them in {IMAGE}", file=sys.stderr)
    (CACHE / TODO).write_text(json.dumps(todo) + "\n", encoding="utf-8", newline="\n")
    result = subprocess.run(
        [
            "docker", "run", "--rm",
            "--mount", f"type=bind,source={CACHE},target=/work,readonly",
            "--mount", f"type=bind,source={HERE},target=/scripts,readonly",
            "--entrypoint", "/app/.venv/bin/python",
            IMAGE, "/scripts/consistency.py", "--in-image", f"/work/{TODO}",
        ],
        check=True,
        stdout=subprocess.PIPE,
    )  # fmt: skip
    report = dated(json.loads(result.stdout), date.today().isoformat())
    OUT_FILE.write_text(serialized(report), encoding="utf-8", newline="\n")
    print(f"wrote {OUT_FILE.relative_to(ROOT.parent)}", file=sys.stderr)


# --- The report's form ---------------------------------------------------------------
#
# The JSON contract with `parseConsistency` (`scripts/ocr-sm2.ts`). Both sides
# are held to one fixture, `test/fixtures/ocr-consistency/contract.json`:
# `ingest/tests/test_consistency_contract.py` writes it with these functions
# and compares the bytes, and `test/ocr-sm2.test.ts` "parseConsistency reads
# the contract fixture" reads it field by field (Story 5.9, L110).


def column_entry(
    role: str, stated_year: int, c1: str, c2: str, c3: str, c4: str, c5: str, column_status: str
) -> dict[str, object]:
    """One column's within-document checks and its status."""
    return {
        "role": role, "stated_year": stated_year,
        "c1": c1, "c2": c2, "c3": c3, "c4": c4, "c5": c5,
        "column_status": column_status,
    }  # fmt: skip


def filing_entry(
    orgnr: str,
    filing_year: int,
    layout: str | None,
    status: str,
    refusal: str | None,
    columns: list[dict[str, object]],
) -> dict[str, object]:
    """One read filing: its layout, status, refusal and columns."""
    return {"orgnr": orgnr, "filing_year": filing_year, "layout": layout, "status": status,
            "refusal": refusal, "columns": columns}  # fmt: skip


def ocr_error_entry(orgnr: str, filing_year: int, error: str) -> dict[str, object]:
    """A filing OCR could not read: no layout and no columns."""
    return filing_entry(orgnr, filing_year, None, "not_extracted", f"ocr_error: {error}", [])


def report(tesseract: str, within_document_bound_kr: int, filings: list[dict[str, object]]) -> dict[str, object]:
    """What the image prints: everything but the date the host adds."""
    return {
        "script": "analysis/ocr/consistency.py",
        "image": IMAGE,
        "tesseract": tesseract,
        "within_document_bound_kr": within_document_bound_kr,
        "api_check": "not_evaluable",
        "filings": filings,
    }


def dated(image_report: dict[str, object], generated: str) -> dict[str, object]:
    """The image's report with the date the host ran it."""
    return {**image_report, "generated": generated}


def serialized(dated_report: dict[str, object]) -> str:
    """The text written to `analysis/output/ocr-consistency-2026.json`."""
    return json.dumps(dated_report, indent=2, sort_keys=True) + "\n"


# --- In the image --------------------------------------------------------------------


def in_image(todo_file: str) -> None:
    import os

    from peerless_ingest import config, documents, ocr, write
    from peerless_ingest.run import rules_of

    cfg = config.load_config(Path(os.environ.get("PEERLESS_INGEST_CONFIG", config.DEFAULT_CONFIG)))
    rules = rules_of(cfg)
    tesseract = subprocess.run(["tesseract", "--version"], capture_output=True, text=True, check=True)
    todo = json.loads(Path(todo_file).read_text(encoding="utf-8"))
    out: list[dict[str, object]] = []
    for index, item in enumerate(sorted(todo, key=lambda t: (t["orgnr"], t["year"])), start=1):
        orgnr, year = item["orgnr"], item["year"]
        pdf = (Path(todo_file).parent / f"{orgnr}-{year}.pdf").read_bytes()
        try:
            read = documents.read_document(pdf, rules.within_document_bound_kr)
        except ocr.OcrError as error:
            out.append(ocr_error_entry(orgnr, year, str(error)))
            continue
        # Step 1's own outcome, with no API filing: the status is decided by
        # the within-document checks alone.
        outcome = write.document_outcome(year, read, {}, rules)
        columns = []
        for c in outcome.columns:
            rec = c.reconciliation
            columns.append(column_entry(c.role, c.column.year, rec.c1, rec.c2, rec.c3, rec.c4, rec.c5, rec.status))
        out.append(filing_entry(orgnr, year, outcome.layout, outcome.status, outcome.refusal, columns))
        print(f"{index}/{len(todo)} {orgnr}/{year}: {outcome.status}", file=sys.stderr, flush=True)
    json.dump(
        report((tesseract.stdout or tesseract.stderr).splitlines()[0], rules.within_document_bound_kr, out),
        sys.stdout,
    )


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--in-image":
        in_image(sys.argv[2])
    elif len(sys.argv) == 1:
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
        host()
    else:
        raise SystemExit("usage: uv run analysis/ocr/consistency.py")
