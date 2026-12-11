# Batch step 1 (Story 1.3a), with Tesseract for the filed documents (Story
# 2.1a). This is the project's one Tesseract image: the spike scripts in
# analysis/ocr/ run against it too, and test/one-tesseract-image.test.ts fails
# on a second Dockerfile that installs Tesseract.
# Both base images are pinned by digest, with their tag beside it for the
# reader; apt reads one fixed snapshot of the Debian archive, so the Tesseract
# package (pinned by exact Debian version) and every library it pulls in
# (leptonica, libpng and the rest) are the same on every build; the Norwegian
# model is pinned by tessdata_best commit and sha256, and the Python
# dependencies come from the committed uv.lock (`--frozen`).
# test/ingest-image-pins.test.ts holds the digests and the snapshot.
# Build:  docker build ingest      Run:  pnpm ingest
FROM ghcr.io/astral-sh/uv:0.12.10@sha256:2bb3ebca0a796a155094a27773d290c4b074572e6107f171d88d086682fd2500 AS uv

FROM python:3.14.7-slim-trixie@sha256:51dafde81dbdb6ebde285137a295cf18a47ca95234fe388a343719cb97305b3d

# apt reads snapshot.debian.org at 20261019T180000Z, not the live mirror
# (Story 5.9, deferred-work L73): a point or security release on the mirror
# would otherwise replace the pinned Tesseract version, breaking the build, or
# change a library under it with no change in this repository. At this
# timestamp apt installs exactly the package set of the image `pnpm ingest`
# builds on the development machine (`peerless-ingest:local`), whose apt
# layer Docker has cached since 2026-10-19 19:24 UTC: `dpkg-query -W` and
# `tesseract --version` are identical (Story 5.9's Implementation Notes).
# The snapshot's Release files have long
# expired, hence Check-Valid-Until: no; they are still verified against the
# Debian archive keyring (`Signed-By`), so plain http, which the slim base
# reads without extra certificates, gives the same packages as https. This replaces the base image's own debian.sources,
# which names the same suites on deb.debian.org.
COPY <<EOF /etc/apt/sources.list.d/debian.sources
Types: deb
URIs: http://snapshot.debian.org/archive/debian/20261019T180000Z
Suites: trixie trixie-updates
Components: main
Signed-By: /usr/share/keyrings/debian-archive-keyring.pgp
Check-Valid-Until: no

Types: deb
URIs: http://snapshot.debian.org/archive/debian-security/20261019T180000Z
Suites: trixie-security
Components: main
Signed-By: /usr/share/keyrings/debian-archive-keyring.pgp
Check-Valid-Until: no
EOF

# Tesseract 5.5 from trixie. No tesseract-ocr-nor: that package is Debian's
# copy of the integer `tessdata` model; the pinned `tessdata_best` model is
# added below.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      tesseract-ocr=5.5.0-1+b1 libtesseract5=5.5.0-1+b1 \
 && rm -rf /var/lib/apt/lists/*

# nor.traineddata from tesseract-ocr/tessdata_best at a pinned commit,
# verified in the build. The same hash is NOR_TRAINEDDATA_SHA256 in
# src/peerless_ingest/ocr.py, which image_check compares at run time. It goes
# into the package's own tessdata directory, which also holds the `tsv`
# output config.
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
ADD https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/e12c65a915945e4c28e237a9b52bc4a8f39a0cec/nor.traineddata ${TESSDATA_PREFIX}/nor.traineddata
RUN echo "451d52ba1559aa1aecf163ccbfdeced2b9605fbd49480f5e8a53ace29b9eb0e7  ${TESSDATA_PREFIX}/nor.traineddata" | sha256sum -c - \
 && chmod 0644 ${TESSDATA_PREFIX}/nor.traineddata

COPY --from=uv /uv /uvx /usr/local/bin/

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Dependencies first, so a source change does not reinstall them.
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project

COPY config.toml ./
COPY src ./src
RUN uv sync --frozen --no-dev

# seed/coverage.json is mounted at run time (pnpm ingest); it lives outside
# this build context.
ENV PEERLESS_INGEST_CONFIG=/app/config.toml \
    PEERLESS_COVERAGE=/seed/coverage.json

# Never root: the step needs no privilege inside the container.
RUN useradd --system --uid 10001 ingest
USER ingest

ENTRYPOINT ["/app/.venv/bin/python", "-m", "peerless_ingest"]
