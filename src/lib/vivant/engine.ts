// Aquarium vivant : le moteur. Une scène de quelques dizaines d'habitants sur un seul canevas 2D : décor peint une
// fois, puis à chaque image la lumière, les plantes qui ondulent, les animaux qui nagent et l'état de l'eau.
// Le moteur ne connaît ni l'appli ni ses données : on lui donne des habitants, une eau, une heure.

import { arrange, background, HORIZON, sceneryTexture } from './decor';
import { behaviourOf, latinOf, isNocturnal, isSalt, lookOf, screenLength, sizeCm, type Behaviour, type Look, type SpeciesInput } from './looks';
import { alpha, imageSprite, makeCanvas, makeSprite, PLANT_SIZE, rng, swimStyle, type Rng, type Sprite } from './sprites';
import type { WaterType, Zone } from '$lib/types';

export interface SceneResident {
	id: number;
	quantity: number;
	input: SpeciesInput;
	/** 0,45 → 1 : une plante jeune est plus petite. */
	growth: number;
}

export interface SceneWater {
	algae: number;
	veil: number;
	distress: number;
	tempo: number;
}

export interface EngineOptions {
	waterType: WaterType;
	/** Graine du décor : un bac garde toujours les mêmes pierres. */
	seed: number;
	/** Bande hors de l'eau en haut (barre d'état) et bande réservée aux commandes en bas, en px. */
	insetTop?: number;
	insetBottom?: number;
	/** Petite vignette : résolution et cadence réduites. */
	mini?: boolean;
}

/** Au plus tant d'individus dessinés par espèce, et pour tout le bac. */
export const MAX_PER_SPECIES = 24;
export const MAX_TOTAL = 72;

interface Thing {
	key: string;
	resident: number;
	look: Look;
	mode: Behaviour;
	sprite: Sprite;
	/** Longueur à l'écran, avant profondeur. */
	len: number;
	x: number;
	y: number;
	z: number;
	yaw: number;
	facing: 1 | -1;
	pitch: number;
	vy: number;
	speed: number;
	phase: number;
	tx: number;
	ty: number;
	tz: number;
	wait: number;
	flee: number;
	/** Apparition et disparition (0 → 1). */
	show: number;
	leaving: boolean;
	scale: number;
	zone: Zone;
	nocturnal: boolean;
	index: number;
	/** Escargot collé à la vitre du fond : angle, sinon null (au sol). */
	glass: number | null;
	random: Rng;
	full: number;
	/** Signature de l'apparence : si la fiche change, l'habitant est redessiné. */
	sig: string;
}

interface School { x: number; y: number; tx: number; ty: number; dir: 1 | -1 }
interface Bubble { x: number; y: number; r: number; w: number }
interface Flake { x: number; y: number; w: number; life: number; color: string }

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const WATER: Record<WaterType, { sky: [string, string, string]; sand: [string, string]; rock: [string, string, string] }> = {
	douce: { sky: ['#9ad4c6', '#3f938f', '#10393f'], sand: ['#dcc79c', '#8d7650'], rock: ['#9a978c', '#63625c', '#2c2f2f'] },
	plantee: { sky: ['#b4e2bd', '#46997f', '#0d3a37'], sand: ['#6d5a45', '#2c231b'], rock: ['#8d9490', '#555e5c', '#232a2a'] },
	mer: { sky: ['#7fd7f0', '#2184c4', '#072a5e'], sand: ['#f0e6cd', '#a4926e'], rock: ['#a58f9c', '#6d5a70', '#2b2438'] },
	recif: { sky: ['#8ae4f7', '#2793d6', '#08307a'], sand: ['#f7efdc', '#b2a07c'], rock: ['#b294a8', '#775c80', '#2d2242'] }
};

const sigOf = (r: SceneResident) => `${r.input.scientificName ?? ''}|${r.input.name}|${r.input.maxLengthCm ?? ''}|${r.input.zone ?? ''}`;

let causticTile: HTMLCanvasElement | null = null;
/** Réseau de lumière du fond (bruit cellulaire), en carreau répétable. */
function caustics(): HTMLCanvasElement {
	if (causticTile) return causticTile;
	const n = 160;
	const { canvas, ctx } = makeCanvas(n, n, 1);
	const random = rng(77);
	const pts = Array.from({ length: 26 }, () => [random() * n, random() * n]);
	const image = ctx.createImageData(n, n);
	for (let y = 0; y < n; y++) {
		for (let x = 0; x < n; x++) {
			let a = 1e9;
			let b = 1e9;
			for (const [px, py] of pts) {
				let dx = Math.abs(px - x);
				let dy = Math.abs(py - y);
				if (dx > n / 2) dx = n - dx;
				if (dy > n / 2) dy = n - dy;
				const d = dx * dx + dy * dy;
				if (d < a) [a, b] = [d, a];
				else if (d < b) b = d;
			}
			const edge = Math.sqrt(b) - Math.sqrt(a);
			const i = (y * n + x) * 4;
			image.data[i] = image.data[i + 1] = image.data[i + 2] = 255;
			image.data[i + 3] = 255 * clamp(1 - edge / 7) ** 2.2;
		}
	}
	ctx.putImageData(image, 0, 0);
	return (causticTile = canvas);
}

export class VivantEngine {
	#canvas: HTMLCanvasElement;
	#ctx: CanvasRenderingContext2D;
	#o: Required<EngineOptions>;
	#w = 0;
	#h = 0;
	#dpr = 1;
	#maxDpr: number;
	#worldW = 0;
	#cam = 0;
	#camTarget = 0;
	#static: HTMLCanvasElement | null = null;
	#backdrop = new Image();
	get #mirror() { return this.#o.seed % 2 === 0; }
	#glass: HTMLCanvasElement | null = null;
	#ray: HTMLCanvasElement | null = null;
	#pattern: CanvasPattern | null = null;
	#things: Thing[] = [];
	#residents: SceneResident[] = [];
	#sprites = new Map<string, Sprite>();
	#schools = new Map<number, School>();
	#bubbles: Bubble[] = [];
	#flakes: Flake[] = [];
	#dust: { x: number; y: number; z: number; r: number }[] = [];
	#water: SceneWater = { algae: 0, veil: 0, distress: 0, tempo: 1 };
	#shown: SceneWater = { algae: 0, veil: 0, distress: 0, tempo: 1 };
	#light = 1;
	#lightShown: number | null = null;
	#t = 0;
	#last = 0;
	#raf = 0;
	#slow = 0;
	#frames = 0;
	#random: Rng;
	#selected: number | null = null;

	constructor(canvas: HTMLCanvasElement, options: EngineOptions) {
		this.#canvas = canvas;
		this.#ctx = canvas.getContext('2d')!;
		this.#o = { insetTop: 0, insetBottom: 0, mini: false, ...options };
		this.#maxDpr = options.mini ? 1.5 : 2;
		this.#random = rng(options.seed + 991);
		this.#backdrop.onload = () => {
			if (!this.#static) return;
			this.#paintBackdrop();
			if (!this.running) this.still();
		};
		this.#backdrop.src = background(isSalt(options.waterType));
		this.resize();
	}

	// --- Ce que l'écran règle ------------------------------------------------------------------------

