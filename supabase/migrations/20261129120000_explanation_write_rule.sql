-- Story 4.3b: the write rule of register.explanation, and the batch record
-- (issue #95; FR-52; AD-7, AD-13, AD-16).
--
-- 1. register.explanation is keyed (orgnr, sample): a sample run's row stands
--    beside a full run's and never replaces it (R13, R12). Its status is
--    `explained` or `failed`: no row is written while a batch runs, since the
--    batch itself is recorded in run.explain_batch (R17). A failed write never
--    replaces an explained row of the same key; that rule is the upsert's
--    WHERE in scripts/explain.ts (`postgresStore`), and the one exception is a
--    stale row failed by `markFailed` within its own `sample` value.
--
--    Every explained row keeps the batch it was read from (P4). The 39 sample
--    rows of runs 234-252 were written before this rule, by a collect that set
--    `batch_id` to NULL, and their batch ids were never stored anywhere; the
--    check exempts sample rows generated before 2026-11-29 so they stay, and
--    binds every full-run row and every row written since. No full run has
--    been made before this migration, so no full-run row needs the exemption.
--
-- 2. run.explain_batch holds one row per submitted batch, inserted in one
--    statement right after the submit and before the wait (R17): its run, its
--    attempt, when it was submitted and every request it holds (orgnr, digest,
--    filing year, prompt hash, model, sample). `collected_at` is set in the
--    transaction that writes the batch's rows; `lost_reason` when the API no
--    longer knows the batch or holds its results (R16). Written by derive only.
--
-- The migration refuses while a pending row exists: its batch would be lost.
-- It refuses, with a message, an explained row without a batch that is not
-- an exempt sample row, which the batch check below would refuse unnamed.
-- test/db/explanation.test.ts runs the guard between these markers.

-- guard: no pending row
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM register.explanation WHERE status = 'pending') THEN
    RAISE EXCEPTION 'register.explanation holds a pending row: collect its batch with the code before Story 4.3b, then migrate';
  END IF;
  IF EXISTS (
    SELECT 1 FROM register.explanation
     WHERE status = 'explained' AND batch_id IS NULL
       AND NOT (sample AND generated_at < timestamptz '2026-11-29 00:00:00+00')
  ) THEN
    RAISE EXCEPTION 'register.explanation holds an explained row without a batch that is not a sample row written before 2026-11-29: the batch check would refuse it';
  END IF;
END
$$;
-- end guard

ALTER TABLE register.explanation DROP CONSTRAINT explanation_pkey;
ALTER TABLE register.explanation ADD CONSTRAINT explanation_pkey PRIMARY KEY (orgnr, sample);

ALTER TABLE register.explanation DROP CONSTRAINT explanation_status_check;
ALTER TABLE register.explanation ADD CONSTRAINT explanation_status_check CHECK (status IN ('explained', 'failed'));

-- Was ((status = 'pending') = (batch_id IS NOT NULL)).
ALTER TABLE register.explanation DROP CONSTRAINT explanation_check2;
ALTER TABLE register.explanation ADD CONSTRAINT explanation_batch_check
  CHECK (status <> 'explained' OR batch_id IS NOT NULL OR (sample AND generated_at < timestamptz '2026-11-29 00:00:00+00'));

COMMENT ON COLUMN register.explanation.sample IS
  'From a sample run: never exported to the seed, never shown. Part of the key: a sample row stands beside a full run''s row and never touches it.';
COMMENT ON COLUMN register.explanation.batch_id IS
  'The batch the row was read from (run.explain_batch). NULL on a stale row failed with no model call, and on the explained sample rows written before 2026-11-29.';

CREATE TABLE run.explain_batch (
  batch_id     text        PRIMARY KEY CHECK (batch_id <> ''),
  run_id       bigint      NOT NULL REFERENCES run.step2 (id),
  attempt      smallint    NOT NULL CHECK (attempt >= 1),
  submitted_at timestamptz NOT NULL,
  -- [{"orgnr", "analysis_digest", "filing_year", "prompt_hash", "model_id", "sample"}, …]
  requests     jsonb       NOT NULL CHECK (jsonb_typeof(requests) = 'array' AND jsonb_array_length(requests) > 0),
  collected_at timestamptz CHECK (collected_at IS NULL OR collected_at >= submitted_at),
  lost_reason  text        CHECK (lost_reason IS NULL OR lost_reason <> ''),
  CHECK (collected_at IS NULL OR lost_reason IS NULL)
);

COMMENT ON TABLE run.explain_batch IS
  'One row per Batch API batch pnpm explain submitted (Story 4.3b, R16, R17). Written only by derive.';

REVOKE ALL ON run.explain_batch FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON run.explain_batch TO derive;
