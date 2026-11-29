# Example: planning a feature with parallel experts

**Request:** "Mark sights that need tickets booked ahead."

## Plan
| Phase | Task | Owner | Runs with |
|---|---|---|---|
| 1 | Which of the user's sights need booking, with official links and dates checked | `travel-planner-italy` | parallel |
| 1 | How the flag looks in the stop row and what it says; where the booking link goes | `ux-designer-apple-hig` (Wren) | parallel |
| 1 | Data design: a small, dated list of book-ahead sights vs. asking Google Places | `software-architect` | parallel |
| 2 | Visual style of the flag (icon, color, dark mode) | `ui-designer-apple-liquid-glass` (Sable) | after Wren |
| 2 | Build matching of stops to the list | `maps-places-integration` | after architect + travel planner |
| 3 | Test: flag shows for the Colosseum, not for Ponte Sisto; links escaped; no new paid calls | `qa-engineer` | after build |
| 3 | Review links and new `innerHTML` | `security` | with QA |

Phase 1 is three Agent calls **in one message**. Phase 2 waits for the phase 1 reports it needs.

## Brief sent to the travel planner (phase 1)
> Goal: the user wants stops that need tickets booked ahead to be flagged in the Italy Itinerary app.
> Your part: from the user's list (Colosseum, Roman Forum, Palatine Hill, Pantheon, St Peter's Basilica,
> Uffizi, David/Accademia, Doge's Palace, Saint Mark's Basilica, Casa di Giulietta, Arena di Verona,
> Tower of Pisa…), say which need advance booking, with the official booking URL and the date you checked.
> Use `knowledge/travel-planner-italy/docs/` first. Don't edit code. Report in the team format;
> put UI ideas under Handoffs for Wren.

## Why this is good
- Each task has one owner and a clear "done".
- Independent work starts together; dependent work waits only for what it needs.
- QA and security are in the plan from the start, not added at the end.
