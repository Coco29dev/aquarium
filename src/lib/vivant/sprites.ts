// Aquarium vivant : dessin des habitants. Chaque espèce est peinte une fois sur un petit canevas (sprite), d'après son
// apparence (looks.ts) ; le moteur (engine.ts) déforme ensuite ce sprite pour le faire nager ou onduler.
// Repère d'un poisson : longueur 1, queue en x = 0, museau en x = 1, axe du corps en y = 0 (y vers le bas).

import { mix, type FishForm, type Look } from './looks';

export interface Sprite {
	canvas: HTMLCanvasElement;
	/** Taille en px d'écran. */
	w: number;
	h: number;
	/** Point d'ancrage : centre d'un animal, pied d'une plante ou d'un corail. */
	ax: number;
	ay: number;
}

export type Rng = () => number;
/** Hasard reproductible : le même habitant est toujours dessiné et placé pareil. */
export function rng(seed: number): Rng {
	let a = (seed * 2654435761) >>> 0 || 1;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function makeCanvas(w: number, h: number, dpr: number): { canvas: HTMLCanvasElement; ctx: Ctx } {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.ceil(w * dpr));
	canvas.height = Math.max(1, Math.ceil(h * dpr));
	const ctx = canvas.getContext('2d')!;
	ctx.scale(dpr, dpr);
	return { canvas, ctx };
}

export function alpha(hex: string, a: number): string {
	const full = mix(hex, hex, 0);
	return `rgb(${parseInt(full.slice(1, 3), 16)} ${parseInt(full.slice(3, 5), 16)} ${parseInt(full.slice(5, 7), 16)} / ${a})`;
}

// --- Poissons --------------------------------------------------------------------------------------

type FinShape = 'tri' | 'long' | 'sail' | 'veil' | 'spiky';
type TailShape = 'fork' | 'round' | 'fan' | 'lunate' | 'lyre' | 'veil';
interface Body {
	/** Hauteur du corps, et part de cette hauteur sous l'axe. */
	h: number;
	belly: number;
	/** Position du point le plus haut (0 queue → 1 museau), épaisseur du pédoncule, arrondi du museau (petit = rond). */
	peak: number;
	ped: number;
	front: number;
	tail: [TailShape, number, number];
	dorsal?: [number, number, number, FinShape];
	anal?: [number, number, number, FinShape];
	pelvic?: number;
	threads?: number;
	barbels?: number;
	snout?: number;
	eye: number;
}

const BODIES: Record<Exclude<FishForm, 'hippocampe'>, Body> = {
	fuseau: { h: 0.25, belly: 0.54, peak: 0.6, ped: 0.34, front: 0.62, tail: ['fork', 0.2, 0.27], dorsal: [0.4, 0.58, 0.13, 'tri'], anal: [0.14, 0.4, 0.09, 'tri'], pelvic: 0.08, eye: 0.042 },
	haut: { h: 0.42, belly: 0.5, peak: 0.55, ped: 0.28, front: 0.66, tail: ['fork', 0.2, 0.32], dorsal: [0.38, 0.6, 0.18, 'tri'], anal: [0.08, 0.42, 0.13, 'tri'], pelvic: 0.12, eye: 0.044 },
	disque: { h: 0.78, belly: 0.5, peak: 0.5, ped: 0.2, front: 0.56, tail: ['round', 0.15, 0.3], dorsal: [0.02, 0.74, 0.08, 'long'], anal: [0.02, 0.62, 0.08, 'long'], pelvic: 0.18, eye: 0.036 },
	scalaire: { h: 0.6, belly: 0.5, peak: 0.52, ped: 0.22, front: 0.74, tail: ['fan', 0.2, 0.34], dorsal: [0.2, 0.58, 0.5, 'sail'], anal: [0.16, 0.5, 0.55, 'sail'], threads: 0.52, eye: 0.036 },
	voile: { h: 0.23, belly: 0.52, peak: 0.66, ped: 0.6, front: 0.56, tail: ['veil', 0.44, 0.66], dorsal: [0.14, 0.42, 0.26, 'veil'], anal: [0.02, 0.66, 0.3, 'veil'], pelvic: 0.24, eye: 0.026 },
	gourami: { h: 0.42, belly: 0.52, peak: 0.56, ped: 0.32, front: 0.76, tail: ['round', 0.19, 0.28], dorsal: [0.24, 0.56, 0.16, 'tri'], anal: [0.02, 0.62, 0.12, 'long'], threads: 0.42, eye: 0.036 },
	vivipare: { h: 0.26, belly: 0.56, peak: 0.6, ped: 0.5, front: 0.68, tail: ['fan', 0.32, 0.4], dorsal: [0.34, 0.52, 0.17, 'tri'], anal: [0.28, 0.42, 0.08, 'tri'], pelvic: 0.06, eye: 0.036 },
	killi: { h: 0.23, belly: 0.5, peak: 0.6, ped: 0.6, front: 0.7, tail: ['fan', 0.24, 0.28], dorsal: [0.08, 0.36, 0.13, 'tri'], anal: [0.08, 0.44, 0.12, 'tri'], pelvic: 0.07, eye: 0.036 },
	cichlide: { h: 0.38, belly: 0.5, peak: 0.6, ped: 0.4, front: 0.6, tail: ['fan', 0.2, 0.28], dorsal: [0.04, 0.74, 0.13, 'long'], anal: [0.04, 0.34, 0.14, 'tri'], pelvic: 0.18, eye: 0.036 },
	loche: { h: 0.29, belly: 0.42, peak: 0.62, ped: 0.42, front: 0.7, tail: ['fork', 0.2, 0.3], dorsal: [0.38, 0.54, 0.13, 'tri'], anal: [0.12, 0.26, 0.09, 'tri'], pelvic: 0.1, barbels: 0.06, eye: 0.028 },
	cory: { h: 0.37, belly: 0.32, peak: 0.6, ped: 0.32, front: 0.62, tail: ['fork', 0.2, 0.3], dorsal: [0.42, 0.62, 0.2, 'tri'], anal: [0.14, 0.26, 0.1, 'tri'], pelvic: 0.12, barbels: 0.07, eye: 0.036 },
	chat: { h: 0.27, belly: 0.4, peak: 0.66, ped: 0.32, front: 0.5, tail: ['fork', 0.2, 0.3], dorsal: [0.5, 0.66, 0.2, 'tri'], anal: [0.14, 0.32, 0.1, 'tri'], pelvic: 0.1, barbels: 0.26, eye: 0.03 },
	pleco: { h: 0.24, belly: 0.26, peak: 0.7, ped: 0.34, front: 0.52, tail: ['fan', 0.2, 0.26], dorsal: [0.36, 0.64, 0.19, 'sail'], anal: [0.18, 0.28, 0.07, 'tri'], pelvic: 0.14, eye: 0.024 },
	aiguille: { h: 0.075, belly: 0.5, peak: 0.55, ped: 0.4, front: 1, tail: ['fan', 0.08, 0.08], dorsal: [0.36, 0.5, 0.05, 'tri'], snout: 0.2, eye: 0.014 },
	anguille: { h: 0.12, belly: 0.5, peak: 0.6, ped: 0.55, front: 0.5, tail: ['round', 0.08, 0.1], dorsal: [0.02, 0.3, 0.035, 'long'], anal: [0.02, 0.24, 0.03, 'long'], barbels: 0.035, eye: 0.013 },
	clown: { h: 0.4, belly: 0.5, peak: 0.58, ped: 0.4, front: 0.56, tail: ['round', 0.19, 0.27], dorsal: [0.06, 0.7, 0.1, 'long'], anal: [0.06, 0.32, 0.13, 'tri'], pelvic: 0.14, eye: 0.036 },
	demoiselle: { h: 0.45, belly: 0.5, peak: 0.55, ped: 0.28, front: 0.6, tail: ['fork', 0.2, 0.3], dorsal: [0.06, 0.7, 0.11, 'long'], anal: [0.06, 0.36, 0.14, 'tri'], pelvic: 0.14, eye: 0.044 },
	chirurgien: { h: 0.52, belly: 0.5, peak: 0.52, ped: 0.16, front: 0.74, tail: ['lunate', 0.17, 0.36], dorsal: [0.02, 0.78, 0.09, 'long'], anal: [0.02, 0.6, 0.08, 'long'], pelvic: 0.08, snout: 0.04, eye: 0.028 },
	papillon: { h: 0.68, belly: 0.5, peak: 0.46, ped: 0.16, front: 0.92, tail: ['fan', 0.14, 0.24], dorsal: [0.0, 0.66, 0.1, 'long'], anal: [0.0, 0.46, 0.1, 'long'], pelvic: 0.12, snout: 0.08, eye: 0.03 },
	ange: { h: 0.52, belly: 0.5, peak: 0.55, ped: 0.26, front: 0.6, tail: ['round', 0.17, 0.3], dorsal: [0.0, 0.72, 0.11, 'long'], anal: [0.0, 0.42, 0.12, 'long'], pelvic: 0.15, eye: 0.034 },
	labre: { h: 0.28, belly: 0.5, peak: 0.55, ped: 0.46, front: 0.76, tail: ['fan', 0.18, 0.24], dorsal: [0.04, 0.74, 0.08, 'long'], anal: [0.04, 0.44, 0.07, 'long'], pelvic: 0.08, eye: 0.028 },
	anthias: { h: 0.32, belly: 0.5, peak: 0.58, ped: 0.36, front: 0.64, tail: ['lyre', 0.24, 0.36], dorsal: [0.06, 0.72, 0.12, 'long'], anal: [0.06, 0.32, 0.12, 'tri'], pelvic: 0.18, eye: 0.034 },
	gobie: { h: 0.19, belly: 0.46, peak: 0.72, ped: 0.55, front: 0.48, tail: ['round', 0.18, 0.2], dorsal: [0.42, 0.66, 0.15, 'tri'], anal: [0.06, 0.36, 0.07, 'long'], pelvic: 0.12, eye: 0.03 },
	ballon: { h: 0.52, belly: 0.56, peak: 0.6, ped: 0.2, front: 0.46, tail: ['fan', 0.18, 0.2], dorsal: [0.08, 0.22, 0.13, 'tri'], anal: [0.08, 0.2, 0.11, 'tri'], eye: 0.056 },
	baliste: { h: 0.48, belly: 0.5, peak: 0.52, ped: 0.18, front: 0.94, tail: ['fan', 0.17, 0.3], dorsal: [0.04, 0.4, 0.17, 'tri'], anal: [0.04, 0.36, 0.16, 'tri'], eye: 0.024 },
	rascasse: { h: 0.34, belly: 0.46, peak: 0.66, ped: 0.34, front: 0.62, tail: ['fan', 0.2, 0.28], dorsal: [0.12, 0.78, 0.34, 'spiky'], anal: [0.08, 0.28, 0.14, 'tri'], pelvic: 0.24, eye: 0.03 },
	carassin: { h: 0.42, belly: 0.54, peak: 0.6, ped: 0.34, front: 0.56, tail: ['veil', 0.32, 0.46], dorsal: [0.2, 0.64, 0.19, 'sail'], anal: [0.08, 0.24, 0.13, 'tri'], pelvic: 0.15, eye: 0.036 },
	hachette: { h: 0.44, belly: 0.8, peak: 0.58, ped: 0.16, front: 0.6, tail: ['fork', 0.19, 0.24], dorsal: [0.18, 0.34, 0.1, 'tri'], anal: [0.0, 0.4, 0.07, 'long'], eye: 0.05 }
};

