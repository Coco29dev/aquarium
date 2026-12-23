import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrange, background, sceneryTexture } from './decor';
import { lookOf } from './looks';
import { PLANT_SIZE } from './sprites';

const plant = (name: string) => lookOf({ name, flora: true });
const coral = (name: string) => lookOf({ name, flora: false });
const colonies = ['Acropora millepora', 'Montipora capricornis', 'Entacmaea quadricolor', 'Euphyllia ancora', 'Discosoma nummiforme', 'Zoanthus sociatus']
	.flatMap((name, i) => [0, 1].map((j) => ({ key: i + ':' + j, look: coral(name), full: [108, 108, 91, 91, 55, 44][i] })));

describe('décor de l’aquarium vivant', () => {
	it('dispose des deux fonds et des images pour toutes les formes végétales et coralliennes', () => {
		const files = [background(true), background(false)];
		for (const form of Object.keys(PLANT_SIZE)) {
			const look = plant('Mousse de Java');
			files.push(sceneryTexture({ ...look, form: form as typeof look.form }, null)!);
		}
		for (const name of ['Micranthemum tweediei', 'Gorgonia ventalina', 'Lobophyllia hemprichii', 'Sarcophyton glaucum']) {
			const look = name.startsWith('Micranthemum') ? plant(name) : coral(name);
			const texture = sceneryTexture(look, name);
			if (texture) files.push(texture);
		}
		for (const c of colonies) files.push(sceneryTexture(c.look, null)!);
		expect(new Set(files).size).toBe(23);
		for (const path of files) expect(existsSync('static' + path), path).toBe(true);
		expect(sceneryTexture(coral('Amphiprion ocellaris'), null)).toBeUndefined();
	});

	it.each([[565, 520], [350, 152], [960, 440]])('répartit les colonies sans partager un même point d’attache (%i × %i)', (w, h) => {
		const plan = arrange(colonies, w, 60, h, h * 0.18, true, false);
		const sites = [...plan.values()];
		expect(new Set(sites.map((p) => p.x + ':' + p.y)).size).toBe(colonies.length);
		expect(sites.filter((s) => s.anchored).length).toBeGreaterThanOrEqual(7);
		for (const s of sites) {
			expect(s.fit).toBeGreaterThan(0);
			expect(s.fit).toBeLessThanOrEqual(1);
			expect(s.x).toBeGreaterThan(0);
			expect(s.x).toBeLessThan(w);
		}
		expect(arrange([...colonies].reverse(), w, 60, h, h * 0.18, true, false)).toEqual(plan);
	});

	it('préserve la surface, le sol et les côtés en présence de nombreuses plantes', () => {
		const plants = ['Vallisneria spiralis', 'Anubias barteri', 'Vesicularia dubyana', 'Lemna minor', 'Rotala rotundifolia']
			.flatMap((name, i) => Array.from({ length: 5 }, (_, j) => ({ key: i + ':' + j, look: plant(name), full: [340, 90, 60, 55, 240][i] })));
		for (const mirror of [true, false]) {
			const plan = arrange(plants, 540, 60, 500, 94, false, mirror);
			for (const p of plants) {
				const site = plan.get(p.key)!;
				if (p.look.form === 'flottante') expect(site.y).toBe(60);
				else if (!site.anchored) expect(site.y).toBeGreaterThanOrEqual(560);
				expect(site.y).toBeLessThan(654);
				expect(site.fit).toBeGreaterThan(0);
			}
			const stems = plants.filter((p) => p.look.form === 'ruban').map((p) => plan.get(p.key)!.x);
			expect(Math.min(...stems)).toBeLessThan(180);
			expect(Math.max(...stems)).toBeGreaterThan(360);
		}
	});
});
