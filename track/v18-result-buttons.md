# Track v18 — Fix dead buttons on the result screen

Branch: `feature/volume-settings`

## Bug

On game over, "Try again" and "Level select" did nothing — and after the
first click, *every* button on the screen was dead.

## Root cause

`ResultScene` passed bare method references into `transition()`:

```ts
onClick: () => this.transition(complete ? this.toSelect : this.retry)
```

`transition()` invokes the action later via `time.delayedCall`, so `this`
was `undefined` → `TypeError` inside the callback. Worse, `leaving` was
already set to `true` before the call, so the guard blocked all further
clicks — one bad click bricked the whole screen.

## Fix

Wrapped both in arrow functions so the receiver is captured:

```ts
onClick: () => this.transition(complete ? () => this.toSelect() : () => this.retry())
```

The complete-run-without-next path ("Back to level select") had the same
bug and is fixed by the same change. The "Level select" button was
already bound correctly but became unreachable once `leaving` latched.

## Verification

- `npm run typecheck` clean.
- Keyboard paths (ENTER/ESC/R) were already arrow-bound and unaffected.
