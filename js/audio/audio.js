// Prozeduraler Sound über WebAudio — keine externen Assets nötig.
// Wind, Musik-Pads, Zauber, Treffer, Schritte, UI.

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.8;
    this.musicGain = null;
    this.windGain = null;
    this._musicTimer = null;
    this._chordIndex = 0;
  }

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.35;
    this.musicGain.connect(this.master);

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    this.windGain.connect(this.master);

    this._startWind();
    this._startMusic();
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  // ------ Dauer-Effekte ------
  _startWind() {
    const ctx = this.ctx;
    const bufferSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;   // braunlisches Rauschen
      data[i] = last * 3.5;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    src.connect(filter);
    filter.connect(this.windGain);
    src.start();
  }

  setWindLevel(v) {
    if (!this.windGain) return;
    this.windGain.gain.setTargetAtTime(0.06 + v * 0.22, this.ctx.currentTime, 1.5);
  }

  // ------ Musik: langsame Pads in dorischer Tonart ------
  _startMusic() {
    const chords = [
      [220.0, 261.63, 329.63],   // Am
      [196.0, 246.94, 293.66],   // G
      [174.61, 220.0, 261.63],   // F
      [164.81, 196.0, 246.94],   // Em
    ];
    const playChord = () => {
      if (!this.ctx) return;
      const chord = chords[this._chordIndex % chords.length];
      this._chordIndex++;
      const now = this.ctx.currentTime;
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.045, now + 3.5);
        gain.gain.linearRampToValueAtTime(0, now + 10.5);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 11);

        // Oktav-Oberton mit leichter Verstimmung für Schwebung
        const osc2 = this.ctx.createOscillator();
        const gain2 = this.ctx.createGain();
        osc2.type = 'triangle';
        osc2.frequency.value = freq * 2.003;
        gain2.gain.setValueAtTime(0, now);
        gain2.gain.linearRampToValueAtTime(0.012, now + 4);
        gain2.gain.linearRampToValueAtTime(0, now + 10);
        osc2.connect(gain2);
        gain2.connect(this.musicGain);
        osc2.start(now);
        osc2.stop(now + 11);
      }
    };
    playChord();
    this._musicTimer = setInterval(playChord, 9000);
  }

  // ------ Einzeleffekte ------
  _blip({ freq = 440, freqEnd = null, type = 'sine', dur = 0.2, vol = 0.2, delay = 0, filterFreq = null }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    let node = osc;
    if (filterFreq) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      osc.connect(f);
      node = f;
    }
    node.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  _noiseBurst({ dur = 0.4, vol = 0.3, filterFreq = 1200, delay = 0, sweepTo = null }) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
  }

  castFire() {
    this._noiseBurst({ dur: 0.3, vol: 0.25, filterFreq: 900, sweepTo: 300 });
    this._blip({ freq: 180, freqEnd: 70, type: 'sawtooth', dur: 0.28, vol: 0.12, filterFreq: 800 });
  }

  castFrost() {
    this._blip({ freq: 1400, freqEnd: 2300, type: 'sine', dur: 0.25, vol: 0.1 });
    this._blip({ freq: 2100, freqEnd: 3400, type: 'sine', dur: 0.2, vol: 0.07, delay: 0.05 });
    this._noiseBurst({ dur: 0.22, vol: 0.08, filterFreq: 6000 });
  }

  castArcane() {
    this._blip({ freq: 520, freqEnd: 980, type: 'triangle', dur: 0.18, vol: 0.14 });
    this._blip({ freq: 780, freqEnd: 1470, type: 'sine', dur: 0.15, vol: 0.09, delay: 0.03 });
  }

  castHeal() {
    this._blip({ freq: 440, freqEnd: 660, type: 'sine', dur: 0.5, vol: 0.1 });
    this._blip({ freq: 660, freqEnd: 880, type: 'sine', dur: 0.5, vol: 0.08, delay: 0.12 });
  }

  explode() {
    this._noiseBurst({ dur: 0.7, vol: 0.4, filterFreq: 1400, sweepTo: 90 });
    this._blip({ freq: 90, freqEnd: 32, type: 'sine', dur: 0.6, vol: 0.35 });
  }

  hitEnemy() {
    this._blip({ freq: 320, freqEnd: 140, type: 'square', dur: 0.1, vol: 0.14, filterFreq: 900 });
  }

  enemyDie() {
    this._blip({ freq: 220, freqEnd: 60, type: 'sawtooth', dur: 0.5, vol: 0.15, filterFreq: 700 });
    this._noiseBurst({ dur: 0.4, vol: 0.15, filterFreq: 500, sweepTo: 120 });
  }

  playerHurt() {
    this._blip({ freq: 160, freqEnd: 70, type: 'sawtooth', dur: 0.3, vol: 0.25, filterFreq: 500 });
  }

  thunder() {
    this._noiseBurst({ dur: 2.2, vol: 0.32, filterFreq: 260, sweepTo: 60 });
    this._noiseBurst({ dur: 0.5, vol: 0.2, filterFreq: 900, sweepTo: 200, delay: 0.05 });
    this._blip({ freq: 55, freqEnd: 28, type: 'sine', dur: 1.8, vol: 0.3, delay: 0.1 });
  }

  footstep(sprint) {
    this._noiseBurst({ dur: 0.09, vol: sprint ? 0.1 : 0.06, filterFreq: 300 });
  }

  splash() {
    this._noiseBurst({ dur: 0.35, vol: 0.2, filterFreq: 1800, sweepTo: 400 });
  }

  combo() {
    this._blip({ freq: 523, type: 'sine', dur: 0.3, vol: 0.14 });
    this._blip({ freq: 659, type: 'sine', dur: 0.3, vol: 0.14, delay: 0.08 });
    this._blip({ freq: 784, type: 'sine', dur: 0.45, vol: 0.16, delay: 0.16 });
  }

  uiClick() {
    this._blip({ freq: 660, freqEnd: 440, type: 'sine', dur: 0.08, vol: 0.1 });
  }

  levelFanfare() {
    this._blip({ freq: 392, type: 'triangle', dur: 0.25, vol: 0.12 });
    this._blip({ freq: 523, type: 'triangle', dur: 0.25, vol: 0.12, delay: 0.15 });
    this._blip({ freq: 659, type: 'triangle', dur: 0.4, vol: 0.14, delay: 0.3 });
  }
}
