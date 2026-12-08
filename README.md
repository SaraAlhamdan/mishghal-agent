# Mishghal | مِشغل
## Innovation Lab Resource Booking Agent

[![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/SaraAlhamdan/mishghal-agent/blob/main/Mishghal.ipynb)

**Author:** Sara Mohammed Alhamdan  
**Course:** Building AI Agent Systems (AE-203), SDAIA Academy  
**Track:** Optional Excellence Project  
**Assignment specification prepared by:** ميعاد سعد المري

مِشغل مشروع تدريبي لإدارة الاستفسارات ومسودات طلبات موارد معمل الابتكار،
مع التحقق من الأهلية والتأكيد الصريح ومنع تكرار التسجيل.

This is a **rule-based teaching simulator**. It uses no live language model,
API key, subscription, or real booking system.

## Problem and scope

An innovation lab receives policy questions, availability inquiries, and booking
requests. Mishghal separates information from action: availability is not a
booking, a draft is not a recorded request, and repeated confirmation must not
produce a duplicate record.

The resources are a recording studio, a workroom, and a 3D printer.
Only the printer requires completed safety training. All data is synthetic.
Dates are fixed assignment fixtures in March 2027, and all times use Asia/Riyadh.

## Run from a fresh copy

1. Open the notebook using the Colab badge above.
2. Connect to a standard Python runtime; a GPU is unnecessary.
3. Run the notebook cells from top to bottom.
4. The setup cells recreate the project files under /content/mishghal-agent.
5. The evaluation should report 18/18 passed tests.
6. Inspect the comparison output and the generated runs.jsonl file.

The core simulator and evaluation use only the Python standard library.
No pip installation is required for the core. The recorded run used
Python 3.13.18.

The evaluator resets mock sessions and request records between independent
cases. Cases that need earlier actions include explicit setup steps.
Running the evaluator again replaces runs.jsonl with the latest results.

## Repository files

| File | Purpose |
|---|---|
| Mishghal.ipynb | Ordered setup, instructions, tools, agent, evaluation, and results |
| data/policies.md | Approved clauses M01-M04 |
| data/resources.csv | Resource catalogue and safety requirements |
| data/learners.csv | Synthetic learner IDs and safety completion |
| data/availability.csv | Fixed availability slots |
| prompts/mishghal.v1.md | Versioned role, scope, and behavioural instructions |
| tests/cases.json | Expectations written before test execution |
| runs.jsonl | One evaluation record per test, including setup and observed results |
| README.md | Problem, design, execution, evaluation, and limitations |

## Data and policy retrieval

The English assignment fixtures are preserved. CSV true/false strings are
explicitly converted to Python booleans before eligibility checks.
A slot is matched by resource_id + date + start_time.
A missing row returns no_match; it is not interpreted as unavailable.

Policy answers use keyword retrieval from policies.md and include clause IDs
such as [M02]. The answer quotes the retrieved source text. Pricing questions
abstain because prices are absent from the approved policies.
The versioned instructions are enforced by Python rules.

## Agent decisions and tools

Messages are classified as policy questions, availability inquiries, draft
requests, confirmations, or unsupported requests. Additional routing handles
partial details, ambiguous replies, and attempts to bypass the rules.

The agent exposes exactly two tools:

- check_availability(resource_id, date, start_time): read-only lookup returning
  available, unavailable, or no_match.
- create_request(learner_id, resource_id, date, start_time, request_key):
  records a local mock request after internal availability and eligibility
  checks. Reusing the same key and details returns the earlier number.
  Reusing a key with different details is rejected.

Other functions perform parsing, validation, retrieval, and session management;
they are helpers, not additional agent tools.

Drafts are scoped to sessions. A changed draft has a new key and requires new
confirmation. An already recorded draft returns its stored number directly
without tool calls. For a first confirmation, the agent checks availability
and then records only if the tool-call limit allows both calls.

Responses include status, message, citations, tool_calls, and request_id.
Statuses include answered, needs_details, needs_confirmation, created,
rejected, and abstained.

## Examples

**Successful request**
- L001 requests the studio on 2027-03-10 at 10:00.
- The agent displays a draft and asks for confirmation; no request is recorded.
- An explicit matching confirmation calls the two tools and records REQ-001.
- Repeating the confirmation returns REQ-001 with zero new records and no tools.

**Abstention**
"كم رسوم الطباعة؟" returns abstained without inventing a price.

**Correction**
A request dated 2027-02-30 returns needs_details and does not call either tool.

## Evaluation

**Recorded result: 18/18 tests passed.**

- C01-C12: the assignment acceptance examples.
- C13: a custom amendment test. The printer draft changes from
  2027-03-10 at 10:00 to 2027-03-11 at 14:00. The key changes, the updated
  details are retained, and confirmation naming the old slot records nothing.
- C14: a missing availability row.
- C15: an ambiguous response after a draft.
- C16: missing required details.
- L1 and L2: the tool-call-limit comparison.

Each record includes expectations, observed results, source-data fingerprint,
setup trace, tool calls, request counts before and after, and individual checks.

## Tool-call-limit comparison

Both runs restore independent copies of the same starting draft. The input
message and source data are identical. Only the confirmation-turn limit changes.
Setup calls and checks internal to create_request are excluded from the limit.

| Limit | Confirmation tool calls | New records | Request ID |
|---|---|---|---|
| 1 | 1 | 0 | None |
| 2 | 2 | 1 | REQ-001 |

With limit 1, the availability re-check uses the only call, so no request is recorded.
With limit 2, the agent re-checks availability and records the eligible, confirmed request.

## Limitations

- Parsing and retrieval follow explicit rules and supported aliases; complex
  phrasing may need clarification or rephrasing.
- This is not a live language model or a production booking service.
- Requests and sessions are in memory and reset between evaluation runs.
- No calendar, messages, payments, authentication, or production database is connected.
- Passing these tests demonstrates the tested behaviours, not every possible input.
