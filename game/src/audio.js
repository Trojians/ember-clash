// Ember Clash — every sound is synthesized with WebAudio. No audio files,
// no network. A small synth (pitched tones plus filtered noise bursts) for
// the hits, and a scheduled bass-and-hat loop for the music.

const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export class SoundBank {
  constructor() {
    this.context = null;
    this.masterBus = null;
    this.musicBus = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.ready = false;
  }

  /** Call from a user gesture at least once; browsers block audio before that. */
  unlock() {
    if (this.ready) return;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioCtor();
      this.masterBus = this.context.createGain();
      this.masterBus.gain.value = 0.9;
      this.masterBus.connect(this.context.destination);
      this.musicBus = this.context.createGain();
      this.musicBus.gain.value = 0.14;
      this.musicBus.connect(this.masterBus);
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterBus) this.masterBus.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }

  tone({ freq = 440, slideTo = null, dur = 0.12, type = 'sine', gain = 0.5, delay = 0 }) {
    if (!this.ready || this.muted) return;
    const start = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const env = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(env).connect(this.masterBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  noise({ dur = 0.1, gain = 0.4, freq = 1200, q = 1, delay = 0, type = 'bandpass' }) {
    if (!this.ready || this.muted) return;
    const start = this.context.currentTime + delay;
    const length = Math.max(1, Math.floor(this.context.sampleRate * dur));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = this.context.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.001, start + dur);
    source.connect(filter).connect(env).connect(this.masterBus);
    source.start(start);
  }

  punch(heavy = false) {
    this.tone({ freq: heavy ? 160 : 220, slideTo: 55, dur: 0.14, type: 'triangle', gain: heavy ? 0.8 : 0.55 });
    this.noise({ dur: heavy ? 0.12 : 0.07, gain: heavy ? 0.5 : 0.3, freq: heavy ? 700 : 1400 });
  }

  kick() {
    this.tone({ freq: 120, slideTo: 40, dur: 0.18, type: 'sine', gain: 0.85 });
    this.noise({ dur: 0.1, gain: 0.45, freq: 900 });
  }

  guardHit() {
    this.tone({ freq: 1240, slideTo: 900, dur: 0.07, type: 'square', gain: 0.16 });
    this.noise({ dur: 0.06, gain: 0.22, freq: 3200, q: 6 });
  }

  whiff() {
    this.noise({ dur: 0.09, gain: 0.12, freq: 2400 });
  }

  fireball() {
    this.noise({ dur: 0.35, gain: 0.35, freq: 500, q: 0.7 });
    this.tone({ freq: 320, slideTo: 90, dur: 0.3, type: 'sawtooth', gain: 0.14 });
  }

  rush() {
    this.noise({ dur: 0.3, gain: 0.4, freq: 300, q: 0.8 });
    this.tone({ freq: 90, slideTo: 50, dur: 0.28, type: 'sawtooth', gain: 0.3 });
  }

  jump() {
    this.tone({ freq: 300, slideTo: 620, dur: 0.12, type: 'sine', gain: 0.12 });
  }

  knockout() {
    this.tone({ freq: 70, slideTo: 28, dur: 0.7, type: 'sine', gain: 1.0 });
    this.noise({ dur: 0.5, gain: 0.6, freq: 220, q: 0.6 });
    this.tone({ freq: 55, slideTo: 30, dur: 0.9, type: 'triangle', gain: 0.5, delay: 0.08 });
  }

  roundStart() {
    this.tone({ freq: midiToHz(69), dur: 0.16, type: 'square', gain: 0.2 });
    this.tone({ freq: midiToHz(76), dur: 0.3, type: 'square', gain: 0.22, delay: 0.16 });
  }

  select() {
    this.tone({ freq: 660, dur: 0.07, type: 'square', gain: 0.18 });
    this.tone({ freq: 990, dur: 0.1, type: 'square', gain: 0.18, delay: 0.07 });
  }

  winJingle() {
    [69, 72, 76, 81].forEach((note, i) => {
      this.tone({ freq: midiToHz(note), dur: 0.22, type: 'triangle', gain: 0.25, delay: i * 0.13 });
    });
  }

  /** A driving 112 BPM loop: minor-key bass, a kick on the beat, hats off it. */
  startMusic() {
    if (!this.ready || this.musicTimer) return;
    const bassWalk = [45, 45, 48, 43, 45, 45, 50, 48]; // A minor-ish walk
    const eighth = 60 / 112 / 2;
    this.musicStep = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.context) return;
      const step = this.musicStep % 16;
      const bar = Math.floor(this.musicStep / 16) % bassWalk.length;
      if (step % 2 === 0) {
        const now = this.context.currentTime;
        const osc = this.context.createOscillator();
        const env = this.context.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = midiToHz(bassWalk[bar]);
        env.gain.setValueAtTime(0.5, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + eighth * 1.8);
        osc.connect(env).connect(this.musicBus);
        osc.start(now);
        osc.stop(now + eighth * 2);
      }
      if (step % 4 === 0) this.tone({ freq: 110, slideTo: 45, dur: 0.1, type: 'sine', gain: 0.5 });
      if (step % 4 === 2) this.noise({ dur: 0.03, gain: 0.08, freq: 8000, q: 2 });
      this.musicStep += 1;
    }, eighth * 1000);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}
