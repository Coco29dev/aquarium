import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { behaviourOf, colorsIn, formOf, groupOf, latinOf, lookOf, mix, screenLength, sizeCm } from './looks';
import type { SpeciesKind } from '$lib/types';

interface CoreRow { s: string; fr?: string; k?: SpeciesKind; d?: string; L?: number; g?: number }
const rows: CoreRow[] = readdirSync('data/core')
	.filter((f) => f.endsWith('.jsonl') && !f.startsWith('patch-'))
	.flatMap((f) => readFileSync(`data/core/${f}`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as CoreRow));
const input = (r: CoreRow) => ({ name: r.fr ?? r.s, flora: r.k === 'plante', scientificName: r.s, kind: r.k, description: r.d, maxLengthCm: r.L, groupMin: r.g });

describe('formes', () => {
	it('chaque espèce de l’encyclopédie a une forme de son règne', () => {
		expect(rows.length).toBeGreaterThan(600);
		const wrong = rows.filter((r) => {
			const group = groupOf(formOf(input(r)));
			return r.k === 'autre' ? false : group !== r.k;
		});
		expect(wrong.map((r) => `${r.s} (${r.k})`)).toEqual([]);
	});

	it('chaque genre de l’encyclopédie est reconnu par son nom latin (aucune forme par défaut)', () => {
		expect([...new Set(rows.filter((r) => !latinOf({ name: r.s, flora: false })).map((r) => r.s.split(' ')[0]))]).toEqual([]);
	});

	it('reconnaît un habitant saisi à la main', () => {
		expect(formOf({ name: 'Mes 3 guppys mâles', flora: false })).toBe('vivipare');
		expect(formOf({ name: 'Crevette cerise', flora: false })).toBe('crevette');
		expect(formOf({ name: 'Bidule (Pterophyllum scalare)', flora: false })).toBe('scalaire');
		expect(formOf({ name: 'Mousse de Java', flora: true })).toBe('mousse');
		expect(formOf({ name: 'Inconnu total', flora: false })).toBe('fuseau');
		expect(formOf({ name: 'Inconnu total', flora: true })).toBe('tige');
	});
});

describe('images des habitants', () => {
	it('associe chaque fichier à une fiche et à son nom usuel', () => {
		const paths = rows.flatMap((r) => {
			const texture = lookOf(input(r)).texture;
			if (!texture) return [];
			expect(lookOf({ name: r.fr ?? r.s, flora: r.k === 'plante' }).texture, r.s).toBe(texture);
			return [texture];
		});
		expect(paths.sort()).toEqual(readdirSync('static/vivant').filter((f) => f.endsWith('.webp')).map((f) => '/vivant/' + f).sort());
	});

	it.each([
		['Apistogramma honglois', 'Apistogramma hongsloi', false],
		['TETRA AMANDE', 'Hyphessobrycon amandae', false],
		['Ancistrus', 'Ancistrus cirrhosus', false],
		['Pléco (Hypancistrus zebra)', 'Hypancistrus zebra', false],
		['Mousse de Java', 'Vesicularia dubyana', true],
		['anubia', 'Anubias barteri', true],
		['valisnérie spiralea', 'Vallisneria spiralis', true]
	] as const)('reconnaît %s sans fiche', (name, latin, flora) => {
		const look = lookOf({ name, flora });
		expect(look.texture).toBe('/vivant/' + latin.toLowerCase().replace(' ', '-') + '.webp');
		expect(look.form).toBe(formOf({ name: latin, flora }));
	});

	it('respecte la fiche et ne confond pas deux espèces du même genre', () => {
		expect(lookOf({ name: 'Ancistrus', flora: false, scientificName: 'Ancistrus triradiatus' }).texture).toBeUndefined();
		expect(lookOf({ name: 'Vallisneria americana', flora: true }).texture).toBeUndefined();
		expect(lookOf({ name: 'Inconnu', flora: false }).texture).toBeUndefined();
	});
});

describe('couleurs', () => {
	it('toutes sont des #rrggbb exploitables', () => {
		for (const r of rows) {
			const l = lookOf(input(r));
			const all = [l.back, l.side, l.belly, l.fin, l.accent, ...l.bands.map((b) => b[2]), ...l.lines.map((b) => b[2]), l.spots?.color, l.rear?.[1], l.tail].filter((c) => c != null);
			for (const c of all) expect(c, r.s).toMatch(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
		}
	});

	it('livrée connue : le néon a sa ligne bleue et son rouge', () => {
		const look = lookOf({ name: 'Néon bleu', flora: false, scientificName: 'Paracheirodon innesi' });
		expect(look.lines).toHaveLength(2);
	});

	it('sinon, les couleurs citées par la fiche, sans celles de l’eau', () => {
		expect(colorsIn('Petit poisson des eaux noires, jaune à bandes bleues')).toEqual(['#ffd02a', '#3a7ff0']);
		const look = lookOf({ name: 'Poisson mystère', flora: false, description: 'Vert à trois bandes noires.' });
		expect(look.side).toBe('#57b35a');
		expect(look.bands).toHaveLength(3);
	});

	it('mélange', () => {
		expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
		expect(mix('#fff', '#ffffff', 0.5)).toBe('#ffffff');
	});
});

it('comportements : banc, fond, vitre, fixe', () => {
	const b = (s: string, extra = {}) => behaviourOf({ name: s, flora: false, scientificName: s, ...extra });
	expect(b('Paracheirodon innesi')).toBe('banc');
	expect(b('Corydoras panda')).toBe('fond');
	expect(b('Ancistrus cirrhosus')).toBe('colle');
	expect(b('Pterophyllum scalare')).toBe('nage');
	expect(b('Hippocampus kuda')).toBe('plane');
	expect(b('Acropora tenuis')).toBe('fixe');
	expect(b('Neocaridina davidi')).toBe('rampe');
});

it('tailles à l’écran : ordre respecté, bornées', () => {
	const at = (cm: number) => screenLength(cm, 390);
	expect(at(2)).toBeLessThan(at(4));
	expect(at(4)).toBeGreaterThan(25);
	expect(at(18)).toBeGreaterThan(at(9));
	expect(at(500)).toBeLessThanOrEqual(390 * 0.42);
	expect(sizeCm({ name: 'Crevette cerise', flora: false })).toBe(3);
});
