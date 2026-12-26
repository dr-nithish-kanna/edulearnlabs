const STARTER_LETTERS = Object.freeze(['M', 'O', 'T', 'A', 'S', 'L']);
const LATER_LETTERS = Object.freeze(['P', 'R', 'E', 'F']);

/** Builds one six delivery session of visual letter matching rounds. */
export class Deck {
  constructor({ random = Math.random, startLevel = 1, practiceItems = [] } = {}) {
    if (![1, 2, 3].includes(startLevel)) throw new RangeError('startLevel must be 1, 2, or 3.');
    if (!Array.isArray(practiceItems) || practiceItems.some((item) => typeof item !== 'string' || !/^[A-Z]$/.test(item))) {
      throw new TypeError('practiceItems must be an array of uppercase single letters.');
    }
    this.random = random;
    this.completed = 0;
    this.level = startLevel;
    this.firstTryStreak = 0;
    this.previousTarget = null;
    this.current = null;
    this.missed = [];
    this.practiceItems = [...practiceItems];
  }

  next() {
    if (this.completed >= 6) return null;
    if (this.current) throw new Error('Solve the current round before requesting another.');

    const index = this.completed;
    const dueMiss = this.missed.findIndex((item) => item.due <= index);
    let target;
    if (dueMiss !== -1) {
      target = this.missed.splice(dueMiss, 1)[0].target;
    } else {
      const pool = this.level < 3 ? STARTER_LETTERS : [...STARTER_LETTERS, ...LATER_LETTERS];
      const candidates = (this.level === 3 ? LATER_LETTERS : pool).filter((letter) => letter !== this.previousTarget);
      const practiceIndex = this.practiceItems.findIndex((letter) => pool.includes(letter) && letter !== this.previousTarget);
      target = practiceIndex >= 0
        ? this.practiceItems.splice(practiceIndex, 1)[0]
        : this.pick(candidates);
    }

    // Level one uses two choices; later levels use three. At level three,
    // favor a visually similar distractor when the available pool permits it.
    const pool = this.level < 3 ? STARTER_LETTERS : [...STARTER_LETTERS, ...LATER_LETTERS];
    const distractorPool = pool.filter((letter) => letter !== target);
    const chosen = this.level === 3
      ? this.levelThreeDistractors(target, distractorPool)
      : [];
    while (chosen.length < (this.level === 1 ? 1 : 2)) {
      const remaining = distractorPool.filter((letter) => !chosen.includes(letter));
      chosen.push(this.pick(remaining));
    }
    const choices = this.shuffle([target, ...chosen]);
    this.current = { target, choices, level: this.level };
    this.previousTarget = target;
    return { ...this.current, choices: [...choices] };
  }

  solve(firstTryBoolean) {
    if (!this.current) throw new Error('There is no active round to solve.');
    if (typeof firstTryBoolean !== 'boolean') throw new TypeError('firstTryBoolean must be a boolean.');

    const result = { ...this.current, choices: [...this.current.choices], firstTry: firstTryBoolean };
    if (firstTryBoolean) {
      this.firstTryStreak += 1;
      if (this.firstTryStreak >= 2 && this.level < 3) {
        this.level += 1;
        this.firstTryStreak = 0;
      }
    } else {
      this.firstTryStreak = 0;
      this.missed.push({ target: this.current.target, due: this.completed + 2 });
    }
    this.completed += 1;
    this.current = null;
    return result;
  }

  pick(items) {
    if (items.length === 0) throw new Error('No letters available for this round.');
    return items[Math.floor(this.random() * items.length)];
  }

  shuffle(items) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }


  levelThreeDistractors(target, candidates) {
    const partner = { P: 'R', R: 'P', E: 'F', F: 'E' }[target];
    if (partner) {
      const filler = this.pick(candidates.filter((letter) => letter !== partner));
      return [partner, filler];
    }
    return ['P', 'R'];
  }
}
