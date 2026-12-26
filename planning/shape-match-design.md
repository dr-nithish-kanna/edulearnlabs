# Coral Cove

Game 8 · MVP 2 · Pre-K math · `math.geometry.shape-matching`

Pip the turtle shows a teal sample. Choose the shell with the same silhouette in purple. The different colors keep attention on shape. A fish joins the reef after each successful match, even after retries. Six fish complete a session.

| Level | Choices | What changes |
|---|---|---|
| 1 | Two | Circle, triangle and square |
| 2 | Three | Add oval and oblong rectangle |
| 3 | Three | Tilt the shapes on the shells 28 degrees while the sample stays upright |

After two first-try successes, advance one level. A miss resets the streak, repeats the prompt and dims that shell briefly. Another miss highlights the sample and describes a feature. Revisit missed shapes after an intervening round when space allows. Never indicate the correct shell. Speech is optional. The whole prompt repeats the instruction.

The quiz uses Letter Tap’s game shell and kit host bridge. The website records progress and missed shapes. Fish reset on replay. No shared kit migration is needed.

Run `node tests/coral-cove.cjs` against the Astro preview on port 4321 to check touch play and saved progress. The standalone game tests exercise keyboard input, retries, replay and layout at four viewport sizes.
