const BASE = Object.freeze(['circle', 'square', 'triangle']);
const EXTRA = Object.freeze(['oval', 'rectangle']);
const LEVEL_THREE_TARGETS = Object.freeze(['square', 'triangle', 'rectangle']);

/** Creates up to six shape matching rounds for Coral Cove. */
export class Deck {
  constructor({ random = Math.random, startLevel = 1, practiceItems = [] } = {}) {
    if (![1, 2, 3].includes(startLevel)) throw new RangeError('startLevel must be 1, 2, or 3.');
    if (!Array.isArray(practiceItems) || practiceItems.some((item) => typeof item !== 'string' || ![...BASE, ...EXTRA].includes(item))) {
      throw new TypeError('practiceItems must contain supported lowercase shape names.');
    }
    this.random = random;
    this.level = startLevel;
    this.practiceItems = [...practiceItems];
    this.completed = 0;
    this.streak = 0;
    this.previousTarget = null;
    this.missed = [];
    this.current = null;
  }

  next() {
    if (this.completed >= 6) return null;
    if (this.current) throw new Error('Solve the current round before requesting another.');
    const pool = this.level < 2 ? BASE : [...BASE, ...EXTRA];
    const index = this.completed;
    const missedIndex = this.missed.findIndex((item) => item.due <= index);
    let target;
    if (missedIndex >= 0) target = this.missed.splice(missedIndex, 1)[0].target;
    else {
      const practiceIndex = this.practiceItems.findIndex((item) => pool.includes(item) && item !== this.previousTarget);
      if (practiceIndex >= 0) target = this.practiceItems.splice(practiceIndex, 1)[0];
      else if (this.level === 3) target = this.pick(LEVEL_THREE_TARGETS.filter((item) => item !== this.previousTarget));
      else target = this.pick(pool.filter((item) => item !== this.previousTarget));
    }
    const count = this.level === 1 ? 2 : 3;
    const distractors = this.shuffle(pool.filter((item) => item !== target)).slice(0, count - 1);
    const choices = this.shuffle([target, ...distractors]);
    this.current = { target, choices, level: this.level };
    this.previousTarget = target;
    return { ...this.current, choices: [...choices] };
  }

  solve(firstTryBoolean) {
    if (!this.current) throw new Error('There is no active round to solve.');
    if (typeof firstTryBoolean !== 'boolean') throw new TypeError('firstTryBoolean must be a boolean.');
    const result = { ...this.current, choices: [...this.current.choices], firstTry: firstTryBoolean };
    if (firstTryBoolean) {
      this.streak += 1;
      if (this.streak === 2 && this.level < 3) {
        this.level += 1;
        this.streak = 0;
      }
    } else {
      this.streak = 0;
      this.missed.push({ target: this.current.target, due: this.completed + 2 });
    }
    this.completed += 1;
    this.current = null;
    return result;
  }

  pick(items) { return items[Math.floor(this.random() * items.length)]; }

  shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
}
