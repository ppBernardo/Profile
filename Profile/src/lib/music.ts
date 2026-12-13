/**
 * Trilha do site: um tema original para cada lado, gerado no navegador com a Web Audio API.
 * Não há arquivo de música nem obra de terceiros: são acordes, baixo e melodia compostos aqui.
 *
 * Se existir /audio/sith.mp3 ou /audio/rebel.mp3 em public/, o arquivo toca no lugar do tema
 * gerado: é o encaixe para uma faixa licenciada que o dono do site queira usar.
 */
import type { SideId } from '../data/sides';

const VOLUME = 0.5;

/** Nota MIDI → frequência. */
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Theme {
  bpm: number;
  /** Acordes do ciclo, um por compasso (notas MIDI). */
  chords: number[][];
  /** Baixo de cada compasso. */
  roots: number[];
  /** Melodia do ciclo: [compasso, tempo dentro do compasso, duração em tempos, nota]. */
  melody: [number, number, number, number][];
}

/** Lado sombrio: ré menor, lento e pesado. i – i – VI – V. */
const SITH: Theme = {
  bpm: 66,
  chords: [
    [50, 53, 57],
    [50, 53, 57],
    [46, 50, 53],
    [45, 49, 52],
  ],
  roots: [38, 38, 34, 33],
  melody: [
    [0, 0, 2, 62], [0, 2, 1, 57], [0, 3, 1, 65],
    [1, 0, 1.5, 64], [1, 1.5, 0.5, 62], [1, 2, 2, 57],
    [2, 0, 2, 58], [2, 2, 1, 62], [2, 3, 1, 65],
    [3, 0, 2, 64], [3, 2, 2, 61],
  ],
};

/** Resistência: dó maior, aberto e esperançoso. I – V – vi – IV. */
const REBEL: Theme = {
  bpm: 80,
  chords: [
    [48, 52, 55],
    [47, 50, 55],
    [45, 48, 52],
    [45, 48, 53],
  ],
  roots: [36, 31, 33, 29],
  melody: [
    [0, 0, 1, 67], [0, 1, 2, 72], [0, 3, 1, 76],
    [1, 0, 2, 74], [1, 2, 1, 71], [1, 3, 1, 67],
    [2, 0, 1.5, 72], [2, 1.5, 0.5, 76], [2, 2, 2, 69],
    [3, 0, 1, 65], [3, 1, 1, 69], [3, 2, 2, 72],
  ],
};

const THEMES: Record<SideId, Theme> = { sith: SITH, rebel: REBEL };

type Listener = () => void;

