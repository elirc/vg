# Compare: my review vs the reference

Fill this in *after* `MY_REVIEW.md`, with `training/_answers/review.md` open.

| Ref # | Reference finding (short) | Did I find it? (yes / partly / no) | If partly or no: what I looked at instead |
|---|---|---|---|
| R1 | | | |
| … | | | |

## Findings I had that the reference doesn't
| My finding | Real? (verify with code or a harness test) | Severity I'd keep |
|---|---|---|

## Pattern behind my misses (pick at most 3, and be honest)
- [ ] I read code top to bottom instead of following **one record through its lifecycle**
- [ ] I trusted names and comments (`isCurrent`, "encrypted", "outbox") without checking the call sites
- [ ] I didn't ask "what if this runs twice / half-way / concurrently"
- [ ] I didn't check **types at the boundary** (BigInt, Decimal, Date, time zones)
- [ ] I reviewed each file alone and missed cross-file interactions (e.g. the comp writer + the payroll reader)
- [ ] Other:

## One habit I'll use on the next review
>
