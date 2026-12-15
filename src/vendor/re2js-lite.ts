/**
 * Stand-in for the re2js package, a 260 kB regular-expression engine.
 *
 * Firestore imports re2js only to run the regex functions of "pipeline" queries (like,
 * regexContains, regexMatch) on the device. Hisaab never builds a pipeline query, yet the
 * engine was part of the first download for every visitor, about a seventh of it.
 * vite.config.ts points `re2js` here instead. The browser's own RegExp does the two checks
 * Firestore asks for; where RE2 and JavaScript read a pattern differently, only a pipeline
 * query could notice.
 *
 * tests/re2js-shim.test.ts fails if a Firebase update starts using more of re2js than this.
 */
export class RE2JS {
  private readonly anywhere: RegExp;
  private readonly whole: RegExp;

  private constructor(pattern: string) {
    // Throws on a pattern it can't read, as re2js does; Firestore catches that.
    this.anywhere = new RegExp(pattern, 'u');
    this.whole = new RegExp(`^(?:${pattern})$`, 'u');
  }

  static compile(pattern: string): RE2JS {
    return new RE2JS(pattern);
  }

  /** The pattern matches the whole input. */
  matches(input: string): boolean {
    return this.whole.test(input);
  }

  /** The pattern matches somewhere in the input. */
  test(input: string): boolean {
    return this.anywhere.test(input);
  }
}
