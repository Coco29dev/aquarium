import { describe, expect, it } from 'vitest';
import { captionOn, dayAt, daylight, growthOn, presentOn, storyMarks, storyStart, valueOn, waterMood, type Resident } from './vivant';
import type { AquariumEvent, Measurement, Parameter } from '../types';

const param = (id: number, key: string, min: number | null, max: number | null, name = key): Parameter => ({
	id, aquariumId: 1, key, name, unit: 'mg/L', min, max, driftPerWeek: null, decimals: 1, step: 1, position: id
});
const NO3 = param(1, 'no3', 0, 40, 'Nitrates (NO3)');
const NH3 = param(2, 'nh3', 0, 0.2, 'Ammoniac');
const TEMP = param(3, 'temp', 24, 26, 'Température');
const m = (parameterId: number, value: number, day: string): Measurement => ({ parameterId, aquariumId: 1, value, measuredAt: `${day}T12:00:00.000Z` });
const water = (day: string): AquariumEvent => ({ aquariumId: 1, kind: 'changement_eau', at: `${day}T12:00:00.000Z`, payload: {} });
const mood = (measurements: Measurement[], events: AquariumEvent[] = [], day = '2026-12-20') => waterMood({ parameters: [NO3, NH3, TEMP], measurements, events, day });
const cue = (r: ReturnType<typeof mood>, key: string) => r.cues.find((c) => c.key === key);
const resident = (over: Partial<Resident>): Resident => ({ id: 1, kind: 'faune', species: 'Néon bleu', speciesId: null, quantity: 1, arrivedOn: null, leftOn: null, ...over });

describe('waterMood', () => {
	it('bac sain : eau limpide, aucune alerte dessinée', () => {
		const r = mood([m(1, 10, '2026-12-19'), m(2, 0, '2026-12-19'), m(3, 25, '2026-12-19')], [water('2026-12-17')]);
		expect(r).toMatchObject({ algae: 0, veil: 0, distress: 0, tempo: 1 });
		expect(r.cues.every((c) => c.level === 'ok')).toBe(true);
	});

	it('sans donnée, rien n’est inventé et chaque inconnue est dite', () => {
		const r = mood([]);
		expect(r).toMatchObject({ algae: 0, veil: 0, distress: 0, tempo: 1 });
		expect(r.cues.map((c) => c.level)).toEqual(['unknown', 'unknown', 'unknown']);
	});

	it('les nitrates verdissent l’eau d’autant plus qu’ils dépassent la limite', () => {
		const a = mood([m(1, 30, '2026-12-19')]);
		const b = mood([m(1, 60, '2026-12-19')]);
		expect(a.algae).toBeGreaterThan(0);
		expect(b.algae).toBeGreaterThan(a.algae);
		expect(mood([m(1, 500, '2026-12-19')]).algae).toBe(1);
		expect(cue(b, 'nutriments')).toMatchObject({ level: 'bad', parameterId: 1, why: 'Nitrates à 60 mg/L, pour 40 au plus.' });
	});

	it('l’eau se voile avec les semaines sans changement', () => {
		expect(mood([], [water('2026-12-12')]).veil).toBe(0);
		expect(mood([], [water('2026-11-20')]).veil).toBeGreaterThan(0.3);
		expect(cue(mood([], [water('2026-11-20')]), 'eau')?.level).toBe('bad');
	});

	it('ammoniac au-dessus de la limite : les poissons montent', () => {
		expect(mood([m(2, 0.2, '2026-12-19')]).distress).toBe(0);
		expect(mood([m(2, 0.5, '2026-12-19')]).distress).toBeGreaterThan(0.45);
	});

	it('la température règle le rythme de nage', () => {
		expect(mood([m(3, 20, '2026-12-19')]).tempo).toBeLessThan(0.7);
		expect(mood([m(3, 29, '2026-12-19')]).tempo).toBeGreaterThan(1.2);
	});

	it('ignore une mesure périmée ou postérieure au jour montré', () => {
		expect(valueOn(NO3, [m(1, 60, '2026-10-01')], '2026-12-20')).toBeNull();
		expect(valueOn(NO3, [m(1, 60, '2026-12-20'), m(1, 12, '2026-12-01')], '2026-12-10')).toBe(12);
		expect(cue(mood([], [water('2026-12-25')]), 'eau')?.level).toBe('unknown');
	});
});

describe('histoire du bac', () => {
	const fish = resident({ id: 1, quantity: 10, arrivedOn: '2026-06-10' });
	const gone = resident({ id: 2, species: 'Guppy (Poecilia reticulata)', arrivedOn: '2026-06-10', leftOn: '2026-08-01' });

	it('présence : de l’arrivée incluse au départ exclu', () => {
		expect(presentOn(fish, '2026-06-09')).toBe(false);
		expect(presentOn(fish, '2026-06-10')).toBe(true);
		expect(presentOn(gone, '2026-07-31')).toBe(true);
		expect(presentOn(gone, '2026-08-01')).toBe(false);
		expect(presentOn(resident({}), '2020-01-01')).toBe(true);
	});

	it('commence à la première trace connue', () => {
		expect(storyStart({ startedOn: '2026-05-01' }, [fish], [], '2026-12-20')).toBe('2026-05-01');
		expect(storyStart({ startedOn: null }, [fish], [m(1, 5, '2026-06-01')], '2026-12-20')).toBe('2026-06-01');
		expect(storyStart({ startedOn: null }, [], [], '2026-12-20')).toBe('2026-12-20');
	});

	it('moments marquants regroupés par jour, dans l’ordre', () => {
		const marks = storyMarks({ startedOn: '2026-05-01' }, [fish, gone], [water('2026-06-10'), water('2026-06-10')], '2026-05-01', '2026-12-20');
		expect(marks.map((x) => x.text)).toEqual(['Mise en eau', 'Arrivée : 10 × Néon bleu, Guppy', 'Changement d’eau', 'Départ : Guppy']);
		expect(captionOn(marks, '2026-06-12', 10)?.kind).toBe('arrivee');
		expect(captionOn(marks, '2026-07-20', 10)).toBeNull();
	});

	it('les plantes poussent', () => {
		expect(growthOn({ arrivedOn: '2026-06-10' }, '2026-06-10')).toBeCloseTo(0.45);
		expect(growthOn({ arrivedOn: '2026-06-10' }, '2026-12-20')).toBe(1);
		expect(growthOn({ arrivedOn: null }, '2026-06-10')).toBe(1);
	});

	it('frise : du premier jour à aujourd’hui', () => {
		expect(dayAt('2026-05-01', '2026-05-11', 0)).toBe('2026-05-01');
		expect(dayAt('2026-05-01', '2026-05-11', 0.5)).toBe('2026-05-06');
		expect(dayAt('2026-05-01', '2026-05-11', 2)).toBe('2026-05-11');
	});
});

it('lumière : nuit, plein jour, transitions continues', () => {
	expect(daylight(2)).toBe(0);
	expect(daylight(14)).toBe(1);
	expect(daylight(26)).toBe(daylight(2));
	for (let h = 0; h < 24; h += 0.1) expect(Math.abs(daylight(h + 0.1) - daylight(h))).toBeLessThan(0.1);
});
