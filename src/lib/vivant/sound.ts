// Bruit d'aquarium, synthétisé : le souffle du filtre (bruit brun filtré) et des bulles (petits glissements vers
// l'aigu). Aucun fichier audio. À lancer depuis un geste de l'utilisateur, comme l'exige Safari.

export class TankSound {
	#ctx: AudioContext | null = null;
	#out: GainNode | null = null;
	#timer: ReturnType<typeof setTimeout> | undefined;

	get on() {
		return this.#ctx !== null;
	}

	start(): boolean {
		if (this.#ctx) return true;
		try {
			const ctx = new AudioContext();
			const out = ctx.createGain();
			out.gain.setValueAtTime(0, ctx.currentTime);
			out.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 1.2);
			out.connect(ctx.destination);
			const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
			const data = buffer.getChannelData(0);
			let last = 0;
			for (let i = 0; i < data.length; i++) data[i] = last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
			// Raccord sans clic : la fin se fond dans le début.
			const fade = ctx.sampleRate / 4;
			for (let i = 0; i < fade; i++) data[data.length - fade + i] = data[data.length - fade + i] * (1 - i / fade) + data[i] * (i / fade);
			const noise = ctx.createBufferSource();
			noise.buffer = buffer;
			noise.loop = true;
			noise.loopStart = 0.25;
			const filter = ctx.createBiquadFilter();
			filter.type = 'lowpass';
			filter.frequency.value = 420;
			const level = ctx.createGain();
			level.gain.value = 1.5;
			noise.connect(filter).connect(level).connect(out);
			noise.start();
			void ctx.resume();
			this.#ctx = ctx;
			this.#out = out;
			this.#bubble();
			return true;
		} catch {
			return false;
		}
	}

	#bubble = () => {
		const ctx = this.#ctx;
		if (!ctx || !this.#out) return;
		const burst = 1 + Math.floor(Math.random() * 4);
		for (let i = 0; i < burst; i++) {
			const at = ctx.currentTime + i * (0.05 + Math.random() * 0.08);
			const f = 320 + Math.random() * 620;
			const osc = ctx.createOscillator();
			const gain = ctx.createGain();
			osc.frequency.setValueAtTime(f, at);
			osc.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.6), at + 0.09);
			gain.gain.setValueAtTime(0, at);
			gain.gain.linearRampToValueAtTime(0.035 + Math.random() * 0.045, at + 0.012);
			gain.gain.exponentialRampToValueAtTime(0.0005, at + 0.13);
			osc.connect(gain).connect(this.#out);
			osc.start(at);
			osc.stop(at + 0.15);
		}
		this.#timer = setTimeout(this.#bubble, 140 + Math.random() * 900);
	};

	stop() {
		clearTimeout(this.#timer);
		const ctx = this.#ctx;
		if (!ctx || !this.#out) return;
		this.#out.gain.cancelScheduledValues(ctx.currentTime);
		this.#out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
		this.#ctx = null;
		this.#out = null;
		setTimeout(() => void ctx.close().catch(() => {}), 600);
	}
}
