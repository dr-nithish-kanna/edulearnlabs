# Hazel’s Post Office

Game 7 · MVP 9 · Pre-K reading · Letter Tap · Built for playtesting

[View the static counter scene](../brand/letter-tap/preview.html)

## One skill

Match a printed uppercase letter to the same uppercase letter among nearby choices. Hazel names each letter aloud. A child playing silently can still solve every round. Report visual matching only. Identifying a letter by ear and connecting it to its sound need separate exercises.

## Creative choices

| Decision | Recommended | Alternative |
|---|---|---|
| Action | Tap the matching envelope once (quiz) | Slide a letter into a marked mailbox (slot-build with tap fallback) |
| Reward | Add a picture stamp to a postcard (site reward) | Reveal the next house on a delivery route (site reward) |
| Feel | Sunny village post office with Hazel (quiz skin) | Moonlit owl express with lanterns (quiz skin) |

One tap keeps the motor demand low. A postcard shows progress in very little space. Keep stamps off the choices so a favorite picture never gives away the answer.

## A first delivery

Hazel holds up M and says “Find M.” Two cream envelopes show O and M. Tapping the sample repeats the letter name. A tap on O briefly dims that envelope and Hazel repeats the prompt. Further misses highlight the sample with an underline and a slow color sweep. Reduced motion keeps the underline. Never trace a choice, move the envelopes or solve for the child.

Tap M and Hazel says “M!” The envelope slips into the outgoing tray. A little sun stamp appears on the postcard after speech finishes. Lock duplicate taps during delivery. With reduced motion, swap directly to the stamped card. After six deliveries, show the postcard with sun, leaf, shell, kite, pear and moon stamps. Offer another card or finish. Another card starts at the original host level with fresh choices and six empty spaces. Every solved round earns a stamp, including retries.

## First playtest

| Step | Choices | Sample round | Change |
|---|---|---|---|
| 1 | 2 | M among O M | Strongly different outlines |
| 2 | 3 | T among T O M | One extra envelope |
| 3 | 3 | P among R P O | One similar outline |

Start with M O T A S L. Add P R and E F for the last step. Advance after two consecutive first-try matches. Stay on the current step after a miss. Shuffle positions, use exactly one match and avoid consecutive identical targets. Revisit a missed target after an intervening delivery. Expand to A through Z after testing letterforms and spoken names.

## Checks before building

- Try the scene muted at 667 × 375 and on a tablet. Can a child start without an adult reading the prompt? Watch for tapping the sample repeatedly or following a favorite position.
- Use identical letterforms, ink and envelope sizes. Keep targets at least 64 CSS pixels. Support Tab, Enter and Space, visible focus and spoken labels. Give replay an accessible name.
- Verify the current kit revision first. The local kit reports 0.1.0 while Bead Parlor documents 0.7.0. Check whether quiz supports letter choices and hints without revealing the answer. If needed, design an opt-in change and regression test existing games.
- Keep the postcard session-only for the trial. Review site storage separately before promising a lasting album.

## Build notes

The game uses the kit protocol 1 host bridge and a local quiz renderer to support retries. It leaves the shared kit unchanged. Tap the entire prompt to repeat the instruction. The ten-letter pilot uses M O T A S L, then P R E F for close comparisons. The website stores session progress and missed letters. Stamps stay in the active game.

Run the website build and Astro preview on port 4321. With Playwright available, run `node tests/post-office.cjs` to verify a touch playthrough and the saved session.