class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private bus: Partial<Record<SideId, GainNode>> = {};
  private side: SideId | null = null;
  private on = true;
  private nextBar = 0;
  private bar = 0;
  private file: HTMLAudioElement | null = null;
  private listeners = new Set<Listener>();

  isOn = () => this.on;

  subscribe = (fn: Listener) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  /** Chamado quando o visitante escolhe (ou troca) o lado. Só toca se o som estiver ligado. */
  setSide(side: SideId) {
    const changed = side !== this.side;
    this.side = side;
    if (!this.on) return;
    this.ensure();
    if (changed) this.play(side);
  }

  /** Liga ou desliga o som. Devolve o novo estado. */
  toggle() {
    // O som sempre começa ligado: desligar vale só para esta visita, não fica salvo.
    this.on = !this.on;
    if (this.on) {
      this.ensure();
      if (this.side) this.play(this.side);
    } else {
      this.fade(0, 0.5);
      if (this.file) this.file.pause();
    }
    this.listeners.forEach((fn) => fn());
    return this.on;
  }

  /** Cria o contexto de áudio na primeira vez. O navegador só o libera depois de um gesto do visitante. */
  private ensure() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // Reverberação: ruído que decai, gerado aqui (sala grande, sem arquivo de impulso).
    const len = Math.floor(ctx.sampleRate * 2.8);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    this.reverb.connect(wet).connect(this.master);

    // Sem gesto (ex.: a página recarregou ao trocar de lado), o contexto nasce suspenso:
    // o primeiro toque ou tecla o libera.
    const unlock = () => {
      void ctx.resume();
      if (this.file && this.on) void this.file.play().catch(() => undefined);
      if (ctx.state === 'running') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    // Aba em segundo plano: silêncio.
    document.addEventListener('visibilitychange', () => {
      if (!this.on) return;
      if (document.hidden) {
        void ctx.suspend();
        this.file?.pause();
      } else {
        void ctx.resume();
        if (this.file) void this.file.play().catch(() => undefined);
      }
    });

    window.setInterval(() => this.schedule(), 120);
  }

  private fade(to: number, seconds: number) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(to, now + seconds);
  }

  private busOf(side: SideId) {
    const ctx = this.ctx!;
    let bus = this.bus[side];
    if (!bus) {
      bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(this.master!);
      bus.connect(this.reverb!);
      this.bus[side] = bus;
      if (side === 'sith') this.drone(bus);
    }
    return bus;
  }

  /** Troca de tema com transição: um lado apaga enquanto o outro acende. */
  private play(side: SideId) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.fade(VOLUME, 1.6);
    const now = ctx.currentTime;
    (Object.keys(THEMES) as SideId[]).forEach((id) => {
      const bus = this.busOf(id);
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(id === side ? 1 : 0, now + 1.8);
    });
    this.bar = 0;
    this.nextBar = Math.max(this.nextBar, now + 0.15);
    void this.tryFile(side);
  }

  /** Se houver um arquivo em public/audio para este lado, ele substitui o tema gerado. */
  private async tryFile(side: SideId) {
    if (this.file) {
      this.file.pause();
      this.file = null;
    }
    try {
      const url = `/audio/${side}.mp3`;
      const res = await fetch(url, { method: 'HEAD' });
      if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio')) return;
      if (this.side !== side || !this.on) return;
      const audio = new Audio(url);
      audio.loop = true;
      audio.volume = VOLUME;
      this.file = audio;
      await audio.play();
      // Com arquivo tocando, o tema gerado se cala.
      // (Cancela a subida que estava agendada: sem isso o zumbido grave seguia por baixo da faixa.)
      const bus = this.bus[side];
      if (bus && this.ctx) {
        const now = this.ctx.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setValueAtTime(bus.gain.value, now);
        bus.gain.linearRampToValueAtTime(0, now + 0.6);
      }
    } catch {
      /* sem arquivo, ou o navegador ainda não liberou o áudio: fica o tema gerado */
    }
  }

  /** Nota única com envelope suave. */
  private note(side: SideId, freq: number, at: number, dur: number, type: OscillatorType, gain: number, attack: number, cutoff: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + attack);
    amp.gain.setValueAtTime(gain, at + Math.max(attack, dur * 0.6));
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(filter).connect(amp).connect(this.busOf(side));
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** Batida grave, como um tímpano: um seno que cai de tom. */
  private thud(side: SideId, at: number, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(74, at);
    osc.frequency.exponentialRampToValueAtTime(38, at + 0.35);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
    osc.connect(amp).connect(this.busOf(side));
    osc.start(at);
    osc.stop(at + 0.65);
  }

  /** Zumbido contínuo do lado sombrio: duas serras graves, levemente desafinadas. */
  private drone(bus: GainNode) {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 170;
    const amp = ctx.createGain();
    amp.gain.value = 0.1;
    [hz(26), hz(26) * 1.006, hz(38) * 0.997].forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(filter);
      osc.start();
    });
    filter.connect(amp).connect(bus);
  }

  /** Agenda os próximos compassos com alguma folga, para o ritmo não depender do relógio da página. */
  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.side || !this.on || ctx.state !== 'running' || this.file) return;
    while (this.nextBar < ctx.currentTime + 0.7) {
      this.scheduleBar(this.side, this.bar, this.nextBar);
      this.nextBar += (60 / THEMES[this.side].bpm) * 4;
      this.bar++;
    }
  }

  private scheduleBar(side: SideId, bar: number, at: number) {
    const theme = THEMES[side];
    const beat = 60 / theme.bpm;
    const i = bar % 4;
    const cycle = Math.floor(bar / 4);
    const chord = theme.chords[i];

    if (side === 'sith') {
      // Cama de metais escuros, marcha lenta nos graves e a melodia a cada dois ciclos.
      chord.forEach((n) => this.note(side, hz(n), at, beat * 4.1, 'sawtooth', 0.035, 0.5, 620));
      this.note(side, hz(theme.roots[i]), at, beat * 3.8, 'sawtooth', 0.11, 0.08, 240);
      [0, 0.75, 1.5, 3].forEach((b, k) => this.thud(side, at + b * beat, k === 0 ? 0.34 : 0.2));
      if (cycle % 2 === 1) {
        theme.melody.filter((m) => m[0] === i).forEach(([, b, d, n]) => this.note(side, hz(n - 12), at + b * beat, d * beat * 0.96, 'sawtooth', 0.075, 0.06, 900));
      }
    } else {
      // Acordes suaves, arpejo em colcheias, baixo nos tempos fortes e a melodia a cada dois ciclos.
      chord.forEach((n) => this.note(side, hz(n), at, beat * 4.1, 'triangle', 0.05, 0.6, 1400));
      [0, 2].forEach((b) => this.note(side, hz(theme.roots[i]), at + b * beat, beat * 1.9, 'sine', 0.13, 0.03, 500));
      [0, 1, 2, 1, 0, 1, 2, 1].forEach((k, e) => this.note(side, hz(chord[k] + 12), at + e * beat * 0.5, beat * 0.48, 'triangle', 0.04, 0.01, 2600));
      if (cycle % 2 === 1) {
        theme.melody.filter((m) => m[0] === i).forEach(([, b, d, n]) => this.note(side, hz(n), at + b * beat, d * beat * 0.96, 'sine', 0.075, 0.04, 3000));
      }
    }
  }
}

export const music = new Music();
