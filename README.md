# Mishghal | مِشغل
### Innovation Lab Resource Booking Agent

An Arabic workspace for exploring lab resources, retrieving approved policies, and reviewing a draft before explicitly confirming a mock request.

**Developed by Sara Mohammed Alhamdan** · Individual project

[![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/SaraAlhamdan/mishghal-agent/blob/main/Mishghal.ipynb)

**Try the final result:** open the notebook, run all cells, then explore **Section 8 — Interactive workspace**. No API key, GPU, or package installation is required.

![Mishghal workflow overview](assets/workflow.svg)

> **بالعربي:** مِشغل يساعدك في معرفة شروط استخدام المختبر والتحقق من المواعيد وتجهيز طلب تجريبي. يعرض المسودة قبل التأكيد، ويوثّق مصدر الإجابة، ويمنع تكرار الطلب عند إعادة تأكيد المسودة نفسها.
>
> This is a **rule-based teaching simulator**, not a live language model or a real booking service.

## Project overview

A lab receives policy questions, availability inquiries, and booking requests. Mishghal separates **information**, **a draft**, and **a recorded request**. It asks for missing details, validates inputs before tools, checks safety eligibility, and records only an explicitly confirmed, matching draft.

The optional interface provides:

- An Arabic, right-to-left workspace with responsive layouts.
- Resource cards and slots from the actual availability table.
- A reviewable draft, explicit confirmation, and a mock-request receipt.
- Policy citations, a response trace, and session-specific records.
- A policy-source view and an evaluation dashboard reading `runs.jsonl`.

## Key results

| Recorded behaviour | Result | Evidence |
|---|---|---|
| Acceptance, additional cases, and budget comparison | **18/18 passed** | [Run log](runs.jsonl), [case specifications](tests/cases.json) |
| Optional UI adapter | **8/8 integration checks passed** | [Adapter tests](tests/test_ui.py) |
| Draft before confirmation | 0 new requests | C06 |
| Matching first confirmation | 1 new request; 2 tool calls | C07 |
| Repeat confirmation of a recorded draft | Same ID; 0 new requests; 0 calls | C12 |
| L002 requesting the printer | Rejected with M02 | C09 |
| Invalid calendar date | Requests correction; 0 calls | C10 |
| Confirmation of an old slot after an amendment | No request recorded | C13 |

These results describe the specified tests, **not general accuracy**.

### Tool-call-limit comparison

Both independent runs restore an identical starting draft, use the same message, and verify the same source-data fingerprint. Setup calls and checks internal to a tool are excluded from the confirmation-turn budget.

| Limit | Agent calls | New requests | Result |
|---|---|---|---|
| 1 | `check_availability` | 0 | Abstains: no call remains for recording |
| 2 | `check_availability`, `create_request` | 1 | `REQ-001` |

Successful availability checking alone does not imply successful execution.

## Technical design

The notebook is the **single source of agent logic**. The standalone UI loads only cells tagged `mishghal-core`; it does not duplicate the agent implementation.

| Component | Implementation |
|---|---|
| Message understanding | Explicit Arabic/English aliases, validation, and intent-routing rules |
| Policy retrieval | Keyword lookup in M01–M04; returns approved text and clause IDs |
| Draft state | Per-session details and stable key; changes require a new key and confirmation |
| Idempotency | The same key and payload reuse the existing record; conflicting payloads are rejected |
| Evaluation | Expected/observed results, calls, request-count changes, and dataset SHA-256 |
| Interface | HTML, CSS, JavaScript, and a Python standard-library HTTP adapter |
| Colab integration | Kernel-port iframe displaying the running local interface |

The HTTP routes carry UI requests; they are **not additional agent tools**. A lock serialises UI actions. The confirmation button sends the key of the displayed draft. Editing fields hides the old button until the changed draft is reviewed.

## Repository structure

| Path | Purpose |
|---|---|
| [Mishghal.ipynb](Mishghal.ipynb) | Ordered setup, instructions, tools, agent, tests, results, export, and optional UI |
| [data/](data/) | Original synthetic policies, resources, learners, and slots |
| [prompts/mishghal.v1.md](prompts/mishghal.v1.md) | Versioned behavioural instructions |
| [tests/cases.json](tests/cases.json) | 18 cases with predefined expectations |
| [runs.jsonl](runs.jsonl) | Saved evaluation evidence |
| [app.py](app.py) | Local HTTP adapter and session-aware UI actions |
| [runtime.py](runtime.py) | Loads tagged notebook cells into a temporary workspace |
| [ui/](ui/) | Arabic interface, styling, and interaction code |
| [tests/test_ui.py](tests/test_ui.py) | Confirmation, concurrency, stale keys, safety, isolation, and HTTP tests |
| [docs/explain-the-project.md](docs/explain-the-project.md) | Arabic presentation script and interview vocabulary |
| [assets/workflow.svg](assets/workflow.svg) | Workflow illustration |

## Quick start

### Google Colab — recommended

1. Open the notebook using the badge above, or upload `Mishghal.ipynb` to Colab.
2. Connect to a standard Python runtime and choose **Runtime → Run all**.
3. Confirm that the evaluation prints **18/18** passed.
4. Scroll to **Section 8 — Interactive workspace** to use the interface.

The notebook embeds all required data and UI files. It recreates them under `/content/mishghal-agent` without downloading executable code from another repository. If the runtime disconnects, reconnect and rerun. The UI depends on the running Python session.

**Two-minute demonstration**

1. Keep L001, studio, 2027-03-10, and 10:00.
2. Select **مراجعة مسودة الطلب**; no request is recorded.
3. Select **أؤكد هذه المسودة وأسجّل طلبًا تجريبيًا**; an ID appears.
4. Select **إعادة التأكيد**; the ID stays the same, with zero additional calls.
5. Try L002 with the printer, then ask about printing prices.
6. Open **نتائج الاختبارات** to show the controlled budget comparison.

### Local execution

Requires Python 3.10+. No additional packages are needed for the core or standalone UI.

```bash
git clone https://github.com/SaraAlhamdan/mishghal-agent.git
cd mishghal-agent
python app.py
```

Open **http://127.0.0.1:8765**. Stop the server with `Ctrl+C`.

```bash
python -m unittest discover -s tests -p "test_*.py" -v
```

The local dashboard reads the saved evaluation log. **Run the notebook** to reproduce the 18-case evaluation. Opening a browser does not generate new test results.

The display font uses IBM Plex Sans Arabic from Google Fonts, with a system-font fallback.

## Dataset and tool contract

All records are **synthetic assignment fixtures**. The dataset has 3 resources, 2 learners, 6 slots, and 4 policy clauses. Dates are fixed in March 2027; times use **Asia/Riyadh**.

The studio and workroom do not require safety training. The printer does. CSV `true`/`false` strings are explicitly converted to Python booleans.

Exactly two tools are exposed to the agent:

| Tool | Contract |
|---|---|
| `check_availability(resource_id, date, start_time)` | Read-only: `available`, `unavailable`, or `no_match`. Missing rows are not treated as booked slots. |
| `create_request(learner_id, resource_id, date, start_time, request_key)` | Re-checks eligibility and availability internally, then records a local mock request. Repeated keys are idempotent. |

Responses include `status`, `message`, `citations`, `tool_calls`, and `request_id`. No ID is returned before a mock record exists.

### Evaluation coverage

- **C01–C12:** assignment acceptance examples.
- **C13:** custom amendment test; an old confirmation cannot record the changed draft.
- **C14–C16:** missing slot, ambiguous reply, and missing details.
- **L1–L2:** controlled tool-call-limit comparison.

Each run records expectations, observations, setup trace, source-data fingerprint, starting draft, and request counts. Evaluation resets sessions between independent cases and replaces `runs.jsonl` on rerun. The optional UI starts after evaluation.

### Success, abstention, and correction

| Example | Behaviour |
|---|---|
| L001 requests an available studio slot and explicitly confirms | One mock request |
| “كم رسوم الطباعة؟” | Abstains; no prices in the approved policies |
| A request for 2027-02-30 | Asks for a valid date; no tool calls |
| “يمكن” after a draft | Waits for explicit confirmation |
| Confirmation naming an old slot after a change | Requires confirmation of the current draft |

## Limitations

- Parsing supports specific phrases and aliases. Unfamiliar wording may need clarification. No live LLM, embeddings, model training, or API-key integration is claimed.
- The demo does not reserve inventory or change availability. Different confirmed drafts can reference the same fixture slot.
- Requests are in memory. A new UI session starts a separate conversation; restarting the server or rerunning evaluation clears runtime state.
- This is a local/Colab teaching demo, not a public production deployment. It has no real identity verification, calendar integration, payments, or persistent database.
- The Python backend and notebook are automatically checked. Colab iframe rendering also depends on the browser and active Colab runtime.
- Passing these tests demonstrates the covered behaviours, not every possible input.

## Training-program attribution

Developed as an **Optional Excellence Project** for **Building AI Agent Systems (AE-203)** at **SDAIA Academy**.

مشروع اختياري ضمن مسار التميّز في برنامج **بناء أنظمة وكلاء الذكاء الاصطناعي (AE-203)** — **أكاديمية سدايا**.

Training-program reference: [SDAIA Academy on GitHub](https://github.com/SDAIAAcademy).

