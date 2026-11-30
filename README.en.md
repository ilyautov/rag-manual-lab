# RAG: Search, Context, Answer

<img align="right" src="assets/illustrations/rag-book-cover-goro.jpg" width="136" alt="Cover of RAG: Search, Context, Answer">

A free Russian-language book and TypeScript lab for building an assistant that searches documents, cites its sources, and can decline when the documents contain no answer.

**[Download the book (PDF in Russian)](book/RAG_poisk_kontekst_otvet.pdf?raw=true)** · [Chapters](README.md#главы) · [Quick start](#quick-start) · [Instructions for agents](#for-agents)

Ilya Utov · [Telegram](https://t.me/gorilla_under_hood) · [По-русски](README.md)

## Quick start

Use Node.js 24. Once cloned, these exercises run without package installation or network access.

```bash
git clone https://github.com/ilyautov/rag-manual-lab.git
cd rag-manual-lab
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

[Download the current PDF](book/RAG_poisk_kontekst_otvet.pdf?raw=true) · [View it on GitHub](book/RAG_poisk_kontekst_otvet.pdf) · [Release archive](https://github.com/ilyautov/rag-manual-lab/releases)

## Series

1. [LLM Theory and AI Lab Practice](https://github.com/ilyautov/llm-manual-lab)
2. [Agent Engineering](https://github.com/ilyautov/agents-manual-lab)
3. RAG: Search, Context, Answer (this repo)

## Licenses

[Book and illustrations (CC BY-NC 4.0)](LICENSE-BOOK.md) · [Laboratory code (MIT)](LICENSE-CODE.txt). Font licenses are in [fonts/](fonts/).