/** Amplitude de nage et longueur d'onde par silhouette : une anguille ondule tout entière, un poisson-coffre godille. */
export function swimStyle(form: string): { amp: number; waves: number; rate: number } {
	if (form === 'anguille') return { amp: 0.8, waves: 2.1, rate: 0.9 };
	if (['ballon', 'baliste', 'hippocampe', 'papillon'].includes(form)) return { amp: 0.5, waves: 0.5, rate: 1.1 };
	if (['disque', 'scalaire', 'ange', 'chirurgien', 'rascasse'].includes(form)) return { amp: 0.6, waves: 0.65, rate: 0.75 };
	if (['voile', 'carassin', 'gourami'].includes(form)) return { amp: 0.9, waves: 1.05, rate: 0.7 };
	return { amp: 0.8, waves: 0.85, rate: 1.15 };
}

function profile(b: Body, s: number): number {
	if (s <= b.peak) return b.ped + (1 - b.ped) * Math.sin(((s / b.peak) * Math.PI) / 2) ** 1.25;
	return Math.max(0, Math.cos((((s - b.peak) / (1 - b.peak)) * Math.PI) / 2)) ** b.front;
}

function paintFish(ctx: Ctx, look: Look, random: Rng) {
	const b = BODIES[look.form as keyof typeof BODIES];
	const [tailShape, t, tailH] = b.tail;
	const noseX = 1 - (b.snout ?? 0) * 0.55;
	const x = (s: number) => t + s * (noseX - t);
	const top = (s: number) => -b.h * (1 - b.belly) * profile(b, s);
	const bot = (s: number) => b.h * b.belly * profile(b, s);
	const N = 44;

	const body = new Path2D();
	for (let i = 0; i <= N; i++) body[i ? 'lineTo' : 'moveTo'](x(i / N), top(i / N));
	if (b.snout) {
		body.lineTo(1, -0.008);
		body.lineTo(1, 0.014);
	}
	for (let i = N; i >= 0; i--) body.lineTo(x(i / N), bot(i / N));
	body.closePath();

	/** Remplit une nageoire : dégradé de la base au bord, puis rayons. */
	const fin = (path: Path2D, x0: number, y0: number, x1: number, y1: number, color = look.fin, a = 0.86) => {
		const g = ctx.createLinearGradient(x0, y0, x1, y1);
		g.addColorStop(0, alpha(mix(color, look.side, 0.35), a));
		g.addColorStop(0.55, alpha(color, a));
		g.addColorStop(1, alpha(mix(color, '#ffffff', 0.22), a * 0.62));
		ctx.fillStyle = g;
		ctx.fill(path);
		ctx.save();
		ctx.clip(path);
		ctx.strokeStyle = alpha(mix(color, '#000000', 0.45), 0.26);
		ctx.lineWidth = 0.004;
		const dx = x1 - x0;
		const dy = y1 - y0;
		for (let i = -7; i <= 7; i++) {
			ctx.beginPath();
			ctx.moveTo(x0 - (dy * i) / 26, y0 + (dx * i) / 26);
			ctx.lineTo(x1 - (dy * i) / 7, y1 + (dx * i) / 7);
			ctx.stroke();
		}
		ctx.restore();
	};

	// Queue.
	const hp = b.h * b.ped * 0.5;
	const py = (bot(0) + top(0)) / 2;
	const H = tailH / 2;
	const base = t + 0.045;
	const tail = new Path2D();
	tail.moveTo(base, py - hp);
	if (tailShape === 'fork' || tailShape === 'lunate' || tailShape === 'lyre') {
		const notch = tailShape === 'fork' ? 0.52 : tailShape === 'lunate' ? 0.6 : 0.5;
		const tip = tailShape === 'lyre' ? 0 : t * 0.04;
		tail.quadraticCurveTo(t * 0.72, py - H * 0.72, tip, py - H);
		tail.quadraticCurveTo(t * (notch - 0.12), py - H * 0.45, t * notch, py);
		tail.quadraticCurveTo(t * (notch - 0.12), py + H * 0.45, tip, py + H);
		tail.quadraticCurveTo(t * 0.72, py + H * 0.72, base, py + hp);
	} else if (tailShape === 'round') {
		tail.bezierCurveTo(t * 0.7, py - H, 0, py - H * 1.05, 0, py);
		tail.bezierCurveTo(0, py + H * 1.05, t * 0.7, py + H, base, py + hp);
	} else if (tailShape === 'fan') {
		tail.quadraticCurveTo(t * 0.6, py - H * 0.8, t * 0.1, py - H);
		tail.quadraticCurveTo(-t * 0.04, py, t * 0.1, py + H);
		tail.quadraticCurveTo(t * 0.6, py + H * 0.8, base, py + hp);
	} else {
		tail.bezierCurveTo(t * 0.86, py - H * 0.9, t * 0.5, py - H * 1.05, t * 0.18, py - H * 0.86);
		tail.quadraticCurveTo(t * 0.2, py - H * 0.5, 0.0, py - H * 0.34);
		tail.quadraticCurveTo(t * 0.12, py, t * 0.01, py + H * 0.36);
		tail.quadraticCurveTo(t * 0.2, py + H * 0.55, t * 0.1, py + H);
		tail.bezierCurveTo(t * 0.5, py + H * 1.05, t * 0.86, py + H * 0.8, base, py + hp);
	}
	tail.closePath();
	fin(tail, base, py, 0, py, look.tail ?? look.fin, tailShape === 'veil' ? 0.8 : 0.9);
	if (look.accent && look.form === 'voile') {
		ctx.save();
		ctx.clip(tail);
		ctx.strokeStyle = alpha(look.accent, 0.55);
		ctx.lineWidth = 0.012;
		for (let i = 0; i < 7; i++) {
			ctx.beginPath();
			ctx.moveTo(base, py);
			ctx.lineTo(0, py - H + (i / 6) * 2 * H);
			ctx.stroke();
		}
		ctx.restore();
	}

	// Dorsale et anale.
	const edgeFin = (spec: Body['dorsal'], side: -1 | 1) => {
		if (!spec) return;
		const [u0, u1, h, shape] = spec;
		const edge = side < 0 ? top : bot;
		const inset = -side * 0.012;
		const p = new Path2D();
		if (shape === 'spiky') {
			// Rascasse : rayons libres reliés par une membrane basse.
			ctx.lineCap = 'round';
			for (let i = 0; i < 11; i++) {
				const s = u0 + ((u1 - u0) * i) / 10;
				const len = h * (0.55 + 0.45 * Math.sin((i / 10) * Math.PI));
				const g = ctx.createLinearGradient(x(s), edge(s), x(s) - 0.05, edge(s) + side * len);
				g.addColorStop(0, look.side);
				g.addColorStop(1, alpha(look.accent, 0.9));
				ctx.strokeStyle = g;
				ctx.lineWidth = 0.012;
				ctx.beginPath();
				ctx.moveTo(x(s), edge(s) + inset);
				ctx.quadraticCurveTo(x(s) - 0.01, edge(s) + side * len * 0.6, x(s) - 0.055, edge(s) + side * len);
				ctx.stroke();
			}
			return;
		}
		p.moveTo(x(u1), edge(u1) + inset);
		if (shape === 'tri') {
			const tipX = x(u0) - 0.015;
			p.quadraticCurveTo(x(u1) - 0.02, edge(u1) + side * h * 0.95, x(u0 + (u1 - u0) * 0.45), edge(u1) + side * h);
			p.quadraticCurveTo(tipX + 0.03, edge(u0) + side * h * 0.6, tipX - 0.012, edge(u0) + side * h * 0.34);
		} else if (shape === 'long') {
			const steps = 10;
			for (let i = 1; i <= steps; i++) {
				const s = u1 + ((u0 - u1) * i) / steps;
				p.lineTo(x(s), edge(s) + side * h * Math.sin(Math.min(1, (i / steps) * 1.5) * (Math.PI / 2)) * (i === steps ? 0.95 : 0.92 + 0.08 * (i % 2)));
			}
			p.quadraticCurveTo(x(u0) - 0.07, edge(u0) + side * h * 0.92, x(u0) - 0.045, edge(u0) + side * h * 0.4);
		} else if (shape === 'sail') {
			p.quadraticCurveTo(x(u1) - 0.06, edge(u1) + side * h * 0.66, x(u0) - 0.09, edge(u0) + side * h * 1.02);
			p.quadraticCurveTo(x(u0) + 0.0, edge(u0) + side * h * 0.45, x(u0) - 0.02, edge(u0) + side * 0.03);
		} else {
			p.bezierCurveTo(x(u1) - 0.02, edge(u1) + side * h * 0.6, x(u1) - 0.14, edge(u1) + side * h, x((u0 + u1) / 2) - 0.06, edge(u0) + side * h * 0.94);
			p.quadraticCurveTo(x(u0) - 0.04, edge(u0) + side * h * 1.12, x(u0) - 0.13, edge(u0) + side * h * 0.86);
			p.quadraticCurveTo(x(u0) - 0.05, edge(u0) + side * h * 0.4, x(u0) - 0.02, edge(u0));
		}
		p.lineTo(x(u0), edge(u0) + inset);
		p.closePath();
		const mid = (u0 + u1) / 2;
		fin(p, x(mid), edge(mid), x(mid) - 0.06, edge(mid) + side * h, look.fin, shape === 'veil' ? 0.8 : 0.88);
	};
	edgeFin(b.dorsal, -1);
	edgeFin(b.anal, 1);

	// Ventrales, filaments.
	if (b.pelvic) {
		const p = new Path2D();
		const s = 0.6;
		p.moveTo(x(s) + 0.03, bot(s) - 0.012);
		p.quadraticCurveTo(x(s), bot(s) + b.pelvic * 0.7, x(s) - b.pelvic * 0.62, bot(s) + b.pelvic * 0.78);
		p.quadraticCurveTo(x(s) - b.pelvic * 0.35, bot(s) + b.pelvic * 0.2, x(s) - 0.03, bot(s) - 0.012);
		fin(p, x(s), bot(s), x(s) - b.pelvic * 0.5, bot(s) + b.pelvic * 0.8);
	}
	if (b.threads) {
		ctx.strokeStyle = alpha(mix(look.fin, '#ffffff', 0.25), 0.85);
		ctx.lineWidth = 0.009;
		ctx.lineCap = 'round';
		for (const k of [0, 0.03]) {
			ctx.beginPath();
			ctx.moveTo(x(0.66) + k, bot(0.66) - 0.01);
			ctx.bezierCurveTo(x(0.6) + k, bot(0.6) + b.threads * 0.4, x(0.42), bot(0.5) + b.threads * 0.7, x(0.3) + k, bot(0.5) + b.threads * 0.8);
			ctx.stroke();
		}
	}
	if (b.barbels) {
		ctx.strokeStyle = alpha(mix(look.back, '#ffffff', 0.15), 0.9);
		ctx.lineWidth = Math.max(0.006, b.h * 0.03);
		ctx.lineCap = 'round';
		for (const k of [0.5, 0.85, 1.15]) {
			ctx.beginPath();
			ctx.moveTo(x(0.985), bot(0.97) * 0.7);
			ctx.quadraticCurveTo(x(1) + b.barbels * 0.25 * k, bot(0.9) * 0.7 + b.barbels * 0.4 * k, x(1) + b.barbels * (0.28 - 0.3 * k), bot(0.9) + b.barbels * 0.62 * k);
			ctx.stroke();
		}
	}

	// Corps : ombrage dos → ventre, motifs, écailles, reflets.
	const yTop = -b.h * (1 - b.belly);
	const yBot = b.h * b.belly;
	const g = ctx.createLinearGradient(0, yTop, 0, yBot);
	g.addColorStop(0, look.back);
	g.addColorStop(0.36, look.side);
	g.addColorStop(0.62, look.side);
	g.addColorStop(1, look.belly);
	ctx.fillStyle = g;
	ctx.fill(body);
	ctx.save();
	ctx.clip(body);
	if (look.rear) {
		const at = x(look.rear[0]);
		const r = ctx.createLinearGradient(at - 0.03, 0, at + 0.03, 0);
		r.addColorStop(0, look.rear[1]);
		r.addColorStop(1, alpha(look.rear[1], 0));
		ctx.fillStyle = r;
		ctx.fillRect(0, yTop, at + 0.03, b.h);
	}
	for (const [v, w, color, u0, u1] of look.lines) {
		// La ligne suit la courbure du corps.
		ctx.fillStyle = color;
		ctx.beginPath();
		const at = (s: number, k: number) => ((v + k) * b.h) / 2 * (0.35 + 0.65 * profile(b, s)) + (yTop + yBot) / 2;
		for (let i = 0; i <= 16; i++) {
			const s = u0 + ((u1 - u0) * i) / 16;
			ctx[i ? 'lineTo' : 'moveTo'](x(s), at(s, -w / 2));
		}
		for (let i = 16; i >= 0; i--) {
			const s = u0 + ((u1 - u0) * i) / 16;
			ctx.lineTo(x(s), at(s, (w / 2) * (i > 13 ? (17 - i) / 4 : 1)));
		}
		ctx.fill();
	}
	for (const [u, w, color] of look.bands) {
		ctx.fillStyle = color;
		const cx = x(u);
		const hw = (w * (1 - t)) / 2;
		// Une bande blanche est bordée de noir, comme chez les poissons-clowns.
		const white = parseInt(mix(color, color, 0).slice(1, 3), 16) > 235 && look.group === 'poisson' && look.form !== 'rascasse';
		const draw = (k: number) => {
			ctx.beginPath();
			ctx.moveTo(cx - hw - k, yTop);
			ctx.quadraticCurveTo(cx + hw * 0.9 - hw - k, 0, cx - hw - k, yBot);
			ctx.lineTo(cx + hw + k, yBot);
			ctx.quadraticCurveTo(cx + hw * 0.9 + hw + k, 0, cx + hw + k, yTop);
			ctx.fill();
		};
		if (white) {
			ctx.fillStyle = 'rgb(20 16 16 / 0.85)';
			draw(0.011);
			ctx.fillStyle = color;
		}
		draw(0);
	}
	if (look.spots) {
		ctx.fillStyle = look.spots.color;
		const few = look.spots.n <= 2;
		for (let i = 0; i < look.spots.n; i++) {
			const s = few ? 0.08 + 0.42 * i : 0.04 + 0.86 * ((i * 0.618034 + random() * 0.08) % 1);
			const y = few ? yTop * 0.05 : yTop + b.h * profile(b, s) * (0.1 + 0.74 * random()) + b.h * (1 - b.belly) * (1 - profile(b, s));
			ctx.beginPath();
			ctx.ellipse(x(s), y, look.spots.r * (0.75 + random() * 0.5), look.spots.r * (0.7 + random() * 0.4), random() * 3, 0, TAU);
			ctx.fill();
		}
	}
	// Écailles : arcs très légers.
	ctx.strokeStyle = 'rgb(0 0 0 / 0.07)';
	ctx.lineWidth = 0.004;
	const step = 0.034;
	for (let row = 0, y = yTop; y < yBot; y += step * 0.8, row++) {
		for (let sx = t + 0.06 + (row % 2) * step * 0.5; sx < x(0.76); sx += step) {
			ctx.beginPath();
			ctx.arc(sx, y, step * 0.55, Math.PI * 0.6, Math.PI * 1.4);
			ctx.stroke();
		}
	}
	// Ombre du ventre, reflet du dos, éclat nacré du flanc.
	const shade = ctx.createLinearGradient(0, yTop, 0, yBot);
	shade.addColorStop(0, 'rgb(255 255 255 / 0.1)');
	shade.addColorStop(0.16, 'rgb(255 255 255 / 0.34)');
	shade.addColorStop(0.34, 'rgb(255 255 255 / 0)');
	shade.addColorStop(0.72, 'rgb(0 20 30 / 0)');
	shade.addColorStop(1, 'rgb(0 20 30 / 0.3)');
	ctx.fillStyle = shade;
	ctx.fillRect(0, yTop, 1, b.h);
	const sheen = ctx.createRadialGradient(x(0.62), yTop * 0.4, 0, x(0.62), yTop * 0.4, b.h * 0.6 + 0.08);
	sheen.addColorStop(0, 'rgb(255 255 255 / 0.22)');
	sheen.addColorStop(1, 'rgb(255 255 255 / 0)');
	ctx.fillStyle = sheen;
	ctx.fillRect(0, yTop, 1, b.h);
	// Ouïe.
	ctx.strokeStyle = 'rgb(0 0 0 / 0.2)';
	ctx.lineWidth = 0.008;
	ctx.beginPath();
	const gx = x(0.74);
	ctx.moveTo(gx + 0.01, top(0.74) * 0.55);
	ctx.quadraticCurveTo(gx - 0.045, 0, gx + 0.02, bot(0.74) * 0.72);
	ctx.stroke();
	ctx.restore();

	// Pectorale, au premier plan.
	const pl = look.form === 'rascasse' ? 0.3 : Math.min(0.15, b.h * 0.42 + 0.04);
	const pec = new Path2D();
	const px = x(0.68);
	const pyy = bot(0.68) * 0.32;
	pec.moveTo(px, pyy - pl * 0.14);
	pec.quadraticCurveTo(px - pl * 0.7, pyy - pl * 0.2, px - pl, pyy + pl * 0.34);
	pec.quadraticCurveTo(px - pl * 0.5, pyy + pl * 0.72, px, pyy + pl * 0.16);
	fin(pec, px, pyy, px - pl, pyy + pl * 0.3, mix(look.fin, '#ffffff', 0.12), 0.72);

	// Œil et bouche.
	const ex = x(look.form === 'ballon' ? 0.84 : 0.865);
	const ey = top(0.865) * 0.34;
	const dark = parseInt(mix(look.side, look.back, 0.5).slice(1, 3), 16) < 70;
	ctx.fillStyle = dark ? '#e8d9a0' : '#fbf7e8';
	ctx.beginPath();
	ctx.arc(ex, ey, b.eye, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#0c0f14';
	ctx.beginPath();
	ctx.arc(ex + b.eye * 0.06, ey, b.eye * 0.72, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#ffffff';
	ctx.beginPath();
	ctx.arc(ex + b.eye * 0.28, ey - b.eye * 0.3, b.eye * 0.26, 0, TAU);
	ctx.fill();
	ctx.strokeStyle = 'rgb(20 10 10 / 0.42)';
	ctx.lineWidth = 0.007;
	ctx.lineCap = 'round';
	ctx.beginPath();
	const my = b.belly < 0.4 ? bot(0.95) * 0.7 : bot(0.97) * 0.3;
	ctx.moveTo(x(0.995), my);
	ctx.lineTo(x(0.95), my + 0.01);
	ctx.stroke();
}

function fishBox(form: keyof typeof BODIES) {
	const b = BODIES[form];
	const half = b.tail[2] / 2;
	const up = Math.max(half, b.h * (1 - b.belly) + (b.dorsal?.[2] ?? 0) * 1.12);
	const down = Math.max(half, b.h * b.belly + Math.max((b.anal?.[2] ?? 0) * 1.12, b.pelvic ?? 0, (b.threads ?? 0) * 0.85, (b.barbels ?? 0) * 0.6));
	return { up: up + 0.03, down: down + 0.03 };
}

function paintSeahorse(ctx: Ctx, look: Look) {
	// Repère : hauteur 1, tête en haut à droite.
	const spine: [number, number, number][] = [[0.52, 0.13, 0.075], [0.44, 0.24, 0.07], [0.42, 0.36, 0.1], [0.45, 0.48, 0.12], [0.47, 0.58, 0.095], [0.44, 0.68, 0.06], [0.4, 0.78, 0.042], [0.41, 0.87, 0.032], [0.48, 0.92, 0.026], [0.54, 0.88, 0.02], [0.51, 0.83, 0.014]];
	const g = ctx.createLinearGradient(0.3, 0, 0.62, 0);
	g.addColorStop(0, look.back);
	g.addColorStop(0.5, look.side);
	g.addColorStop(1, look.belly);
	const dorsal = new Path2D('M0.34 0.42C0.22 0.4 0.2 0.5 0.24 0.56 0.3 0.58 0.35 0.55 0.36 0.52Z');
	ctx.fillStyle = alpha(look.fin, 0.75);
	ctx.fill(dorsal);
	ctx.fillStyle = g;
	for (let i = 0; i < spine.length - 1; i++) {
		for (let k = 0; k < 14; k++) {
			const f = k / 14;
			const [ax, ay, ar] = spine[i];
			const [bx, by, br] = spine[i + 1];
			ctx.beginPath();
			ctx.arc(ax + (bx - ax) * f, ay + (by - ay) * f, ar + (br - ar) * f, 0, TAU);
			ctx.fill();
		}
	}
	ctx.beginPath();
	ctx.moveTo(0.54, 0.09);
	ctx.lineTo(0.78, 0.15);
	ctx.lineTo(0.77, 0.19);
	ctx.lineTo(0.54, 0.19);
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(0.46, 0.08);
	ctx.lineTo(0.47, 0.0);
	ctx.lineTo(0.51, 0.045);
	ctx.lineTo(0.55, 0.005);
	ctx.lineTo(0.56, 0.08);
	ctx.fill();
	ctx.strokeStyle = alpha(look.accent, 0.4);
	ctx.lineWidth = 0.008;
	for (let i = 0; i < 13; i++) {
		const y = 0.28 + i * 0.045;
		ctx.beginPath();
		ctx.moveTo(0.33 + 0.04 * Math.abs(Math.sin(i)), y);
		ctx.quadraticCurveTo(0.44, y + 0.025, 0.55 - Math.max(0, i - 7) * 0.016, y);
		ctx.stroke();
	}
	ctx.fillStyle = '#fff8e0';
	ctx.beginPath();
	ctx.arc(0.545, 0.125, 0.024, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#101010';
	ctx.beginPath();
	ctx.arc(0.548, 0.125, 0.015, 0, TAU);
	ctx.fill();
}

// --- Invertébrés (longueur 1, sol en y = 0, corps au-dessus) ------------------------------------------

function limbs(ctx: Ctx, color: string, width: number, list: number[][]) {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineCap = 'round';
	for (const p of list) {
		ctx.beginPath();
		ctx.moveTo(p[0], p[1]);
		if (p.length === 4) ctx.lineTo(p[2], p[3]);
		else ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]);
		ctx.stroke();
	}
}

function eyeDot(ctx: Ctx, x: number, y: number, r: number) {
	ctx.fillStyle = '#0d0d10';
	ctx.beginPath();
	ctx.arc(x, y, r, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#fff';
	ctx.beginPath();
	ctx.arc(x + r * 0.3, y - r * 0.3, r * 0.3, 0, TAU);
	ctx.fill();
}

function paintInvert(ctx: Ctx, look: Look, random: Rng) {
	const vertical = (y0: number, y1: number) => {
		const g = ctx.createLinearGradient(0, y0, 0, y1);
		g.addColorStop(0, look.back);
		g.addColorStop(0.45, look.side);
		g.addColorStop(1, look.belly);
		return g;
	};
	switch (look.form) {
		case 'crevette':
		case 'ecrevisse': {
			const big = look.form === 'ecrevisse';
			limbs(ctx, alpha(look.fin, 0.9), 0.012, [[0.6, -0.14, 0.62, -0.06, 0.58, 0], [0.66, -0.14, 0.7, -0.06, 0.67, 0], [0.72, -0.14, 0.77, -0.06, 0.76, 0], [0.54, -0.14, 0.54, -0.06, 0.5, 0]]);
			limbs(ctx, alpha(look.accent === '#ffffff' ? look.fin : look.side, 0.7), 0.008, [[0.9, -0.24, 1.05, -0.5, 0.8, -0.62], [0.9, -0.22, 1.12, -0.36, 1.1, -0.56], [0.9, -0.2, 1.0, -0.12, 1.12, -0.16]]);
			const body = new Path2D('M0.94-0.24C0.86-0.36 0.7-0.36 0.58-0.34 0.42-0.4 0.26-0.32 0.17-0.17L0.06-0.12 0.04-0.03 0.14-0.05 0.22-0.09C0.32-0.18 0.42-0.2 0.52-0.16 0.66-0.1 0.84-0.12 0.94-0.24Z');
			ctx.fillStyle = vertical(-0.38, -0.08);
			ctx.fill(body);
			ctx.save();
			ctx.clip(body);
			for (const [u, w, c] of look.bands) {
				ctx.fillStyle = c;
				ctx.fillRect(0.1 + u * 0.8 - w / 2, -0.4, w, 0.4);
			}
			for (const [v, w, c] of look.lines) {
				ctx.strokeStyle = c;
				ctx.lineWidth = w * 0.16;
				ctx.beginPath();
				ctx.moveTo(0.05, -0.1);
				ctx.quadraticCurveTo(0.3, -0.36 - v * 0.02, 0.56, -0.31);
				ctx.quadraticCurveTo(0.8, -0.34, 0.95, -0.25);
				ctx.stroke();
			}
			ctx.strokeStyle = 'rgb(0 0 0 / 0.16)';
			ctx.lineWidth = 0.01;
			for (const s of [0.2, 0.28, 0.37, 0.46, 0.55]) {
				ctx.beginPath();
				ctx.moveTo(s, -0.4);
				ctx.quadraticCurveTo(s + 0.04, -0.22, s - 0.01, -0.04);
				ctx.stroke();
			}
			if (look.spots) {
				ctx.fillStyle = look.spots.color;
				for (let i = 0; i < look.spots.n; i++) {
					ctx.beginPath();
					ctx.arc(0.2 + random() * 0.65, -0.32 + random() * 0.18, look.spots.r, 0, TAU);
					ctx.fill();
				}
			}
			ctx.fillStyle = 'rgb(255 255 255 / 0.25)';
			ctx.fillRect(0, -0.36, 1, 0.06);
			ctx.restore();
			if (big) {
				for (const k of [0, 0.07]) {
					limbs(ctx, look.side, 0.035, [[0.8, -0.14, 0.98, -0.1 + k, 1.02, -0.2 + k]]);
					ctx.fillStyle = look.back;
					ctx.beginPath();
					ctx.ellipse(1.09, -0.24 + k, 0.1, 0.042, -0.4, 0, TAU);
					ctx.fill();
				}
			}
			eyeDot(ctx, 0.88, -0.27, 0.022);
			break;
		}
		case 'escargot': {
			ctx.fillStyle = mix(look.belly, '#6a5a44', 0.4);
			ctx.beginPath();
			ctx.moveTo(0.02, 0);
			ctx.quadraticCurveTo(0.3, -0.14, 0.8, -0.14);
			ctx.quadraticCurveTo(1, -0.13, 0.98, 0);
			ctx.fill();
			limbs(ctx, mix(look.belly, '#6a5a44', 0.4), 0.022, [[0.9, -0.1, 0.98, -0.18, 1.02, -0.26], [0.86, -0.1, 0.9, -0.2, 0.92, -0.28]]);
			const g = ctx.createRadialGradient(0.4, -0.5, 0.02, 0.45, -0.34, 0.42);
			g.addColorStop(0, look.belly);
			g.addColorStop(0.5, look.side);
			g.addColorStop(1, look.back);
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.ellipse(0.45, -0.34, 0.36, 0.3, -0.12, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = alpha(look.accent, 0.6);
			ctx.lineWidth = 0.03;
			ctx.beginPath();
			for (let i = 0; i <= 60; i++) {
				const a = (i / 60) * TAU * 2.1;
				const r = 0.3 * (1 - i / 66);
				ctx.lineTo(0.45 + Math.cos(a) * r * 1.12, -0.34 + Math.sin(a) * r * 0.94);
			}
			ctx.stroke();
			break;
		}
		case 'ermite':
		case 'crabe': {
			const legs: number[][] = [];
			for (const s of [-1, 1]) for (let i = 0; i < 4; i++) legs.push([0.5 + s * 0.14, -0.2, 0.5 + s * (0.3 + i * 0.05), -0.38 + i * 0.05, 0.5 + s * (0.36 + i * 0.045), -0.01]);
			limbs(ctx, look.fin, 0.035, look.form === 'crabe' ? legs : legs.slice(4));
			if (look.form === 'ermite') {
				const g = ctx.createRadialGradient(0.34, -0.5, 0.03, 0.4, -0.34, 0.4);
				g.addColorStop(0, look.belly);
				g.addColorStop(1, look.back);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.moveTo(0.66, -0.06);
				ctx.bezierCurveTo(0.74, -0.5, 0.36, -0.66, 0.04, -0.62);
				ctx.bezierCurveTo(0.14, -0.4, 0.16, -0.06, 0.66, -0.06);
				ctx.fill();
				limbs(ctx, alpha(look.back, 0.7), 0.02, [[0.3, -0.62, 0.4, -0.36, 0.3, -0.16], [0.18, -0.62, 0.26, -0.44, 0.2, -0.32]]);
			} else {
				ctx.fillStyle = vertical(-0.4, -0.1);
				ctx.beginPath();
				ctx.ellipse(0.5, -0.24, 0.25, 0.16, 0, 0, TAU);
				ctx.fill();
			}
			for (const s of look.form === 'crabe' ? [-1, 1] : [1]) {
				limbs(ctx, look.fin, 0.045, [[0.5 + s * 0.2, -0.24, 0.5 + s * 0.4, -0.24, 0.5 + s * 0.36, -0.4]]);
				ctx.fillStyle = look.side;
				ctx.beginPath();
				ctx.ellipse(0.5 + s * 0.35, -0.46, 0.09, 0.06, s * -0.9, 0, TAU);
				ctx.fill();
				limbs(ctx, look.fin, 0.018, [[0.5 + s * 0.08, -0.36, 0.5 + s * 0.1, -0.46]]);
				eyeDot(ctx, 0.5 + s * 0.1, -0.48, 0.028);
			}
			break;
		}
		case 'etoile':
		case 'ophiure': {
			const thin = look.form === 'ophiure';
			ctx.save();
			ctx.translate(0.5, -0.2);
			ctx.scale(1, 0.5);
			ctx.lineCap = 'round';
			for (const [w, c] of [[1, look.back], [0.72, look.side]] as const) {
				ctx.strokeStyle = c;
				for (let i = 0; i < 5; i++) {
					const a = (i / 5) * TAU - 0.3;
					for (let k = 0; k < 12; k++) {
						const r0 = (k / 12) * 0.44;
						const r1 = ((k + 1) / 12) * 0.44;
						const bend = thin ? 0.7 * (k / 12) ** 2 : 0.14 * (k / 12);
						ctx.lineWidth = (thin ? 0.075 : 0.2) * (1 - k / 15) * w;
						ctx.beginPath();
						ctx.moveTo(Math.cos(a + bend) * r0, Math.sin(a + bend) * r0);
						ctx.lineTo(Math.cos(a + bend) * r1, Math.sin(a + bend) * r1);
						ctx.stroke();
					}
				}
			}
			ctx.fillStyle = alpha(look.accent, 0.8);
			for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) {
				const a = (i / 5) * TAU - 0.3;
				ctx.beginPath();
				ctx.arc(Math.cos(a + 0.012 * k) * (0.05 + k * 0.06), Math.sin(a + 0.012 * k) * (0.05 + k * 0.06), 0.014, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
			break;
		}
		case 'oursin': {
			ctx.lineCap = 'round';
			for (let i = 0; i < 64; i++) {
				const a = -Math.PI * (0.02 + 0.96 * (i / 63));
				const len = 0.36 + 0.13 * random();
				const g = ctx.createLinearGradient(0.5, -0.2, 0.5 + Math.cos(a) * len, -0.18 + Math.sin(a) * len);
				g.addColorStop(0, look.back);
				g.addColorStop(1, mix(look.belly, look.accent, 0.25));
				ctx.strokeStyle = g;
				ctx.lineWidth = 0.014;
				ctx.beginPath();
				ctx.moveTo(0.5, -0.18);
				ctx.lineTo(0.5 + Math.cos(a) * len, -0.18 + Math.sin(a) * len);
				ctx.stroke();
			}
			ctx.fillStyle = vertical(-0.38, 0);
			ctx.beginPath();
			ctx.ellipse(0.5, -0.17, 0.2, 0.17, 0, 0, TAU);
			ctx.fill();
			break;
		}
		case 'benitier': {
			ctx.fillStyle = mix(look.fin, '#7d705c', 0.35);
			ctx.beginPath();
			ctx.moveTo(0.04, -0.3);
			ctx.quadraticCurveTo(0.12, 0.02, 0.5, 0.02);
			ctx.quadraticCurveTo(0.88, 0.02, 0.96, -0.3);
			ctx.fill();
			limbs(ctx, 'rgb(70 60 50 / 0.35)', 0.016, [[0.2, -0.26, 0.4, 0], [0.36, -0.26, 0.46, 0], [0.5, -0.26, 0.5, 0], [0.64, -0.26, 0.54, 0], [0.8, -0.26, 0.6, 0]]);
			const wave = new Path2D();
			wave.moveTo(0.02, -0.32);
			for (let i = 0; i < 6; i++) wave.quadraticCurveTo(0.1 + i * 0.16, -0.32 - (i % 2 ? 0.02 : 0.2), 0.18 + i * 0.16, -0.32);
			for (let i = 5; i >= 0; i--) wave.quadraticCurveTo(0.1 + i * 0.16, -0.32 + (i % 2 ? 0.17 : 0.05), 0.02 + i * 0.16, -0.32);
			const g = ctx.createLinearGradient(0, 0, 1, 0);
			g.addColorStop(0, look.side);
			g.addColorStop(0.5, look.belly);
			g.addColorStop(1, look.back);
			ctx.fillStyle = g;
			ctx.fill(wave);
			ctx.save();
			ctx.clip(wave);
			ctx.fillStyle = alpha(look.accent, 0.55);
			for (let i = 0; i < 40; i++) {
				ctx.beginPath();
				ctx.arc(random(), -0.44 + random() * 0.24, 0.014, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
			break;
		}
		case 'ver': {
			limbs(ctx, mix(look.back, '#8a7a64', 0.4), 0.09, [[0.5, 0, 0.46, -0.24, 0.5, -0.48]]);
			for (let i = 0; i < 34; i++) {
				const a = -Math.PI * (0.03 + 0.94 * (i / 33));
				const r = 0.42 + 0.05 * (i % 3);
				limbs(ctx, alpha(i % 4 < 2 ? look.side : look.belly, 0.85), 0.018, [[0.5, -0.48, 0.5 + Math.cos(a) * r * 0.5, -0.5 + Math.sin(a) * r * 0.72, 0.5 + Math.cos(a) * r, -0.5 + Math.sin(a) * r * 0.8]]);
			}
			break;
		}
		case 'meduse': {
			for (let i = 0; i < 9; i++) limbs(ctx, alpha(look.side, 0.55), 0.03, [[0.2 + i * 0.075, -0.4, 0.16 + i * 0.085 + (i % 2) * 0.05, -0.2, 0.2 + i * 0.075, -0.02]]);
			const g = ctx.createRadialGradient(0.5, -0.55, 0.05, 0.5, -0.5, 0.46);
			g.addColorStop(0, alpha(look.belly, 0.85));
			g.addColorStop(1, alpha(look.side, 0.6));
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.moveTo(0.06, -0.38);
			ctx.bezierCurveTo(0.1, -0.86, 0.9, -0.86, 0.94, -0.38);
			ctx.quadraticCurveTo(0.5, -0.24, 0.06, -0.38);
			ctx.fill();
			break;
		}
		default: {
			// Limace de mer : manteau ondulé.
			ctx.fillStyle = vertical(-0.3, 0);
			ctx.beginPath();
			ctx.moveTo(0.02, -0.02);
			for (let i = 0; i < 6; i++) ctx.quadraticCurveTo(0.09 + i * 0.14, -0.34 + (i % 2) * 0.12, 0.16 + i * 0.14, -0.18);
			ctx.quadraticCurveTo(1, -0.18, 0.98, -0.02);
			ctx.fill();
			limbs(ctx, look.accent, 0.03, [[0.88, -0.16, 0.92, -0.3], [0.82, -0.17, 0.84, -0.31]]);
		}
	}
}

// --- Coraux (largeur 1, pied en y = 0) --------------------------------------------------------------

function paintCoral(ctx: Ctx, look: Look, random: Rng) {
	const tip = (x: number, y: number, r: number, c = look.belly) => {
		ctx.fillStyle = c;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, TAU);
		ctx.fill();
	};
	switch (look.form) {
		case 'branchu':
		case 'gorgone': {
			const fan = look.form === 'gorgone';
			const grow = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
				const nx = x + Math.cos(a) * len;
				const ny = y + Math.sin(a) * len;
				const g = ctx.createLinearGradient(x, y, nx, ny);
				g.addColorStop(0, depth > 3 ? look.back : look.side);
				g.addColorStop(1, depth <= 1 ? look.belly : look.side);
				ctx.strokeStyle = g;
				ctx.lineWidth = w;
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.moveTo(x, y);
				ctx.lineTo(nx, ny);
				ctx.stroke();
				if (depth <= 0) return tip(nx, ny, w * 0.62, look.belly);
				const n = depth > 3 ? 3 : 2;
				for (let i = 0; i < n; i++) grow(nx, ny, a + (i - (n - 1) / 2) * (fan ? 0.5 : 0.62) + (random() - 0.5) * 0.3, len * (0.74 + random() * 0.16), w * 0.72, depth - 1);
			};
			for (const s of [-0.75, 0, 0.75]) grow(0.5 + s * 0.12, 0, -Math.PI / 2 + s * 0.8, fan ? 0.22 : 0.17, fan ? 0.032 : 0.062, 4);
			break;
		}
		case 'cerveau': {
			const g = ctx.createRadialGradient(0.42, -0.46, 0.04, 0.5, -0.22, 0.56);
			g.addColorStop(0, look.belly);
			g.addColorStop(0.45, look.side);
			g.addColorStop(1, look.back);
			const dome = new Path2D();
			dome.moveTo(0.02, 0.02);
			dome.bezierCurveTo(0, -0.7, 1, -0.7, 0.98, 0.02);
			dome.closePath();
			ctx.fillStyle = g;
			ctx.fill(dome);
			ctx.save();
			ctx.clip(dome);
			for (let i = 0; i < 26; i++) {
				const x = 0.08 + random() * 0.84;
				const y = -0.02 - random() * 0.46;
				ctx.strokeStyle = alpha(look.fin, 0.75);
				ctx.lineWidth = 0.02;
				ctx.beginPath();
				ctx.ellipse(x, y, 0.06, 0.038, 0, 0, TAU);
				ctx.stroke();
				tip(x, y, 0.016, look.accent);
			}
			ctx.restore();
			break;
		}
		case 'plateau':
			for (const [y, w] of [[-0.06, 0.7], [-0.2, 0.92], [-0.34, 0.66]] as const) {
				const x0 = 0.5 + (random() - 0.5) * 0.14;
				const g = ctx.createLinearGradient(0, y - 0.1, 0, y + 0.08);
				g.addColorStop(0, look.belly);
				g.addColorStop(0.35, look.side);
				g.addColorStop(1, look.back);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.moveTo(x0 - w / 2, y);
				for (let i = 0; i < 5; i++) ctx.quadraticCurveTo(x0 - w / 2 + (i + 0.5) * (w / 5), y - 0.12 - (i % 2) * 0.03, x0 - w / 2 + (i + 1) * (w / 5), y);
				ctx.quadraticCurveTo(x0 + w * 0.2, y + 0.12, x0, y + 0.16);
				ctx.quadraticCurveTo(x0 - w * 0.2, y + 0.12, x0 - w / 2, y);
				ctx.fill();
			}
			break;
		case 'champignon':
		case 'zoanthus': {
			const small = look.form === 'zoanthus';
			const n = small ? 17 : 6;
			for (let i = 0; i < n; i++) {
				const row = small ? Math.floor(i / 6) : Math.floor(i / 3);
				const col = small ? i % 6 : i % 3;
				const cols = small ? 6 : 3;
				const r = small ? 0.075 : 0.17;
				const x = 0.12 + ((col + (row % 2) * 0.5) / cols) * 0.88 + (random() - 0.5) * 0.04;
				const y = -0.04 - row * r * 1.15;
				ctx.fillStyle = look.back;
				ctx.fillRect(x - r * 0.2, y - r * 0.2, r * 0.4, 0.06 + row * r);
				if (small) for (let k = 0; k < 14; k++) limbs(ctx, look.belly, 0.01, [[x, y - r * 0.3, x + Math.cos((k / 14) * TAU) * r * 1.12, y - r * 0.3 + Math.sin((k / 14) * TAU) * r * 0.7]]);
				const g = ctx.createRadialGradient(x, y - r * 0.3, 0, x, y - r * 0.3, r);
				g.addColorStop(0, look.accent);
				g.addColorStop(0.3, look.side);
				g.addColorStop(0.75, look.back);
				g.addColorStop(1, look.belly);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.ellipse(x, y - r * 0.3, r * 0.94, r * 0.56, 0, 0, TAU);
				ctx.fill();
			}
			break;
		}
		case 'euphyllia':
		case 'anemone': {
			const long = look.form === 'anemone';
			ctx.fillStyle = look.fin;
			ctx.beginPath();
			ctx.moveTo(0.3, 0.02);
			ctx.quadraticCurveTo(0.24, -0.2, 0.16, -0.24);
			ctx.lineTo(0.84, -0.24);
			ctx.quadraticCurveTo(0.76, -0.2, 0.7, 0.02);
			ctx.fill();
			const n = long ? 46 : 38;
			for (let i = 0; i < n; i++) {
				const f = (i * 0.618034) % 1;
				const x0 = 0.18 + f * 0.64;
				const a = -Math.PI / 2 + (f - 0.5) * 2.1 + (random() - 0.5) * 0.4;
				const len = (long ? 0.42 : 0.32) * (0.75 + random() * 0.4);
				const y0 = -0.22 + random() * 0.05;
				const g = ctx.createLinearGradient(x0, y0, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
				g.addColorStop(0, look.back);
				g.addColorStop(1, look.side);
				ctx.strokeStyle = g;
				ctx.lineWidth = long ? 0.04 : 0.036;
				ctx.lineCap = 'round';
				const ex = x0 + Math.cos(a) * len;
				const ey = y0 + Math.sin(a) * len;
				ctx.beginPath();
				ctx.moveTo(x0, y0);
				ctx.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5 + (random() - 0.5) * 0.06, y0 + Math.sin(a) * len * 0.6, ex, ey);
				ctx.stroke();
				tip(ex, ey, long ? 0.026 : 0.034, long && i % 3 === 0 ? look.accent : look.belly);
			}
			break;
		}
		default: {
			// Corail mou : tronc clair, chapeau de polypes.
			const g = ctx.createLinearGradient(0, -0.7, 0, 0);
			g.addColorStop(0, look.belly);
			g.addColorStop(1, look.back);
			ctx.lineCap = 'round';
			ctx.strokeStyle = g;
			for (const s of [-0.9, -0.45, 0, 0.45, 0.9]) {
				ctx.lineWidth = 0.13 - Math.abs(s) * 0.03;
				ctx.beginPath();
				ctx.moveTo(0.5, 0);
				ctx.quadraticCurveTo(0.5 + s * 0.12, -0.26, 0.5 + s * 0.36, -0.5 + Math.abs(s) * 0.12);
				ctx.stroke();
			}
			for (let i = 0; i < 90; i++) {
				const s = random() * 2 - 1;
				const x = 0.5 + s * 0.42;
				const y = -0.5 + Math.abs(s) * 0.16 - random() * 0.16;
				tip(x, y, 0.018 + random() * 0.012, i % 3 ? look.side : look.accent);
			}
		}
	}
}

// --- Plantes (hauteur 1, pied en (0, 0), largeur libre) ------------------------------------------------

/** Encombrement d'une plante : hauteur relative à la colonne d'eau, et largeur relative à sa hauteur. */
export const PLANT_SIZE: Record<string, { height: number; ratio: number }> = {
	ruban: { height: 0.74, ratio: 0.55 },
	rosette: { height: 0.4, ratio: 1.25 },
	tige: { height: 0.58, ratio: 0.62 },
	gazon: { height: 0.085, ratio: 5 },
	anubias: { height: 0.19, ratio: 1.5 },
	fougere: { height: 0.3, ratio: 1.2 },
	mousse: { height: 0.13, ratio: 2 },
	flottante: { height: 0.13, ratio: 1.5 },
	nenuphar: { height: 0.5, ratio: 1 },
	algue: { height: 0.3, ratio: 1 },
	boule: { height: 0.085, ratio: 1.15 }
};

function leaf(ctx: Ctx, x: number, y: number, a: number, len: number, w: number, c0: string, c1: string, bend = 0, vein: string | null = null) {
	const nx = Math.cos(a);
	const ny = Math.sin(a);
	const px = -ny;
	const py = nx;
	const ex = x + nx * len + px * bend;
	const ey = y + ny * len + py * bend;
	const mx = x + nx * len * 0.5 + px * bend * 0.25;
	const my = y + ny * len * 0.5 + py * bend * 0.25;
	const g = ctx.createLinearGradient(x, y, ex, ey);
	g.addColorStop(0, c0);
	g.addColorStop(1, c1);
	ctx.fillStyle = g;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.quadraticCurveTo(mx + px * w, my + py * w, ex, ey);
	ctx.quadraticCurveTo(mx - px * w, my - py * w, x, y);
	ctx.fill();
	if (vein) {
		ctx.strokeStyle = vein;
		ctx.lineWidth = Math.max(0.003, w * 0.09);
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.quadraticCurveTo(mx, my, ex, ey);
		ctx.stroke();
	}
}

function paintPlant(ctx: Ctx, look: Look, random: Rng, ratio: number) {
	const half = ratio / 2;
	const tone = () => mix(look.side, random() > 0.5 ? look.belly : look.back, random() * 0.4);
	const vein = alpha(look.accent, 0.35);
	switch (look.form) {
		case 'ruban':
			for (let i = 0; i < 17; i++) {
				const s = (random() * 2 - 1) * half * 0.28;
				const h = 0.55 + random() * 0.43;
				leaf(ctx, s, 0, -Math.PI / 2 + s * 0.5, h, 0.034 + random() * 0.012, look.back, tone(), (random() - 0.5) * half * 0.9, vein);
			}
			break;
		case 'rosette':
			for (let i = 0; i < 19; i++) {
				const f = i / 18 - 0.5;
				const a = -Math.PI / 2 + f * 2.4 * (0.6 + random() * 0.5);
				const len = 0.92 - Math.abs(f) * 0.62 + random() * 0.05;
				leaf(ctx, f * 0.08, 0, a, len, 0.11 + random() * 0.03, look.back, tone(), f * 0.22, vein);
			}
			break;
		case 'tige':
			for (let i = 0; i < 7; i++) {
				const s = ((i + 0.5) / 7 - 0.5) * half * 1.5;
				const h = 0.66 + random() * 0.32;
				const bend = (random() - 0.5) * 0.1;
				ctx.strokeStyle = look.fin;
				ctx.lineWidth = 0.011;
				ctx.beginPath();
				ctx.moveTo(s * 0.5, 0);
				ctx.quadraticCurveTo(s, -h * 0.5, s + bend, -h);
				ctx.stroke();
				const n = 13;
				for (let k = 1; k <= n; k++) {
					const f = k / n;
					const x = (1 - f) ** 2 * s * 0.5 + 2 * (1 - f) * f * s + f * f * (s + bend);
					const size = 0.115 * (1 - f * 0.42);
					// Les pousses du haut, près de la lumière, prennent la couleur d'accent.
					const c = f > 0.68 ? mix(tone(), look.accent, (f - 0.68) * 1.7) : tone();
					for (const side of [-1, 1]) leaf(ctx, x, -f * h, side > 0 ? -0.45 : Math.PI + 0.45, size, 0.034, look.back, c, side * -0.02);
				}
			}
			break;
		case 'gazon':
			for (let i = 0; i < 190; i++) {
				const s = (random() * 2 - 1) * half * 0.96;
				leaf(ctx, s, 0.02, -Math.PI / 2 + (random() - 0.5) * 0.7, (0.45 + random() * 0.5) * (1 - (Math.abs(s) / half) ** 3 * 0.6), 0.04, look.back, tone());
			}
			break;
		case 'anubias': {
			ctx.strokeStyle = look.fin;
			ctx.lineWidth = 0.07;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-half * 0.6, -0.03);
			ctx.quadraticCurveTo(0, -0.12, half * 0.6, -0.02);
			ctx.stroke();
			for (let i = 0; i < 13; i++) {
				const f = i / 12 - 0.5;
				const a = -Math.PI / 2 + f * 1.9 + (random() - 0.5) * 0.3;
				const x = f * half * 1.1;
				const stem = 0.22 + random() * 0.22;
				const sx = x + Math.cos(a) * stem;
				const sy = -0.05 + Math.sin(a) * stem;
				ctx.strokeStyle = look.back;
				ctx.lineWidth = 0.018;
				ctx.beginPath();
				ctx.moveTo(x, -0.05);
				ctx.lineTo(sx, sy);
				ctx.stroke();
				leaf(ctx, sx, sy, a + (random() - 0.5) * 0.4, 0.4, 0.19, look.back, tone(), 0.03, vein);
			}
			break;
		}
		case 'fougere':
			for (let i = 0; i < 24; i++) {
				const f = random() * 2 - 1;
				leaf(ctx, f * half * 0.36, -0.02, -Math.PI / 2 + f * 0.95, 0.55 + random() * 0.4, 0.05 + random() * 0.03, look.back, tone(), f * 0.2, vein);
			}
			break;
		case 'mousse':
		case 'boule': {
			const ball = look.form === 'boule';
			// Masse sombre dessous, brins clairs dessus.
			const g = ctx.createRadialGradient(-half * 0.2, -0.7, 0.05, 0, -0.4, ball ? 0.62 : half);
			g.addColorStop(0, look.side);
			g.addColorStop(1, look.fin);
			ctx.fillStyle = g;
			ctx.beginPath();
			if (ball) ctx.arc(0, -0.5, 0.47, 0, TAU);
			else {
				ctx.moveTo(-half * 0.92, 0.02);
				for (let i = 0; i < 7; i++) ctx.quadraticCurveTo((-0.8 + i * 0.27) * half, -0.5 - 0.34 * Math.sin(((i + 0.5) / 7) * Math.PI) - (i % 2) * 0.1, (-0.66 + i * 0.263) * half, i === 6 ? 0.02 : -0.3 - 0.3 * Math.sin(((i + 1) / 7) * Math.PI));
			}
			ctx.fill();
			for (let i = 0; i < 420; i++) {
				const a = random() * TAU;
				const r = Math.sqrt(random());
				const x = Math.cos(a) * r * half * 0.86;
				const y = ball ? -0.5 + Math.sin(a) * r * 0.44 : -0.36 - Math.sin(a) * r * 0.34 * (1 - (Math.abs(x) / half) * 0.4);
				const light = 0.5 - (y + 0.5) * 0.9 - (ball ? x * 0.4 : 0);
				ctx.strokeStyle = mix(look.fin, look.belly, Math.min(1, Math.max(0, light + random() * 0.3)));
				ctx.lineWidth = 0.022;
				ctx.beginPath();
				ctx.moveTo(x, y);
				ctx.lineTo(x + (random() - 0.5) * 0.15, y - (ball ? (random() - 0.5) * 0.15 : random() * 0.17));
				ctx.stroke();
			}
			break;
		}
		case 'flottante':
			// Ancrée à la surface (y = 0) : feuilles au ras de l'eau, racines qui pendent.
			for (let i = 0; i < 34; i++) {
				const x = (random() * 2 - 1) * half * 0.62;
				ctx.strokeStyle = alpha(look.fin, 0.6);
				ctx.lineWidth = 0.014;
				ctx.beginPath();
				ctx.moveTo(x, 0);
				ctx.quadraticCurveTo(x + (random() - 0.5) * 0.2, 0.4, x + (random() - 0.5) * 0.3, 0.45 + random() * 0.45);
				ctx.stroke();
			}
			for (let i = 0; i < 9; i++) {
				const x = ((i + 0.5) / 9 - 0.5) * half * 1.7;
				const g = ctx.createLinearGradient(0, -0.16, 0, 0.08);
				g.addColorStop(0, look.belly);
				g.addColorStop(1, look.back);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.ellipse(x, -0.02 + (i % 2) * 0.04, 0.17, 0.085, 0, 0, TAU);
				ctx.fill();
			}
			break;
		case 'nenuphar':
			for (let i = 0; i < 9; i++) {
				const f = i / 8 - 0.5;
				const h = 0.45 + random() * 0.45 - Math.abs(f) * 0.2;
				const x = f * half * 1.5;
				ctx.strokeStyle = look.fin;
				ctx.lineWidth = 0.014;
				ctx.beginPath();
				ctx.moveTo(f * 0.06, 0);
				ctx.quadraticCurveTo(x * 0.3, -h * 0.6, x, -h);
				ctx.stroke();
				ctx.save();
				ctx.translate(x, -h);
				ctx.rotate(f * 0.8);
				const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.17);
				g.addColorStop(0, look.belly);
				g.addColorStop(1, tone());
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.ellipse(0, 0, 0.17, 0.085, 0, 0.35, TAU - 0.05);
				ctx.lineTo(0, 0);
				ctx.fill();
				ctx.restore();
			}
			break;
		default:
			// Macroalgue : tiges ramifiées à folioles rondes.
			for (let i = 0; i < 10; i++) {
				const f = i / 9 - 0.5;
				const h = 0.55 + random() * 0.4;
				for (let k = 0; k < 11; k++) {
					const t = k / 11;
					const x = f * half * 1.3 * t + Math.sin(k * 0.9 + i) * 0.03;
					ctx.fillStyle = tone();
					ctx.beginPath();
					ctx.ellipse(x + (k % 2 ? 0.035 : -0.035), -t * h - 0.03, 0.055, 0.038, (k % 2 ? -1 : 1) * 0.6, 0, TAU);
					ctx.fill();
				}
			}
	}
}

// --- Fabrique ----------------------------------------------------------------------------------------

/** Les images sont détourées au plus près. La longueur du poisson ou la hauteur
 * de la plante reste celle du moteur, quelle que soit la résolution du fichier. */
export function imageSprite(image: HTMLImageElement, look: Look, size: number, dpr: number, index: number): Sprite {
	const plant = look.group === 'plante';
	const ratio = image.naturalWidth / image.naturalHeight;
	const w = plant ? size * ratio : size;
	const h = plant ? size : size / ratio;
	const { canvas, ctx } = makeCanvas(w, h, dpr);
	ctx.imageSmoothingQuality = 'high';
	// Alterner le port des touffes sans déplacer le pied.
	const fixed = plant || look.group === 'corail';
	if (fixed && index % 2) {
		ctx.translate(w, 0);
		ctx.scale(-1, 1);
	}
	ctx.drawImage(image, 0, 0, w, h);
	if (fixed) {
		// Ombre sous le feuillage et les colonies, fondue dans leur propre silhouette.
		ctx.globalCompositeOperation = 'source-atop';
		const shade = ctx.createLinearGradient(0, 0, 0, h);
		shade.addColorStop(0, 'rgba(0,50,59,0.04)');
		shade.addColorStop(0.65, 'rgba(0,39,50,0.14)');
		shade.addColorStop(1, 'rgba(2,21,28,0.5)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, w, h);
	}
	const anchor = look.form === 'flottante' ? 0.12 : fixed ? 0.94 : 0.5;
	return { canvas, w, h, ax: w / 2, ay: h * anchor };
}

/** `size` : longueur d'un animal, largeur d'un corail, hauteur d'une plante, en px d'écran. */
export function makeSprite(look: Look, size: number, dpr: number, seed = 1): Sprite {
	const random = rng(seed);
	let left: number, right: number, up: number, down: number;
	if (look.group === 'poisson' && look.form !== 'hippocampe') {
		const box = fishBox(look.form as keyof typeof BODIES);
		[left, right, up, down] = [0.02, 1.07, box.up, box.down];
	} else if (look.form === 'hippocampe') [left, right, up, down] = [0, 1, 0.02, 1];
	else if (look.group === 'invertebre') [left, right, up, down] = [0.06, 1.22, 0.92, 0.05];
	else if (look.group === 'corail') [left, right, up, down] = [0.2, 1.2, 1.15, 0.05];
	else {
		const half = PLANT_SIZE[look.form].ratio / 2 + (['anubias', 'fougere'].includes(look.form) ? 0.35 : 0.1);
		[left, right, up, down] = look.form === 'flottante' ? [half, half, 0.2, 0.95] : [half, half, 1.08, 0.04];
	}
	const w = (left + right) * size;
	const h = (up + down) * size;
	const { canvas, ctx } = makeCanvas(w, h, dpr);
	ctx.scale(size, size);
	ctx.translate(left, up);
	ctx.lineJoin = 'round';
	if (look.group === 'corail' || look.form === 'mousse') {
		// Une base arrondie : posé sur la pierre, pas coupé au couteau.
		const c = look.group === 'corail' ? 0.5 : 0;
		const half = look.group === 'corail' ? 0.62 : PLANT_SIZE[look.form].ratio / 2 + 0.06;
		const side = look.group === 'corail' ? -0.16 : -0.42;
		ctx.beginPath();
		ctx.moveTo(-9, -9);
		ctx.lineTo(-9, side);
		ctx.lineTo(c - half, side);
		ctx.quadraticCurveTo(c - half * 0.78, 0.05, c - half * 0.1, 0.05);
		ctx.lineTo(c + half * 0.1, 0.05);
		ctx.quadraticCurveTo(c + half * 0.78, 0.05, c + half, side);
		ctx.lineTo(9, side);
		ctx.lineTo(9, -9);
		ctx.clip();
	}
	if (look.form === 'hippocampe') paintSeahorse(ctx, look);
	else if (look.group === 'poisson') paintFish(ctx, look, random);
	else if (look.group === 'invertebre') paintInvert(ctx, look, random);
	else if (look.group === 'corail') paintCoral(ctx, look, random);
	else paintPlant(ctx, look, random, PLANT_SIZE[look.form].ratio);
	const centre = look.form === 'hippocampe' ? [0.46, 0.45] : look.group === 'plante' ? [0, 0] : [0.5, 0];
	return { canvas, w, h, ax: (left + centre[0]) * size, ay: (up + centre[1]) * size };
}
