# RAG: Search, Context, Answer

<a href="https://github.com/ilyautov/rag-manual-lab/releases/download/v1.6/RAG_poisk_kontekst_otvet.pdf"><img align="right" src="book/Cover.jpg" width="150" alt="RAG: поиск, контекст, ответ"></a>

**[Book in Russian · PDF, 300 pages](https://github.com/ilyautov/rag-manual-lab/releases/download/v1.6/RAG_poisk_kontekst_otvet.pdf)** · **[Offline mobile edition · HTML](https://github.com/ilyautov/rag-manual-lab/releases/download/v1.6/RAG-mobile.html)** · **[Lab 5 · ZIP](https://github.com/ilyautov/rag-manual-lab/releases/download/v1.6/03-RAG.zip)** · [SHA-256](https://github.com/ilyautov/rag-manual-lab/releases/download/v1.6/SHA256SUMS)

The first lesson takes 15–20 minutes. Start on page 1 of the book. Download the mobile HTML file and open it in a browser to try the interactive footnote exercise in chapter 2.

For the chapter labs and assessment, extract `03-RAG.zip` and open the `START.html` inside that folder.

Run `npm run rerank` to see why `ret-defect-v2#1` moves from rank 10 to rank 5. Run `npm run eval` to compare retrieval settings.

A Russian-language book and TypeScript lab for building an assistant that searches documents, cites its sources, and can decline when the documents contain no answer.

[Chapters](README.md#главы) · [Quick start](#quick-start) · [Instructions for agents](#for-agents)

Ilya Utov · [Telegram](https://t.me/gorilla_under_hood) · [По-русски](README.md)

## [Edition 8 · v1.6](https://github.com/ilyautov/rag-manual-lab/releases/tag/v1.6) · 26 December 2026

For regular reading, open the PDF and `rag-manual-lab.zip` from the same edition. For independent assessment, first save a dated prediction in `rag-start.zip` using [START.md](START.md). Then unpack `rag-code.zip` separately. Engineers use `CODE.md` to implement and save `solve`, `verify`, `project` and their own tests. Managers work on paper using `MANAGER.md` in the first package and `SHIFT.md` and `LEDGER.md` in the second. Submit the written procedure and ledger before reading the answers.

Only then open the PDF and `rag-manual-lab.zip`. Engineers copy only their three `student.ts` files to the same relative paths, run the checks and record the first discrepancy. Both roles defend a new case. The engineering assessment starts on page 233. The manager assessment occupies pages 254–257. The [joint project for all three books](https://github.com/ilyautov/llm-manual-lab/releases/tag/trilogy-2026.12.21-r7) uses the separate series bundle from 21 December.

[Chapter 39](labs/generations/README.md) checks a model change against the same storage requests and search decisions. Use `npm run models` for offline scoring and `npm run defence` after implementing the second part. Open the [viewer](interactive/models.html) locally.

[Chapter 40](labs/defence/README.md) covers retrieval, evidence per claim, access changes and index rollback. The [three levels](labs/transfer/README.md) move from reproducing a result through one controlled change to designing and defending a solution. Use `npm run project -- show 42` to view inputs without a key.

The 40 chapters include [OCR and page images](labs/pages/README.md), [three local database adapters](labs/platform/README.md), [multi-step retrieval and access changes](labs/paths/README.md) and a [Russian retrieval project](labs/library/README.md). The project compares retrieval on 6,512 TyDiQA-GoldP paragraphs and evaluates two embedding models on a separate 480-paragraph subset. Offline commands use stored observations. Source texts and server software are obtained separately to repeat the live experiments.

The [capstone](labs/graduation/README.md) checks evidence, access, document revisions and the final reply. Run `npm run graduation` to inspect the recorded decisions. The [additional experiments](labs/depth/README.md) cover filtering, context and planning.

## Quick start

Open the directory containing `package.json` in the complete lab. Use Node.js 24. These exercises run without package installation or network access.

```bash
npm run ask -- "можно ли вернуть уценённый товар"
npm run evidence
```

The first exercise traces a question about a discounted item from retrieval to a cited answer. The second asks whether the return is allowed and what happens to the reward points. The rule about points ranks tenth in the first candidate list. A follow-up search brings both rules into the same two-fragment context.

[<img src="assets/illustrations/two-sources.jpg" width="480" alt="Two documents needed to answer one question">](docs/advanced-retrieval.md)

*Follow-up retrieval for a missing piece of evidence. [Lab guide in Russian](docs/advanced-retrieval.md).*

## Exercises

The questions and tuning use the same teaching corpus. For a production comparison, measure quality on held-out requests from your own users.

- [Interactive search demo](interactive/index.html). Use Download raw file and open the HTML file in a browser to compare BM25, vector search, and RRF.
- [Offline exercises (Russian)](docs/exercises.md). Work through chunking, ranking, context, and evaluation. The lab uses character trigram embeddings and a deterministic reranker.
- [Worksheets (Russian)](templates/README.md). Label your own questions and record retrieval experiments.

### Local model

With Ollama running, use `ollama pull qwen2.5:3b`, then `npm run live` and `npm run live:evaluate`. The template and model receive the same retrieved fragments. The trace separates retrieval, model output, source checks, and the final answer or refusal. See the [live lab guide (Russian)](docs/live-lab.md).

### Advanced retrieval

Run `npm run evidence` to compare one search, fixed subqueries, and a bounded follow-up search for missing evidence. `npm run pdf:retrieve` uses Poppler to compare plain page extraction and reconstructed table rows in a sample PDF. Add `-- --vision` to try local page-image reading with Ollama. See the [advanced lab guide (Russian)](docs/advanced-retrieval.md).

[<img src="assets/illustrations/pdf-regulation.jpg" width="480" alt="Sample PDF with a table and a footnote">](docs/advanced-retrieval.md)

## For agents

Use this repository as a reference and a set of reproducible exercises for Claude Code, Codex, or another coding agent. [AGENTS.md](AGENTS.md) lists the verification commands and contribution rules.

> Read AGENTS.md and the chapter on follow-up retrieval. Run `npm run evidence`, explain where the rule about points dropped out, and suggest metrics to compare on my corpus.

## Download

[Download the current PDF](book/RAG_poisk_kontekst_otvet.pdf) · [Release archive](https://github.com/ilyautov/rag-manual-lab/releases)

## Series

1. [LLM Theory and AI Lab Practice](https://github.com/ilyautov/llm-manual-lab)
2. [Agent Engineering](https://github.com/ilyautov/agents-manual-lab)
3. RAG: Search, Context, Answer (this repo)

## Licenses

[Book and illustrations (CC BY-NC 4.0)](LICENSE-BOOK.md) · [Laboratory code (MIT)](LICENSE-CODE.txt). Font licenses are in [fonts/](fonts/).

## Building the book

`npm run build` creates the working PDF in `out/`. The reader edition in `book/` has a separate layout. `npm run build -- --check` verifies the source fingerprint and the reader PDF checksum against `book/edition.json`.
