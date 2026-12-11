"""The JSON contract between `analysis/ocr/consistency.py` and `parseConsistency`
in `scripts/ocr-sm2.ts` (Story 5.9, L110).

`consistency.py` needs Docker, the network and half an hour, so neither CI
nor a test runs it. Its report's form lives in small pure functions instead,
and this test builds a report with them and compares the bytes with the
committed fixture `test/fixtures/ocr-consistency/contract.json`, which
`test/ocr-sm2.test.ts` "parseConsistency reads the contract fixture" reads
field by field. A field renamed on either side fails one of the two.

The fixture's orgnrs fail the modulus-11 check, so they are no company.
"""

from __future__ import annotations

import importlib.util
import json
from types import ModuleType

from conftest import REPO_ROOT

CONSISTENCY = REPO_ROOT / "analysis" / "ocr" / "consistency.py"
FIXTURE = REPO_ROOT / "test" / "fixtures" / "ocr-consistency" / "contract.json"
COMMITTED = REPO_ROOT / "analysis" / "output" / "ocr-consistency-2026.json"


def load_consistency() -> ModuleType:
    spec = importlib.util.spec_from_file_location("consistency", CONSISTENCY)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def contract_report(c: ModuleType) -> str:
    """One reconciled filing, one failed and one OCR error, as `in_image` and `host` build them."""
    filings = [
        c.filing_entry(
            "123456789", 2025, "generated", "reconciled", None,
            [
                c.column_entry("current", 2025, "pass", "pass", "pass", "pass", "pass", "reconciled"),
                c.column_entry("prior", 2024, "pass", "pass", "not_evaluable", "pass", "pass", "reconciled"),
            ],
        ),
        c.filing_entry(
            "123456789", 2022, "generated", "failed_reconciliation", None,
            [c.column_entry("current", 2022, "pass", "fail", "pass", "pass", "not_evaluable", "failed_reconciliation")],
        ),
        c.ocr_error_entry("987654321", 2021, "no figure page"),
    ]  # fmt: skip
    return c.serialized(c.dated(c.report("tesseract 5.5.0", 5, filings), "2026-12-11"))


def test_report_functions_write_the_contract_fixture() -> None:
    assert contract_report(load_consistency()) == FIXTURE.read_bytes().decode("utf-8")


def test_committed_report_has_the_contract_form() -> None:
    """The committed report is what `serialized` writes, with the same keys as the fixture."""
    c = load_consistency()
    committed = COMMITTED.read_bytes().decode("utf-8")
    assert c.serialized(json.loads(committed)) == committed
    report = json.loads(committed)
    fixture = json.loads(FIXTURE.read_bytes())
    assert set(report) == set(fixture)
    assert len(report["filings"]) > 0
    for filing in report["filings"]:
        assert set(filing) == set(fixture["filings"][0])
        for column in filing["columns"]:
            assert set(column) == set(fixture["filings"][0]["columns"][0])
