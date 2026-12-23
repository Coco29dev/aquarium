// Les positions sont exprimées dans l'image, avant le panoramique.
// Le dernier sixième est le sol, prolongé sous les commandes.
import type { Form, Look } from './looks';

export const HORIZON = 0.84;
export const background = (salt: boolean) => '/vivant/decor/' + (salt ? 'recif' : 'riviere') + '.webp';

/** Illustration générique de la silhouette, seulement en l'absence d'une image de l'espèce. */
export function sceneryTexture(look: Look, latin: string | null): string | undefined {
	if (look.group !== 'plante' && look.group !== 'corail') return;
	const form = look.form === 'gazon' && /^Micranthemum\b/i.test(latin ?? '') ? 'tapis' : look.form;
	if (form === 'mousse') return '/vivant/vesicularia-dubyana.webp';
	if (form === 'anubias') return '/vivant/anubias-barteri.webp';
	if (form === 'ruban') return '/vivant/vallisneria-spiralis.webp';
	return `/vivant/decor/${form}.webp`;
}

// Largeur / hauteur des silhouettes, sans les marges des dessins de secours.
// Le placement ne doit dépendre ni du réseau ni de l'ordre de décodage.
const ratios: Partial<Record<Form, number>> = {
	ruban: 0.37, rosette: 1.32, tige: 0.8, gazon: 2, anubias: 1.53, fougere: 1.1,
	mousse: 2.05, flottante: 1.74, nenuphar: 1.06, algue: 1.18, boule: 1.05
};
const reef: [number, number][] = [
	[0.22, 0.515], [0.82, 0.60], [0.31, 0.66], [0.72, 0.665],
	[0.39, 0.76], [0.84, 0.75], [0.11, 0.585], [0.1, 0.74],
	[0.925, 0.745], [0.13, 0.515], [0.285, 0.515], [0.215, 0.66],
	[0.89, 0.60], [0.335, 0.76], [0.78, 0.75], [0.05, 0.755]
];
const river: [number, number][] = [
	[0.235, 0.69], [0.825, 0.786], [0.34, 0.75], [0.12, 0.621], [0.925, 0.716], [0.09, 0.778]
];

interface Specimen {
	key: string;
	look: Look;
	full: number;
}
interface Site { x: number; y: number; z: number; anchored: boolean }
interface Box { x: number; y: number; w: number; h: number }

function overlap(a: Box, b: Box) {
	const w = Math.min(a.w, b.w, (a.w + b.w) / 2 - Math.abs(a.x - b.x));
	const h = Math.min(a.h, b.h, (a.h + b.h) / 2 - Math.abs(a.y - b.y));
	return Math.max(0, w) * Math.max(0, h) / Math.min(a.w * a.h, b.w * b.h);
}

/** Les grands sujets ont la priorité. On réserve leur taille adulte, même en
 * remontant le temps, pour qu'une plante qui pousse ne change pas de place. */
export function arrange(items: Specimen[], width: number, top: number, column: number, sand: number, salt: boolean, mirror: boolean) {
	const used: Box[] = [];
	const result = new Map<string, Site & { fit: number }>();
	const shelves = (salt ? reef : river).map(([x, y]) => ({
		x: width * (mirror ? 1 - x : x), y: top + column * y / HORIZON, z: 0.31, anchored: true
	}));
	for (const item of [...items].sort((a, b) => b.full - a.full || a.key.localeCompare(b.key))) {
		const { form, group } = item.look;
		const coral = group === 'corail' || group === 'invertebre';
		const floating = form === 'flottante';
		const low = ['gazon', 'mousse', 'boule', 'anubias'].includes(form);
		const sites = (coral && form !== 'oursin') || ['anubias', 'mousse', 'fougere'].includes(form) ? [...shelves] : [];
		// Des rangées décalées sur le sol, les tiges derrière et les tapis devant.
		for (let i = 0; i < 32; i++) {
			const u = (0.24 + i * 0.618034 + used.length * 0.073) % 1;
			const z = (low ? 0.48 : 0.08) + ((i * 7) % 11) * 0.029;
			const y = floating ? top : top + column + sand * z * 0.74;
			sites.push({ x: width * (0.035 + 0.93 * (mirror ? 1 - u : u)), y, z, anchored: false });
		}
		let best = Infinity;
		let chosen!: Site & { fit: number };
		let bounds!: Box;
		for (const [i, site] of sites.entries()) {
			const size = item.full * (0.72 + site.z * 0.4);
			const w = coral ? size : size * (ratios[form] ?? 1);
			const h = coral ? size * 0.81 : size;
			const edge = Math.min(site.x, width - site.x);
			const max = Math.min(1, width * (coral ? 0.18 : 0.33) / w, column * (coral ? 0.24 : 0.79) / h);
			for (const shrink of [1, 0.83, 0.66, 0.5, 0.36]) {
				const fit = max * shrink;
				const box = { x: site.x, y: site.y + (floating ? 1 : -1) * h * fit * 0.45, w: w * fit, h: h * fit * 0.9 };
				let score = (1 - shrink) * 0.95 + i * 0.003;
				if (edge < box.w * 0.48) score += 1;
				if (!site.anchored && coral) score += 0.8;
				if (edge > width * 0.41 && !floating) score += 0.16;
				if (!low && !floating && !coral && edge > width * 0.33) score += 0.36;
				if (score >= best) continue;
				for (const prev of used) {
					const common = overlap(box, prev);
					// Le pied d'une haute plante peut disparaître derrière une touffe basse.
					const layered = !coral && !floating && box.h < prev.h * 0.52 && box.y > prev.y;
					score += layered ? common * 0.29 : common * 2.8;
					if (score >= best) break;
				}
				if (score < best) {
					best = score;
					chosen = { ...site, fit };
					bounds = box;
				}
			}
		}
		used.push(bounds);
		result.set(item.key, chosen);
	}
	return result;
}
