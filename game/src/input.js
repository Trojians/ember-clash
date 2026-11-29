// Ember Clash — one keyboard, two fighters, plus the menu keys.
//
// Keys are read by `code` (the physical key), so keyboard layouts do not
// matter. Attack presses are buffered for a short window, so a jab tapped
// during hitstop still comes out when the fighter recovers.

export const P1_BINDINGS = {
  left: 'KeyA', right: 'KeyD', jump: 'KeyW', guard: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', special: 'KeyH',
};

export const P2_BINDINGS = {
  left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', guard: 'ArrowDown',
  light: 'KeyK', heavy: 'KeyL', special: 'Semicolon',
};

export const MENU_KEYS = {
  confirm: ['Space', 'Enter'],
  back: ['Escape'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
};

/** How long a tapped key stays buffered, in milliseconds. */
const TAP_WINDOW_MS = 150;

const SCROLL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

/** The shared keyboard: which keys are held, and which were just tapped. */
export class Keyboard {
  constructor() {
    this.heldKeys = new Set();
    this.tapTimes = new Map(); // code -> performance.now() of the latest press
    this.onFirstPress = null;
    this._keyDown = (event) => {
      if (SCROLL_KEYS.has(event.code)) event.preventDefault();
      if (!event.repeat) {
        this.tapTimes.set(event.code, performance.now());
        if (this.onFirstPress) {
          const callback = this.onFirstPress;
          this.onFirstPress = null;
          callback();
        }
      }
      this.heldKeys.add(event.code);
    };
    this._keyUp = (event) => this.heldKeys.delete(event.code);
    // A key released while the tab is hidden never sends keyup: let go of all.
    this._blur = () => this.heldKeys.clear();
    window.addEventListener('keydown', this._keyDown);
    window.addEventListener('keyup', this._keyUp);
    window.addEventListener('blur', this._blur);
  }

  detach() {
    window.removeEventListener('keydown', this._keyDown);
    window.removeEventListener('keyup', this._keyUp);
    window.removeEventListener('blur', this._blur);
  }

  isDown(code) {
    return this.heldKeys.has(code);
  }

  /** True while the press is still inside the tap window; consumes the tap. */
  wasTapped(code) {
    const at = this.tapTimes.get(code);
    if (at === undefined) return false;
    if (performance.now() - at <= TAP_WINDOW_MS) {
      this.tapTimes.delete(code);
      return true;
    }
    return false;
  }

  /** True if any of the given codes was freshly tapped. */
  anyTapped(codes) {
    return codes.some((code) => this.wasTapped(code));
  }

  dropTaps() {
    this.tapTimes.clear();
  }
}

/** One player's view over the shared keyboard: axes and buffered buttons. */
export class FighterControls {
  constructor(keyboard, bindings) {
    this.keyboard = keyboard;
    this.bindings = bindings;
  }

  /** -1 toward the left, 0 still, +1 toward the right (raw; the match turns it into toward/away). */
  moveAxis() {
    const left = this.keyboard.isDown(this.bindings.left) ? -1 : 0;
    const right = this.keyboard.isDown(this.bindings.right) ? 1 : 0;
    return left + right;
  }

  jumpHeld() {
    return this.keyboard.isDown(this.bindings.jump);
  }

  guardHeld() {
    return this.keyboard.isDown(this.bindings.guard);
  }

  jumpTapped() {
    return this.keyboard.wasTapped(this.bindings.jump);
  }

  lightTapped() {
    return this.keyboard.wasTapped(this.bindings.light);
  }

  heavyTapped() {
    return this.keyboard.wasTapped(this.bindings.heavy);
  }

  specialTapped() {
    return this.keyboard.wasTapped(this.bindings.special);
  }
}
