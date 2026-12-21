# Routine import format

Lifts imports routines from JSON in the `lifts-routines` format, version 1. Open
**Progress → Tools → Import Routines**, paste the JSON and press **Check**. Lifts lists every
problem with its routine and exercise number and saves nothing until all are fixed. Then
**Import** adds the routines; existing routines are never changed.

The parser and its limits live in `src/workout/routine-import.ts`.

## Using an AI agent

**Share AI Prompt** in the import sheet shares (or, on the web, copies) a prompt built from
your own data:

- the format and its rules, below;
- the exercises you log most, so the agent picks machines your gyms have;
- your current routines in this format, so the agent can build on them;
- your whole exercise library, custom exercises included, as `exerciseId: name [equipment;
  primary muscles]`.

Paste the prompt into the agent, add what you want ("a 4-day upper/lower split for a cut,
45 minutes per session"), and paste its answer back into Lifts. A Markdown code fence or a
sentence around the JSON is ignored.

## Format

```json
{
  "format": "lifts-routines",
  "version": 1,
  "routines": [
    {
      "name": "Upper A",
      "folder": "Upper / Lower",
      "notes": "Optional notes for the whole routine",
      "exercises": [
        { "exerciseId": "Triceps_Pushdown", "sets": 3, "reps": "8-12", "restSeconds": 90 },
        { "exerciseId": "Butterfly", "sets": 2, "reps": "12-15", "restSeconds": 60, "superset": "A" },
        { "exerciseId": "Reverse_Machine_Flyes", "sets": 2, "reps": "12-15", "restSeconds": 60, "superset": "A" }
      ]
    }
  ]
}
```

| Field | Required | Rule |
|---|---|---|
| `format` | no | `"lifts-routines"` when present |
| `version` | no | `1` when present; a higher version is refused |
| `routines` | yes | 1 to 50 routines. A single routine object or a bare list of routines is accepted too |
| `name` | yes | at most 80 characters |
| `folder` | no | at most 80 characters; defaults to *Imported* |
| `notes` | no | at most 2000 characters |
| `exercises` | yes | 1 to 40, in the order they are done |
| `exerciseId` | one of the two | an ID from your library, matched exactly |
| `exercise` | one of the two | a name; matched exactly (ignoring case), else by the CSV importer's aliases with a warning. A name nothing matches is an error, never a new custom exercise |
| `sets` | yes | whole number, 1 to 20 |
| `reps` | yes | `"10"`, `"8-12"`, `"10, 8, 6"` or `"AMRAP"`; a number is read as text; targets 1 to 100 |
| `restSeconds` | no | whole number, 0 to 3600; 0 turns the timer off; defaults to the app's default rest |
| `superset` | no | a letter; exercises sharing it in one routine form a superset. A letter on one exercise is dropped with a warning |

Weights are not part of a routine. Lifts suggests them from your own history at the gym you
train at, so a routine stays reusable across gyms.

A routine whose name already exists in the same folder is imported as a second routine, with a
warning.