	setInsets(top: number, bottom: number) {
		if (top === this.#o.insetTop && bottom === this.#o.insetBottom) return;
		this.#o.insetTop = top;
		this.#o.insetBottom = bottom;
		this.#layout();
	}

	setWater(water: SceneWater) {
		this.#water = { ...water };
		if (!this.running) this.#shown = { ...water };
	}

	/** 0 : nuit, 1 : plein jour. */
	setLight(light: number) {
		this.#light = light;
		if (!this.running) this.#lightShown = light;
	}

	select(residentId: number | null) {
		this.#selected = residentId;
	}

	setResidents(residents: SceneResident[]) {
		this.#residents = residents;
		this.#populate();
	}

	get running() {
		return this.#raf !== 0;
	}

	start() {
		if (this.#raf) return;
		this.#last = 0;
		this.#raf = requestAnimationFrame(this.#tick);
	}

	stop() {
		cancelAnimationFrame(this.#raf);
		this.#raf = 0;
	}

	/** Image fixe : pour qui préfère moins de mouvement, ou en pause. */
	still() {
		if (this.running) return;
		for (const t of this.#things) if (!t.leaving) t.show = 1;
		this.#things = this.#things.filter((t) => !t.leaving);
		this.#shown = { ...this.#water };
		this.#lightShown = this.#light;
		this.#draw();
	}

	destroy() {
		this.stop();
		this.#backdrop.onload = null;
		this.#sprites.clear();
		this.#things = [];
		this.#static = this.#glass = this.#ray = null;
	}

	resize() {
		const box = this.#canvas.getBoundingClientRect();
		const w = Math.round(box.width || this.#canvas.clientWidth);
		const h = Math.round(box.height || this.#canvas.clientHeight);
		const dpr = Math.min(this.#maxDpr, window.devicePixelRatio || 1);
		if (!w || !h || (w === this.#w && h === this.#h && dpr === this.#dpr)) return;
		this.#w = w;
		this.#h = h;
		this.#dpr = dpr;
		this.#canvas.width = Math.round(w * dpr);
		this.#canvas.height = Math.round(h * dpr);
		this.#layout();
	}

	/** Fait glisser la vue (px). */
	pan(dx: number) {
		this.#camTarget = clamp(this.#camTarget - dx, 0, this.#worldW - this.#w);
		if (!this.running) this.#cam = this.#camTarget;
	}

	/** Habitant sous le doigt, ou null. */
	hit(px: number, py: number): number | null {
		let best: { id: number; d: number } | null = null;
		for (const t of this.#things) {
			if (t.leaving) continue;
			const s = this.#depth(t.z) * t.scale;
			const x = this.#sx(t.x, t.z);
			const fixed = t.look.group === 'plante' || t.look.group === 'corail';
			const hanging = t.look.form === 'flottante';
			const cy = fixed ? t.y + (hanging ? 0.25 : -0.45) * t.full * s : t.look.group === 'invertebre' ? t.y - t.len * s * 0.2 : t.y;
			const rx = Math.max(22, (fixed ? t.sprite.w * 0.34 : t.len * 0.5) * s);
			const ry = Math.max(22, fixed ? t.full * s * 0.45 : t.len * s * 0.34);
			// Un animal passe avant la plante derrière laquelle il nage.
			const d = ((px - x) / rx) ** 2 + ((py - cy) / ry) ** 2 + (fixed ? 0.45 : 0);
			if (d < 1.1 && (!best || d < best.d)) best = { id: t.resident, d };
		}
		return best?.id ?? null;
	}

	/** Un doigt sur la vitre : les poissons proches filent. */
	startle(px: number, py: number) {
		for (const t of this.#things) {
			if (!this.#swims(t)) continue;
			const dx = this.#sx(t.x, t.z) - px;
			const dy = t.y - py;
			if (Math.hypot(dx, dy) > 130) continue;
			t.flee = 0.7 + this.#random() * 0.6;
			t.tx = clamp(t.x + Math.sign(dx || 1) * (120 + this.#random() * 120), t.len / 2, this.#worldW - t.len / 2);
			t.ty = this.#clampY(t, t.y + dy * 0.6);
		}
	}

	/** Une pincée de flocons à la surface. Renvoie faux s'il n'y a personne à nourrir. */
	feed(): boolean {
		if (!this.#things.some((t) => this.#swims(t))) return false;
		const x0 = this.#cam + this.#w * (0.3 + this.#random() * 0.4);
		const colors = ['#e8743c', '#d9a441', '#b8452c', '#8fa04a'];
		for (let i = 0; i < 22; i++) this.#flakes.push({ x: x0 + (this.#random() - 0.5) * 110, y: this.#o.insetTop + 3 - this.#random() * 14, w: this.#random() * TAU, life: 16, color: colors[i % 4] });
		return true;
	}

	get hasFood() {
		return this.#flakes.length > 0;
	}

	// --- Géométrie -------------------------------------------------------------------------------------

	get #column() {
		return Math.max(1, this.#floorTop - this.#o.insetTop);
	}
	get #floorTop() {
		return this.#h - this.#o.insetBottom - this.#floorDepth;
	}
	get #floorDepth() {
		return this.#h * 0.12;
	}
	#floorY = (z: number) => this.#floorTop + 4 + z * this.#floorDepth * 0.86;
	#depth = (z: number) => 0.72 + z * 0.4;
	#sx = (x: number, z: number) => x - this.#cam * (0.82 + z * 0.26);
	get #sizeScale() {
		return this.#o.mini ? clamp(this.#h / 330, 0.55, 1) : 1;
	}

	#layout() {
		const portrait = this.#w < this.#h;
		this.#worldW = Math.round(this.#w * (this.#o.mini ? 1 : portrait ? 1.45 : 1.12));
		this.#cam = this.#camTarget = (this.#worldW - this.#w) / 2;
		this.#pattern = null;
		this.#paintStatic();
		this.#dust = Array.from({ length: this.#o.mini ? 14 : 46 }, () => ({ x: this.#random() * this.#worldW, y: this.#random(), z: this.#random(), r: 0.5 + this.#random() * 1.1 }));
		this.#sprites.clear();
		this.#things = [];
		this.#schools.clear();
		this.#bubbles = [];
		this.#flakes = [];
		this.#populate(true);
		if (!this.running) this.still();
	}

	// --- Décor -----------------------------------------------------------------------------------------

	#rock(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, random: Rng, tint: [string, string, string], base = y) {
		const pts: [number, number][] = [];
		const n = 11;
		for (let i = 0; i <= n; i++) {
			const a = Math.PI + (i / n) * Math.PI;
			const k = 0.82 + random() * 0.26;
			pts.push([x + Math.cos(a) * (w / 2) * k, y + Math.sin(a) * h * k]);
		}
		const path = new Path2D();
		// Le pied descend jusqu'au sable (`base`), même pour une pierre perchée, et s'y enfonce en arrondi.
		const spread = w * (0.5 + Math.min(0.3, (base - y) / (w * 3)));
		path.moveTo(x - spread, base - 2);
		for (let i = 0; i < pts.length; i++) {
			const [px, py] = pts[i];
			const [qx, qy] = pts[Math.min(i + 1, pts.length - 1)];
			path.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2);
		}
		path.lineTo(x + spread, base - 2);
		path.quadraticCurveTo(x + spread * 0.5, base + 9, x, base + 9);
		path.quadraticCurveTo(x - spread * 0.5, base + 9, x - spread, base - 2);
		path.closePath();
		const g = ctx.createLinearGradient(x - w * 0.2, y - h, x + w * 0.25, y + 6);
		g.addColorStop(0, tint[0]);
		g.addColorStop(0.45, tint[1]);
		g.addColorStop(1, tint[2]);
		ctx.fillStyle = g;
		ctx.fill(path);
		ctx.save();
		ctx.clip(path);
		for (let i = 0; i < 7; i++) {
			const fx = x + (random() - 0.5) * w;
			const fy = y - random() * h;
			ctx.fillStyle = i % 2 ? alpha(tint[0], 0.2) : alpha(tint[2], 0.24);
			ctx.beginPath();
			ctx.moveTo(fx, fy);
			ctx.lineTo(fx + w * (0.1 + random() * 0.24), fy + h * (random() - 0.2) * 0.4);
			ctx.lineTo(fx + w * (random() - 0.3) * 0.3, fy + h * (0.2 + random() * 0.4));
			ctx.fill();
		}
		for (let i = 0; i < (w * h) / 60; i++) {
			ctx.fillStyle = random() > 0.5 ? alpha(tint[0], 0.35) : alpha(tint[2], 0.3);
			ctx.fillRect(x + (random() - 0.5) * w, y - random() * h, 1 + random() * 1.6, 1 + random());
		}
		ctx.restore();
	}

	#wood(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, w: number, depth: number, random: Rng) {
		const bend = (random() - 0.5) * 0.7;
		const steps = 12;
		let px = x;
		let py = y;
		for (let i = 1; i <= steps; i++) {
			const f = i / steps;
			const aa = a + bend * f;
			const nx = px + (Math.cos(aa) * len) / steps;
			const ny = py + (Math.sin(aa) * len) / steps;
			const ww = w * (1 - f * 0.55);
			ctx.lineCap = 'round';
			for (const [c, k, o] of [['#2e2016', 1, 0], ['#5f452e', 0.78, -0.08], ['#8d6a47', 0.3, -0.24]] as const) {
				ctx.strokeStyle = c;
				ctx.lineWidth = ww * k;
				ctx.beginPath();
				ctx.moveTo(px + ww * o, py + ww * o);
				ctx.lineTo(nx + ww * o, ny + ww * o);
				ctx.stroke();
			}
			if (depth > 0 && (i === 5 || i === 9)) this.#wood(ctx, nx, ny, aa + (i === 5 ? -0.75 : 0.7) + (random() - 0.5) * 0.3, len * 0.52, ww * 0.62, depth - 1, random);
			[px, py] = [nx, ny];
		}
	}

	// Le décor et les points d'attache partagent la même projection. Prolonger
	// uniquement le sable sous les commandes laisse les rochers à leur hauteur.
	#paintBackdrop() {
		const ctx = this.#static!.getContext('2d')!;
		const img = this.#backdrop;
		const cut = Math.round(img.naturalHeight * HORIZON);
		const top = this.#o.insetTop;
		const floor = this.#floorTop;
		const w = this.#worldW;
		ctx.save();
		if (this.#mirror) {
			ctx.translate(w, 0);
			ctx.scale(-1, 1);
		}
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, img.naturalWidth, cut, 0, top - 4, w, this.#column + 4);
		ctx.drawImage(img, 0, cut, img.naturalWidth, img.naturalHeight - cut, 0, floor - 0.5, w, this.#h - floor + 1);
		const shade = ctx.createLinearGradient(0, floor, 0, this.#h);
		shade.addColorStop(0, 'rgba(0,22,29,0)');
		shade.addColorStop(1, 'rgba(0,22,29,0.42)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, floor, w, this.#h - floor);
		ctx.restore();
	}

	#paintStatic() {
		const { waterType, seed } = this.#o;
		const palette = WATER[waterType];
		const W = this.#worldW;
		const H = this.#h;
		const top = this.#o.insetTop;
		const floor = this.#floorTop;
		const column = this.#column;
		const random = rng(seed + 13);
		const { canvas, ctx } = makeCanvas(W, H, this.#dpr);

		const g = ctx.createLinearGradient(0, top, 0, H);
		g.addColorStop(0, palette.sky[0]);
		g.addColorStop(0.42, palette.sky[1]);
		g.addColorStop(1, palette.sky[2]);
		ctx.fillStyle = g;
		ctx.fillRect(0, 0, W, H);
		const glow = ctx.createRadialGradient(W / 2, top, 0, W / 2, top, Math.max(W, column) * 0.8);
		glow.addColorStop(0, 'rgb(255 255 255 / 0.38)');
		glow.addColorStop(1, 'rgb(255 255 255 / 0)');
		ctx.fillStyle = glow;
		ctx.fillRect(0, 0, W, H);

		// Lointains : silhouettes noyées dans l'eau.
		for (let i = 0; i < 5; i++) {
			ctx.globalAlpha = 0.3;
			this.#rock(ctx, W * (0.06 + i * 0.22 + random() * 0.08), floor + 8, W * (0.24 + random() * 0.16), column * (0.12 + random() * 0.2), random, [palette.sky[1], palette.sky[2], palette.sky[2]]);
		}
		ctx.globalAlpha = 1;

		// Sol.
		const s = ctx.createLinearGradient(0, floor, 0, H);
		s.addColorStop(0, palette.sand[0]);
		s.addColorStop(0.55, palette.sand[1]);
		s.addColorStop(1, alpha(palette.sand[1], 1));
		ctx.fillStyle = s;
		ctx.beginPath();
		ctx.moveTo(0, H);
		ctx.lineTo(0, floor + 4);
		for (let x = 0; x <= W; x += 12) ctx.lineTo(x, floor + Math.sin(x * 0.012 + seed) * 5 + Math.sin(x * 0.031) * 2);
		ctx.lineTo(W, H);
		ctx.fill();
		for (let i = 0; i < W * 5; i++) {
			const y = floor + 6 + random() ** 0.8 * (H - floor);
			ctx.fillStyle = random() > 0.5 ? 'rgb(255 255 255 / 0.16)' : 'rgb(0 0 0 / 0.16)';
			const r = 0.6 + ((y - floor) / (H - floor)) * 1.9;
			ctx.fillRect(random() * W, y, r * 1.3, r * 0.8);
		}

		if (isSalt(waterType)) {
			// Récif : deux buttes de pierres vivantes, étagées.
			const mound = (x: number) => column * (0.4 * Math.exp(-(((x / W - 0.2) / 0.17) ** 2)) + 0.3 * Math.exp(-(((x / W - 0.82) / 0.15) ** 2)) + 0.06);
			for (let i = 0; i < 46; i++) {
				const f = i / 45;
				const x = W * ((i * 0.618034 + random() * 0.06) % 1);
				const height = mound(x);
				if (height < column * 0.1 && i % 3) continue;
				const size = (0.12 + random() * 0.09) * Math.min(W, 620);
				this.#rock(ctx, x, floor + 10 - height * (1 - f) * 0.86, size, size * (0.5 + random() * 0.22), random, palette.rock, floor + 6 + f * 6);
			}
		} else {
			this.#wood(ctx, W * (seed % 2 ? 0.2 : 0.78), floor + 16, seed % 2 ? -0.85 : -2.3, Math.min(W * 0.5, column * 0.62), Math.min(30, column * 0.055), 2, random);
			for (let i = 0; i < 6; i++) {
				const x = W * [0.12, 0.27, 0.84, 0.7, 0.94, 0.5][i] + (random() - 0.5) * W * 0.06;
				const w = Math.min(W, 640) * (0.12 + random() * 0.15);
				const h = w * (0.42 + random() * 0.26);
				const y = floor + 12 + random() * 12;
				this.#rock(ctx, x, y, w, h, random, palette.rock);
			}
		}
		this.#static = canvas;
		if (this.#backdrop.naturalWidth) this.#paintBackdrop();

		// Rayon de lumière : un seul, réutilisé. Trapèzes emboîtés pour des bords doux (Safari n'a pas ctx.filter).
		const ray = makeCanvas(90, 300, 1);
		const rg = ray.ctx.createLinearGradient(0, 0, 0, 300);
		rg.addColorStop(0, 'rgb(255 255 255 / 0.075)');
		rg.addColorStop(1, 'rgb(255 255 255 / 0)');
		ray.ctx.fillStyle = rg;
		for (let i = 0; i < 9; i++) {
			ray.ctx.beginPath();
			ray.ctx.moveTo(33 + i, 0);
			ray.ctx.lineTo(57 - i, 0);
			ray.ctx.lineTo(88 - i * 4.4, 300);
			ray.ctx.lineTo(2 + i * 4.4, 300);
			ray.ctx.fill();
		}
		this.#ray = ray.canvas;

		// Algues sur la vitre : plus denses vers les bords et le bas.
		const film = makeCanvas(this.#w, H, 1);
		const fr = rng(seed + 5);
		for (let i = 0; i < 520; i++) {
			const side = fr();
			const x = side < 0.38 ? fr() ** 2.2 * this.#w * 0.42 : side < 0.76 ? this.#w - fr() ** 2.2 * this.#w * 0.42 : fr() * this.#w;
			const y = side < 0.76 ? top + fr() * (H - top) : H - this.#o.insetBottom - fr() ** 2 * column * 0.4;
			const r = 3 + fr() ** 2 * 24;
			const a = 0.05 + fr() * 0.13;
			const fg = film.ctx.createRadialGradient(x, y, 0, x, y, r);
			fg.addColorStop(0, `rgb(${58 + fr() * 40} ${104 + fr() * 36} 34 / ${a * 2})`);
			fg.addColorStop(1, 'rgb(70 110 34 / 0)');
			film.ctx.fillStyle = fg;
			film.ctx.fillRect(x - r, y - r, r * 2, r * 2);
		}
		this.#glass = film.canvas;
	}

	// --- Habitants -------------------------------------------------------------------------------------

	#swims = (t: Thing) => t.look.group === 'poisson' && !t.leaving;

	#band(t: Pick<Thing, 'zone' | 'mode'>): [number, number] {
		const d = this.#shown.distress;
		const [a, b] = t.zone === 'haut' ? [0.08, 0.36] : t.zone === 'bas' ? [0.62, 0.9] : t.zone === 'milieu' ? [0.28, 0.7] : [0.14, 0.82];
		// Eau irritante : tout le monde monte.
		return [lerp(a, 0.04, d), lerp(b, 0.17, d)];
	}

	#clampY(t: Thing, y: number) {
		const [a, b] = this.#band(t);
		// Chacun sa limite, à peu de chose près : un banc contre la surface ne s'aligne pas au cordeau.
		const own = ((t.index * 0.618034) % 1) * 0.07 * this.#column;
		return clamp(y, this.#o.insetTop + a * this.#column + t.len * 0.12 + own, this.#o.insetTop + b * this.#column - own * 0.4);
	}

	#populate(reset = false) {
		if (!this.#w) return;
		const counts = new Map<number, number>();
		let total = 0;
		for (const r of this.#residents) {
			const { group } = lookOf(r.input);
			const fixed = group === 'plante' || group === 'corail';
			const n = Math.min(r.quantity, fixed ? 5 : MAX_PER_SPECIES);
			counts.set(r.id, n);
			total += fixed ? 0 : n;
		}
		const share = total > MAX_TOTAL ? MAX_TOTAL / total : 1;
		const wanted = new Set<string>();

		for (const r of [...this.#residents].sort((a, b) => a.id - b.id)) {
			const look = lookOf(r.input);
			const form = look.form;
			look.texture ??= sceneryTexture(look, latinOf(r.input));
			const fixed = look.group === 'plante' || look.group === 'corail';
			const n = fixed ? counts.get(r.id)! : Math.max(1, Math.round(counts.get(r.id)! * share));
			// Invalider tout le banc une seule fois, avant de lancer les nouveaux chargements.
			if (this.#things.some((t) => t.resident === r.id && t.sig !== sigOf(r))) {
				this.#things = this.#things.filter((t) => t.resident !== r.id);
				for (let k = 0; k < MAX_PER_SPECIES; k++) this.#sprites.delete(`${r.id}:${k}`);
			}
			for (let i = 0; i < n; i++) {
				const key = `${r.id}:${i}`;
				wanted.add(key);
				const existing = this.#things.find((t) => t.key === key);
				if (existing) {
					existing.leaving = false;
					existing.scale = r.growth;
					continue;
				}
				this.#things.push(this.#spawn(r, look, form, i, key, reset));
			}
		}
		for (const t of this.#things) if (!wanted.has(t.key)) t.leaving = true;
		const fixed = this.#things.filter((t) => !t.leaving && (t.mode === 'fixe' || t.mode === 'flotte'));
		const plan = arrange(fixed, this.#worldW, this.#o.insetTop, this.#column, this.#floorDepth, isSalt(this.#o.waterType), this.#mirror);
		for (const t of fixed) {
			const site = plan.get(t.key)!;
			t.x = site.x;
			t.y = site.y;
			t.z = site.z;
			t.scale *= site.fit;
		}
		this.#things.sort((a, b) => a.z - b.z);
		if (!this.running) this.still();
	}

	#spawn(r: SceneResident, look: Look, form: Look['form'], index: number, key: string, settled: boolean): Thing {
		const random = rng(r.id * 131 + index * 17 + 3);
		const mode = behaviourOf(r.input, form);
		const cm = sizeCm(r.input, form);
		let len = screenLength(cm, this.#w) * this.#sizeScale;
		let full = len;
		if (look.group === 'plante') {
			full = PLANT_SIZE[form].height * this.#column * (0.86 + random() * 0.24);
			// Une plante basse reste basse, même dans un bac tout en hauteur.
			full = Math.min(full, this.#w * (form === 'gazon' || form === 'boule' ? 0.1 : 1.15));
			len = full;
		} else if (look.group === 'corail') len = full = clamp(screenLength(cm, this.#w) * 1.05, 44, this.#w * 0.3) * this.#sizeScale;
		else if (look.group === 'invertebre') len = full = clamp(len * 0.92, 20 * this.#sizeScale, this.#w * 0.2);
		const variant = look.group === 'poisson' ? (look.texture ? 0 : index % 3) : index;
		const spriteKey = `${r.id}:${variant}`;
		let sprite = this.#sprites.get(spriteKey);
		if (!sprite) {
			const dpr = this.#dpr * (look.group === 'poisson' ? 1.15 : 1);
			sprite = makeSprite(look, full, dpr, r.id * 7 + (index % 3));
			this.#sprites.set(spriteKey, sprite);
			if (look.texture) {
				// Le dessin reste visible pendant le chargement ou en cas d'échec.
				// Mettre à jour le sprite partagé sans recréer le banc ni interrompre sa nage.
				const target = sprite;
				const image = new Image();
				image.onload = () => {
					if (this.#sprites.get(spriteKey) !== target) return;
					Object.assign(target, imageSprite(image, look, full, dpr, index));
					// En pause, aucune étape de nage ne repositionnera les poissons posés.
					for (const t of this.#things) {
						if (t.sprite === target && (t.mode === 'fond' || t.mode === 'colle') && !t.speed) t.y = this.#rest(t);
					}
					if (!this.running) this.still();
				};
				image.src = look.texture;
			}
		}

		let z = 0.2 + random() * 0.75;
		const x = this.#worldW * (0.08 + random() * 0.84);
		let y = 0;
		let glass: number | null = null;
		if (look.group === 'invertebre') {
			y = this.#floorY(z);
			if (form === 'escargot' && random() < 0.5) {
				glass = random() * TAU;
				z = 0.1;
				y = this.#o.insetTop + this.#column * (0.2 + random() * 0.6);
			}
		}
		const t: Thing = {
			key, resident: r.id, look, mode, sprite, len, x, y, z, yaw: random() > 0.5 ? 0 : Math.PI, facing: 1, pitch: 0, vy: 0, speed: 0, phase: random() * TAU,
			tx: x, ty: y, tz: z, wait: random() * 3, flee: 0, show: settled ? 1 : 0, leaving: false, scale: look.group === 'plante' ? r.growth : 1,
			zone: r.input.zone ?? 'tous', nocturnal: isNocturnal(form), index, glass, random, full, sig: sigOf(r)
		};
		t.facing = t.yaw ? -1 : 1;
		if (look.group === 'poisson') {
			if (mode === 'banc') {
				const s = this.#school(t);
				t.x = s.x;
				t.y = s.y;
				t.facing = s.dir;
				t.yaw = s.dir === 1 ? 0 : Math.PI;
			} else if (mode === 'fond' || mode === 'colle') t.y = this.#rest(t);
			else t.y = this.#clampY(t, this.#o.insetTop + random() * this.#column);
			this.#spaceFish(t);
			t.tx = t.x;
			t.ty = t.y;
		}
		return t;
	}

	/** Au repos aussi, les poissons doivent rester lisibles. Chercher une place
	 * libre en spirale autour du banc ou de la position de départ. */
	#spaceFish(t: Thing) {
		const bottom = t.mode === 'colle' || t.mode === 'fond';
		const len = t.len * this.#depth(t.z);
		const start = this.#sx(t.x, t.z);
		const margin = Math.min(this.#w * 0.25, len * 0.54);
		let best = Infinity;
		let x = t.x;
		let y = t.y;
		for (let i = 0; i < 48; i++) {
			const a = i * 2.4 + t.phase;
			const r = Math.sqrt(i) * Math.max(19, len * 0.74);
			const px = clamp(start + r * Math.cos(a), margin, this.#w - margin);
			const py = bottom ? t.y : this.#clampY(t, t.y + r * Math.sin(a) * 0.53);
			let score = i * 0.001;
			for (const other of this.#things) {
				if (!this.#swims(other)) continue;
				const dx = Math.abs(px - this.#sx(other.x, other.z));
				const gap = (len + other.len * this.#depth(other.z)) * 0.53;
				if (dx >= gap) continue;
				const dy = Math.abs(py - other.y);
				const tall = t.look.form === 'scalaire' || other.look.form === 'scalaire';
				score += (1 - dx / gap) * Math.max(0, 1 - dy / (gap * (tall ? 0.86 : 0.52)));
			}
			if (score < best) {
				best = score;
				x = px + t.x - start;
				y = py;
			}
			if (score <= i * 0.001) break;
		}
		t.x = x;
		t.y = y;
	}

	/** Hauteur d'un poisson posé au fond. */
	#rest = (t: Thing) => this.#floorY(t.z) - (t.sprite.h - t.sprite.ay) * this.#depth(t.z) * (t.look.texture ? 1 : 0.62);

	#school(t: Thing): School {
		let s = this.#schools.get(t.resident);
		if (!s) {
			const [a, b] = this.#band(t);
			const y = this.#o.insetTop + this.#column * lerp(a, b, 0.5);
			const x = this.#worldW * (0.25 + rng(t.resident)() * 0.5);
			s = { x, y, tx: x, ty: y, dir: 1 };
			this.#schools.set(t.resident, s);
		}
		return s;
	}

	/** Un poisson-clown reste près de son anémone, s'il en a une. */
	#home(t: Thing): Thing | null {
		if (t.look.form !== 'clown') return null;
		return this.#things.find((o) => !o.leaving && o.look.form === 'anemone') ?? this.#things.find((o) => !o.leaving && o.look.form === 'euphyllia') ?? null;
	}

	#choose(t: Thing) {
		const r = this.#random;
		const home = this.#home(t);
		if (home) {
			t.tx = clamp(home.x + (r() - 0.5) * 120, t.len / 2, this.#worldW - t.len / 2);
			t.ty = home.y - home.full * home.scale * (0.5 + r() * 0.8);
			t.wait = 0.4 + r() * 1.6;
			return;
		}
		if (t.mode === 'fond' || t.mode === 'colle') {
			t.tx = clamp(t.x + (r() - 0.5) * (t.mode === 'colle' ? 160 : 260), t.len / 2, this.#worldW - t.len / 2);
			t.tz = clamp(t.z + (r() - 0.5) * 0.4, 0.2, 0.98);
			t.wait = t.mode === 'colle' ? 5 + r() * 12 : 1 + r() * 6;
			return;
		}
		const [a, b] = this.#band(t);
		t.tx = lerp(t.len / 2, this.#worldW - t.len / 2, r());
		t.ty = this.#o.insetTop + this.#column * lerp(a, b, r());
		t.tz = clamp(t.z + (r() - 0.5) * 0.5, 0.12, 0.98);
		t.wait = r() < 0.4 ? r() * 3 : 0;
	}

	// --- Une image ---------------------------------------------------------------------------------------

	#tick = (now: number) => {
		this.#raf = requestAnimationFrame(this.#tick);
		// La vignette se contente de 30 images par seconde.
		if (this.#o.mini && this.#last && now - this.#last < 30) return;
		const raw = this.#last ? (now - this.#last) / 1000 : 0.016;
		this.#last = now;
		// Appareil à la peine : on baisse la définition plutôt que la fluidité.
		if (!this.#o.mini && raw < 0.5) {
			this.#slow = this.#slow * 0.95 + raw * 0.05;
			if (++this.#frames > 90 && this.#slow > 0.027 && this.#maxDpr > 1.2) {
				this.#maxDpr = Math.max(1.2, this.#maxDpr - 0.4);
				this.#frames = 0;
				this.#rescale();
			}
		}
		this.#step(Math.min(0.05, raw));
		this.#draw();
	};

	/** Change la définition sans replacer les habitants. */
	#rescale() {
		this.#dpr = Math.min(this.#maxDpr, window.devicePixelRatio || 1);
		this.#canvas.width = Math.round(this.#w * this.#dpr);
		this.#canvas.height = Math.round(this.#h * this.#dpr);
		this.#pattern = null;
	}

	#step(dt: number) {
		this.#t += dt;
		const k = 1 - Math.exp(-dt * 2.2);
		for (const key of ['algae', 'veil', 'distress', 'tempo'] as const) this.#shown[key] = lerp(this.#shown[key], this.#water[key], k);
		this.#lightShown = this.#lightShown == null ? this.#light : lerp(this.#lightShown, this.#light, k);
		this.#cam = lerp(this.#cam, this.#camTarget, 1 - Math.exp(-dt * 12));

		for (const [resident, s] of this.#schools) {
			const dx = s.tx - s.x;
			const dy = s.ty - s.y;
			const d = Math.hypot(dx, dy);
			if (d < 14) {
				s.tx = this.#worldW * (0.12 + this.#random() * 0.76);
				// Garder de la place au-dessus et au-dessous du centre du banc.
				const member = this.#things.find((t) => t.resident === resident);
				if (!member) continue;
				const [a, b] = this.#band(member);
				s.ty = this.#o.insetTop + lerp(a, b, 0.28 + this.#random() * 0.44) * this.#column;
			}
			const v = 24 * this.#shown.tempo * lerp(0.35, 1, this.#lightShown);
			s.x += (dx / (d || 1)) * v * dt;
			s.y += (dy / (d || 1)) * v * dt * 0.7;
			s.dir = dx >= 0 ? 1 : -1;
		}
		for (const t of this.#things) this.#move(t, dt);
		this.#things = this.#things.filter((t) => !(t.leaving && t.show <= 0));
		if (this.#frames % 30 === 0) this.#things.sort((a, b) => a.z - b.z);

		// Bulles : un filet du diffuseur, et quelques-unes que lâchent les plantes en pleine lumière.
		if (this.#random() < dt * (this.#o.mini ? 1.6 : 4)) this.#bubbles.push({ x: this.#worldW * 0.93 + (this.#random() - 0.5) * 8, y: this.#floorTop + 8, r: 1 + this.#random() * 2.6, w: this.#random() * TAU });
		if (this.#lightShown > 0.7 && this.#random() < dt * 1.2) {
			const plants = this.#things.filter((t) => t.look.group === 'plante' && t.look.form !== 'flottante');
			const p = plants[Math.floor(this.#random() * plants.length)];
			if (p) this.#bubbles.push({ x: p.x + (this.#random() - 0.5) * p.sprite.w * 0.3, y: p.y - p.full * p.scale * this.#random(), r: 0.7 + this.#random() * 0.8, w: 0 });
		}
		for (const b of this.#bubbles) {
			b.y -= (26 + b.r * 13) * dt;
			b.w += dt * 5;
			b.x += Math.sin(b.w) * 9 * dt;
		}
		this.#bubbles = this.#bubbles.filter((b) => b.y > this.#o.insetTop + 3);
		for (const f of this.#flakes) {
			const floor = this.#floorY(0.6);
			f.w += dt * 2.4;
			f.life -= dt;
			if (f.y < floor) {
				f.y += (f.y < this.#o.insetTop + 5 ? 5 : 17) * dt;
				f.x += Math.sin(f.w) * 11 * dt;
			}
		}
		this.#flakes = this.#flakes.filter((f) => f.life > 0);
	}

	#move(t: Thing, dt: number) {
		t.show = clamp(t.show + (t.leaving ? -dt * 1.6 : dt * 1.4));
		const light = this.#lightShown ?? 1;
		const act = (t.nocturnal ? lerp(1, 0.45, light) : lerp(0.3, 1, light)) * this.#shown.tempo;
		if (t.mode === 'fixe' || t.mode === 'flotte' || t.mode === 'derive') return;

		if (t.mode === 'rampe') {
			const v = (t.look.form === 'escargot' ? 1.6 : t.look.form === 'crevette' ? 9 : 5) * act;
			t.wait -= dt;
			if (t.glass != null) {
				t.glass += Math.sin(this.#t * 0.07 + t.phase) * dt * 0.06;
				t.x += Math.cos(t.glass) * v * dt;
				t.y += Math.sin(t.glass) * v * dt;
				if (t.y < this.#o.insetTop + 24 || t.y > this.#floorTop - 20) t.glass = -t.glass;
				if (t.x < 14 || t.x > this.#worldW - 14) t.glass = Math.PI - t.glass;
				return;
			}
			if (t.wait < -3 - t.random() * 5) {
				t.wait = 1 + t.random() * 4;
				if (t.random() < 0.4) t.facing = t.facing === 1 ? -1 : 1;
			}
			const walking = t.wait < 0;
			if (walking) t.x += t.facing * v * dt;
			t.phase += dt * (walking ? 9 : 1);
			t.speed = walking ? v : 0;
			if (t.x < t.len) t.facing = 1;
			if (t.x > this.#worldW - t.len) t.facing = -1;
			return;
		}

		// Nourriture : chacun vise le flocon le plus proche qu'il peut atteindre.
		let food: Flake | null = null;
		if (this.#flakes.length && t.flee <= 0 && t.mode !== 'colle') {
			let best = 1e9;
			for (const f of this.#flakes) {
				if (t.mode === 'fond' && f.y < this.#floorTop - 30) continue;
				const d = Math.hypot(f.x - t.x, f.y - t.y);
				if (d < best) [best, food] = [d, f];
			}
			if (food && best < t.len * 0.5 + 6) {
				this.#flakes.splice(this.#flakes.indexOf(food), 1);
				t.wait = 0;
				food = null;
			}
		}

		let gx = t.tx;
		let gy = t.ty;
		let pace = 1;
		if (t.flee > 0) {
			t.flee -= dt;
			pace = 4.2;
		} else if (food) {
			gx = food.x;
			gy = food.y;
			pace = 2.1;
		} else if (t.mode === 'banc') {
			const s = this.#school(t);
			const spread = Math.max(34, t.len * 1.15) * Math.sqrt(1 + (this.#residentCount(t.resident) - 1) * 0.5);
			const a = t.index * 2.39996 + Math.sin(this.#t * 0.13 + t.index) * 0.16;
			const rad = Math.sqrt((t.index + 0.5) / Math.max(1, this.#residentCount(t.resident))) * spread;
			gx = clamp(s.x + Math.cos(a) * rad * 1.35 + s.dir * 26, t.len / 2, this.#worldW - t.len / 2);
			gy = this.#clampY(t, s.y + Math.sin(a) * rad * 0.62);
			const d = Math.hypot(gx - t.x, gy - t.y);
			pace = clamp(d / 46, 0.25, 1.7);
		} else {
			const d = Math.hypot(t.tx - t.x, t.mode === 'fond' || t.mode === 'colle' ? 0 : t.ty - t.y);
			if (d < Math.max(10, t.len * 0.35)) {
				t.wait -= dt * act;
				pace = 0.06;
				if (t.wait <= 0) this.#choose(t);
			}
		}

		t.z = clamp(t.z + clamp(t.tz - t.z, -1, 1) * dt * 0.35);
		const cruise = (13 + t.len * 0.24) * act * (t.mode === 'plane' ? 0.32 : t.mode === 'colle' ? 0.6 : t.mode === 'fond' ? 1.15 : 1);
		t.speed = lerp(t.speed, cruise * pace, 1 - Math.exp(-dt * (t.flee > 0 ? 9 : 2.6)));

		const dx = gx - t.x;
		if (Math.abs(dx) > Math.max(9, t.len * 0.32) || t.flee > 0) t.facing = dx > 0 ? 1 : -1;
		const yawTarget = t.facing === 1 ? 0 : Math.PI;
		const turn = (t.flee > 0 ? 11 : 4.2) * dt;
		t.yaw += clamp(yawTarget - t.yaw, -turn, turn);

		const grounded = (t.mode === 'fond' || t.mode === 'colle') && !food && t.flee <= 0 && this.#shown.distress < 0.4;
		const wantY = grounded ? this.#rest(t) - (pace > 0.5 && t.mode === 'fond' ? 5 + Math.abs(Math.sin(this.#t * 1.4 + t.phase)) * 9 : 0) : this.#shown.distress >= 0.4 && t.mode !== 'banc' && !food ? this.#clampY(t, gy) : gy;
		// Dévier doucement lorsque deux trajectoires se rejoignent dans le même plan.
		let avoid = 0;
		if (!grounded && !food && t.flee <= 0) {
			for (const o of this.#things) {
				if (o === t || !this.#swims(o) || Math.abs(o.z - t.z) > 0.48) continue;
				const gap = (o.len + t.len) * 0.5;
				const dx = Math.abs(o.x - t.x);
				const dy = t.y - o.y;
				if (dx < gap && Math.abs(dy) < gap * 0.48) {
					const direction = Math.sign(dy) || (t.phase > o.phase ? 1 : -1);
					avoid += direction * (gap * 0.48 - Math.abs(dy)) * (1 - dx / gap) * 2;
				}
			}
		}
		const targetY = avoid ? this.#clampY(t, wantY + clamp(avoid, -t.len, t.len)) : wantY;
		const vyWant = clamp((targetY - t.y) * 1.3, -t.speed * 1.1 - 8, t.speed * 1.1 + 8);
		t.vy = lerp(t.vy, vyWant, 1 - Math.exp(-dt * 3));
		t.x = clamp(t.x + Math.cos(t.yaw) * t.speed * dt, t.len * 0.3, this.#worldW - t.len * 0.3);
		t.y += t.vy * dt + Math.sin(this.#t * 1.1 + t.phase) * (grounded ? 0 : 1.6) * dt;
		const pitch = grounded || t.mode === 'plane' ? 0 : clamp(Math.atan2(t.vy, Math.abs(Math.cos(t.yaw)) * t.speed + 16), -0.55, 0.55) * 0.75;
		t.pitch = lerp(t.pitch, pitch, 1 - Math.exp(-dt * 4));
		t.phase += dt * swimStyle(t.look.form).rate * (2.6 + (t.speed / Math.max(16, t.len)) * 8.5);
	}

	#counts = new Map<number, number>();
	#residentCount(id: number): number {
		return this.#counts.get(id) ?? 1;
	}

	#drawFish(t: Thing) {
		const ctx = this.#ctx;
		const s = this.#depth(t.z) * t.scale * (0.35 + 0.65 * t.show);
		const { canvas, w, h, ax, ay } = t.sprite;
		const style = swimStyle(t.look.form);
		const flip = Math.cos(t.yaw) >= 0 ? 1 : -1;
		const turn = 0.14 + 0.86 * Math.abs(Math.cos(t.yaw));
		ctx.save();
		ctx.globalAlpha = t.show;
		ctx.translate(this.#sx(t.x, t.z), t.y);
		ctx.scale(flip * s, s);
		if (t.mode === 'plane') {
			// Hippocampe : debout, il se balance.
			ctx.rotate(Math.sin(t.phase * 0.35) * 0.07);
			ctx.scale(turn, 1);
			ctx.drawImage(canvas, -ax, -ay, w, h);
			ctx.restore();
			return;
		}
		ctx.rotate(t.pitch);
		// Nage : le poisson est découpé en tranches dont la largeur suit l'ondulation du corps, plus ample vers la queue.
		const n = clamp(Math.round((t.len * s) / 5), 8, 24) | 0;
		const amp = style.amp * (0.32 + 0.68 * clamp(t.speed / (13 + t.len * 0.24)));
		const dw = w / n;
		const sw = canvas.width / n;
		const eel = t.look.form === 'anguille';
		let x = -ax * turn;
		for (let i = 0; i < n; i++) {
			const u = (i + 0.5) / n;
			const a = (eel ? 0.35 + 0.65 * (1 - u) : (1 - u) ** 1.5) * amp;
			const wave = Math.sin(t.phase + (u - 1) * style.waves * TAU);
			const width = (dw * turn * Math.cos(0.3 + a * wave)) / Math.cos(0.3);
			const dy = eel ? wave * a * h * 0.34 : 0;
			ctx.drawImage(canvas, i * sw, 0, sw, canvas.height, x, -ay + dy, width + 0.45, h);
			x += width;
		}
		ctx.restore();
	}

	#drawRooted(t: Thing, glow = 0) {
		const ctx = this.#ctx;
		const s = this.#depth(t.z) * t.scale * (0.6 + 0.4 * t.show);
		const { canvas, w, h, ax, ay } = t.sprite;
		const hanging = t.look.form === 'flottante';
		const stiff = ['branchu', 'cerveau', 'plateau', 'champignon', 'boule', 'gorgone'].includes(t.look.form);
		const soft = t.look.group === 'corail' ? 0.05 : ['gazon', 'mousse', 'anubias'].includes(t.look.form) ? 0.03 : 0.075;
		ctx.save();
		if (glow) ctx.globalCompositeOperation = 'screen';
		ctx.globalAlpha = t.show * (glow || 1);
		ctx.translate(this.#sx(t.x, t.z), t.y + (hanging ? Math.sin(this.#t * 1.1 + t.phase) * 2 : 0));
		ctx.scale(s, s);
		if (stiff) ctx.drawImage(canvas, -ax, -ay, w, h);
		else {
			// Ondulation : tranches cisaillées, raccordées bord à bord, de plus en plus amples loin du pied.
			const n = t.full > 90 ? 9 : 5;
			const off = (v: number) => t.full * soft * v ** 1.6 * (Math.sin(this.#t * 0.75 + t.phase + v * 1.5) + 0.35 * Math.sin(this.#t * 1.7 + t.phase * 2 + v * 3));
			for (let i = 0; i < n; i++) {
				const y0 = -ay + (i / n) * h;
				const y1 = y0 + h / n;
				const dist = (y: number) => clamp((hanging ? y : -y) / t.full, 0, 1.2);
				const o0 = off(dist(y0));
				const o1 = off(dist(y1));
				const shear = (o1 - o0) / (y1 - y0);
				ctx.save();
				ctx.transform(1, 0, shear, 1, o0 - shear * y0, 0);
				ctx.drawImage(canvas, 0, (i / n) * canvas.height, canvas.width, canvas.height / n, -ax, y0, w, h / n + (glow ? 0 : 0.4));
				ctx.restore();
			}
		}
		ctx.restore();
	}

	#drawCrawler(t: Thing) {
		const ctx = this.#ctx;
		const s = this.#depth(t.z) * t.scale * (0.35 + 0.65 * t.show);
		const { canvas, w, h, ax, ay } = t.sprite;
		ctx.save();
		ctx.globalAlpha = t.show;
		ctx.translate(this.#sx(t.x, t.z), t.y + (t.speed ? -Math.abs(Math.sin(t.phase)) * 1.1 : 0));
		if (t.glass != null) {
			ctx.rotate(t.glass);
			ctx.scale(s, Math.cos(t.glass) >= 0 ? s : -s);
		} else ctx.scale((t.mode === 'rampe' ? t.facing : 1) * s, s);
		ctx.drawImage(canvas, -ax, -ay, w, h);
		ctx.restore();
	}

	#shadow(t: Thing) {
		if (t.glass != null || t.look.form === 'flottante') return;
		const ctx = this.#ctx;
		const fixed = t.look.group === 'plante' || t.look.group === 'corail';
		const floor = t.mode === 'fixe' ? t.y : this.#floorY(t.z);
		const near = t.look.group === 'poisson' ? clamp(1 - (floor - t.y) / 170) : 1;
		if (near <= 0.02) return;
		const wide = fixed ? t.sprite.w * (t.look.form === 'ruban' ? 0.18 : 0.37) : t.len * 0.4;
		if (fixed) {
			const r = wide * this.#depth(t.z) * t.scale;
			ctx.save();
			ctx.translate(this.#sx(t.x, t.z), floor);
			ctx.scale(r, Math.max(2, r * 0.25));
			const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
			shade.addColorStop(0, 'rgba(3,14,18,0.66)');
			shade.addColorStop(1, 'rgba(3,14,18,0)');
			ctx.globalAlpha = t.show;
			ctx.fillStyle = shade;
			ctx.fillRect(-1, -1, 2, 2);
			ctx.restore();
			return;
		}
		ctx.fillStyle = `rgb(0 10 14 / ${0.26 * near * t.show * (0.4 + 0.6 * (this.#lightShown ?? 1))})`;
		ctx.beginPath();
		ctx.ellipse(this.#sx(t.x, t.z), floor + 1, wide * this.#depth(t.z) * t.scale, 3.4 + 2 * t.z, 0, 0, TAU);
		ctx.fill();
	}

	#draw() {
		const ctx = this.#ctx;
		const W = this.#w;
		const H = this.#h;
		if (!W || !this.#static) return;
		const { sky } = WATER[this.#o.waterType];
		const top = this.#o.insetTop;
		const floor = this.#floorTop;
		const light = this.#lightShown ?? this.#light;
		const { algae, veil } = this.#shown;
		const t = this.#t;
		ctx.setTransform(this.#dpr, 0, 0, this.#dpr, 0, 0);
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = 1;
		ctx.drawImage(this.#static, -this.#cam * 0.9, 0, this.#worldW, H);

		// Réseau de lumière sur le sol.
		if (light > 0.02) {
			this.#pattern ??= ctx.createPattern(caustics(), 'repeat');
			if (this.#pattern) {
				ctx.save();
				ctx.beginPath();
				ctx.rect(0, floor + 15, W, H - floor);
				ctx.clip();
				ctx.globalCompositeOperation = 'overlay';
				ctx.globalAlpha = (this.#backdrop.naturalWidth ? 0.15 : 0.5) * light * (1 - veil * 0.6);
				ctx.fillStyle = this.#pattern;
				for (const [vx, vy, k] of [[11, 4, 1.25], [-8, 6, 0.9]]) {
					this.#pattern.setTransform(new DOMMatrix([k, 0, 0, k * 0.42, -this.#cam + t * vx, floor + t * vy * 0.4]));
					ctx.fillRect(0, floor, W, H - floor);
				}
				ctx.restore();
			}
			if (this.#ray) {
				ctx.save();
				ctx.globalCompositeOperation = 'screen';
				const count = this.#o.mini ? 3 : 6;
				for (let i = 0; i < count; i++) {
					const x = ((i + 0.5) / count) * this.#worldW + Math.sin(t * 0.09 + i * 2) * 30 - this.#cam * 0.9;
					ctx.globalAlpha = light * (0.16 + 0.12 * Math.sin(t * 0.35 + i * 1.7)) * (1 - veil * 0.5);
					ctx.save();
					ctx.translate(x, top);
					ctx.rotate(0.16 + Math.sin(t * 0.06 + i) * 0.05);
					ctx.drawImage(this.#ray, -60, 0, 120, this.#column * (0.8 + 0.12 * (i % 3)));
					ctx.restore();
				}
				ctx.restore();
			}
		}

		this.#counts.clear();
		for (const o of this.#things) this.#counts.set(o.resident, (this.#counts.get(o.resident) ?? 0) + 1);

		// Du fond vers la vitre, avec un voile d'eau entre les plans.
		for (const o of this.#things) this.#shadow(o);
		const haze = [0.34, 0.62];
		let plane = 0;
		for (const o of this.#things) {
			while (plane < haze.length && o.z >= haze[plane]) this.#haze(sky[1], (this.#backdrop.naturalWidth ? 0.075 : 0.13) + veil * 0.12, plane++);
			if (o.resident === this.#selected && !o.leaving) this.#halo(o);
			if (o.look.group === 'plante' || o.look.group === 'corail') {
				this.#drawRooted(o);
				// La fluorescence reste derrière les poissons du premier plan.
				if (o.look.group === 'corail' && light < 0.99) this.#drawRooted(o, 1 - light);
			} else if (o.look.group === 'invertebre') this.#drawCrawler(o);
			else this.#drawFish(o);
		}

		// Particules, flocons, bulles.
		ctx.globalAlpha = 1;
		for (const d of this.#dust) {
			const y = top + ((d.y + t * 0.004 * (0.5 + d.z)) % 1) * this.#column;
			ctx.fillStyle = `rgb(255 255 240 / ${(0.12 + veil * 0.4) * (0.4 + 0.6 * d.z)})`;
			ctx.beginPath();
			ctx.arc(this.#sx((d.x + Math.sin(t * 0.2 + d.x) * 14 + t * 2) % this.#worldW, d.z), y, d.r * (1 + veil * 0.8), 0, TAU);
			ctx.fill();
		}
		for (const f of this.#flakes) {
			ctx.save();
			ctx.translate(this.#sx(f.x, 0.7), f.y);
			ctx.rotate(f.w);
			ctx.globalAlpha = clamp(f.life);
			ctx.fillStyle = f.color;
			ctx.fillRect(-2.2, -1.2, 4.4, 2.4);
			ctx.restore();
		}
		for (const b of this.#bubbles) {
			const x = this.#sx(b.x, 0.5);
			ctx.strokeStyle = 'rgb(255 255 255 / 0.62)';
			ctx.lineWidth = 0.8;
			ctx.fillStyle = 'rgb(255 255 255 / 0.12)';
			ctx.beginPath();
			ctx.arc(x, b.y, b.r, 0, TAU);
			ctx.fill();
			ctx.stroke();
			if (b.r > 1.6) {
				ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
				ctx.fillRect(x - b.r * 0.45, b.y - b.r * 0.5, 0.9, 0.9);
			}
		}

		// État de l'eau.
		if (algae > 0.01) {
			ctx.fillStyle = `rgb(74 128 34 / ${0.34 * algae})`;
			ctx.fillRect(0, top, W, H - top);
		}
		if (veil > 0.01) {
			ctx.fillStyle = `rgb(176 170 122 / ${0.36 * veil})`;
			ctx.fillRect(0, top, W, H - top);
		}

		// Surface, puis nuit.
		const shimmer = ctx.createLinearGradient(0, top, 0, top + 54);
		shimmer.addColorStop(0, `rgb(255 255 255 / ${0.06 + (this.#backdrop.naturalWidth ? 0.11 : 0.42) * light})`);
		shimmer.addColorStop(1, 'rgb(255 255 255 / 0)');
		ctx.fillStyle = shimmer;
		ctx.fillRect(0, top, W, 54);
		if (light < 0.99) {
			const night = 1 - light;
			ctx.save();
			ctx.globalCompositeOperation = 'multiply';
			ctx.globalAlpha = night * (this.#backdrop.naturalWidth ? 0.88 : 1);
			const g = ctx.createLinearGradient(0, top, 0, H);
			g.addColorStop(0, '#4a6cae');
			g.addColorStop(1, '#16244f');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, W, H);
			ctx.restore();
			// Lune sur l'eau.
			const moon = ctx.createRadialGradient(W * 0.72, top, 0, W * 0.72, top, W * 0.7);
			moon.addColorStop(0, `rgb(170 205 255 / ${0.34 * night})`);
			moon.addColorStop(1, 'rgb(120 170 255 / 0)');
			ctx.fillStyle = moon;
			ctx.fillRect(0, top, W, H - top);
		}

		if (algae > 0.01 && this.#glass) {
			ctx.globalAlpha = clamp(algae * 1.5);
			ctx.drawImage(this.#glass, 0, 0, W, H);
			ctx.globalAlpha = 1;
		}

		// Hors de l'eau : la rampe d'éclairage et la ligne de surface.
		if (top > 0) {
			ctx.fillStyle = '#04141a';
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.lineTo(W, 0);
			ctx.lineTo(W, top);
			for (let x = W; x >= 0; x -= 10) ctx.lineTo(x, top + Math.sin(x * 0.03 + t * 1.3) * 1.5 + Math.sin(x * 0.011 - t * 0.8) * 1.8);
			ctx.fill();
			const lamp = ctx.createLinearGradient(0, 0, 0, top);
			lamp.addColorStop(0, 'rgb(255 255 255 / 0)');
			lamp.addColorStop(1, `rgb(${200 + 40 * light} ${225 + 20 * light} 255 / ${0.06 + 0.34 * light})`);
			ctx.fillStyle = lamp;
			ctx.fillRect(0, 0, W, top - 1);
			ctx.strokeStyle = `rgb(255 255 255 / ${0.25 + 0.55 * light})`;
			ctx.lineWidth = 1.4;
			ctx.beginPath();
			for (let x = 0; x <= W; x += 10) ctx.lineTo(x, top + Math.sin(x * 0.03 + t * 1.3) * 1.5 + Math.sin(x * 0.011 - t * 0.8) * 1.8);
			ctx.stroke();
		}
	}

	/** Voile d'eau devant un plan lointain. `plane` : 0 = le plus loin. */
	#haze(color: string, a: number, plane: number) {
		this.#ctx.globalAlpha = 1;
		// Il s'éteint en douceur sur le sable : aucune ligne au pied des pierres.
		const end = this.#floorTop + this.#floorDepth * 0.6;
		const g = this.#ctx.createLinearGradient(0, this.#floorTop - 30, 0, end);
		g.addColorStop(0, alpha(color, a * (plane ? 0.6 : 1)));
		g.addColorStop(1, alpha(color, 0));
		this.#ctx.fillStyle = g;
		this.#ctx.fillRect(0, this.#o.insetTop, this.#w, end - this.#o.insetTop);
	}

	/** Lueur autour de l'habitant choisi. */
	#halo(o: Thing) {
		const ctx = this.#ctx;
		const s = this.#depth(o.z) * o.scale;
		const rooted = o.look.group === 'plante' || o.look.group === 'corail';
		const r = (rooted ? o.full * 0.6 : o.len * 0.72) * s + 8;
		const y = rooted ? o.y - (o.look.form === 'flottante' ? -0.3 : 0.45) * o.full * s : o.y - (o.look.group === 'invertebre' ? o.len * 0.2 : 0);
		const x = this.#sx(o.x, o.z);
		const pulse = 0.85 + 0.15 * Math.sin(this.#t * 3);
		const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
		g.addColorStop(0, `rgb(255 255 255 / ${0.42 * pulse})`);
		g.addColorStop(1, 'rgb(255 255 255 / 0)');
		ctx.globalAlpha = 1;
		ctx.fillStyle = g;
		ctx.fillRect(x - r, y - r, r * 2, r * 2);
	}
}
