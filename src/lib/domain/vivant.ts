// Aquarium vivant : ce que la scène doit montrer d'un bac à un jour donné, d'après les vraies données.
// Chaque effet visuel (eau verte, eau voilée, poissons en surface, nage ralentie) a une cause mesurée et une
// phrase qui l'explique ; sans donnée récente, la scène n'invente rien et le dit. Fonctions pures (testées).

import { addDays, dayInParis, daysBetween } from './dates';
import type { Aquarium, AquariumEvent, Measurement, Parameter } from '../types';

/** Une mesure plus vieille ne décrit plus l'eau du jour. */
export const FRESH_DAYS = 45;
/** Sans changement d'eau, l'eau commence à se voiler après ce délai, et l'est tout à fait au second. */
const VEIL_FROM = 12;
const VEIL_FULL = 50;

export interface WaterCue {
	key: 'nutriments' | 'eau' | 'toxique' | 'temperature';
	level: 'ok' | 'warn' | 'bad' | 'unknown';
	/** Ce qu'on voit dans la scène. */
	see: string;
	/** Ce qui le cause, avec la valeur. */
	why: string;
	parameterId?: number;
}

export interface WaterMood {
	/** 0 → 1 : teinte verte et algues sur la vitre. */
	algae: number;
	/** 0 → 1 : eau voilée. */
	veil: number;
	/** 0 → 1 : les poissons cherchent l'air en surface. */
	distress: number;
	/** Vitesse de nage : 1 = normale, plus bas dans une eau trop froide, plus haut dans une eau trop chaude. */
	tempo: number;
	cues: WaterCue[];
}

export interface MoodInput {
	parameters: Parameter[];
	measurements: Measurement[];
	events: AquariumEvent[];
	/** Jour montré (YYYY-MM-DD). */
	day: string;
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const num = (v: number, decimals: number) => v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: decimals });

/** Dernière mesure d'un paramètre à la fin du jour donné, si elle est encore d'actualité. */
export function valueOn(parameter: Parameter, measurements: Measurement[], day: string): number | null {
	let best: Measurement | null = null;
	// Tri grossier sur le texte ISO d'abord : le film parcourt des mois de mesures à chaque image.
	const from = addDays(day, -FRESH_DAYS - 1);
	const to = addDays(day, 2);
	for (const m of measurements) {
		if (m.parameterId !== parameter.id || m.measuredAt < from || m.measuredAt > to) continue;
		const d = dayInParis(m.measuredAt);
		if (d > day || daysBetween(d, day) > FRESH_DAYS) continue;
		if (!best || m.measuredAt > best.measuredAt) best = m;
	}
	return best?.value ?? null;
}

export function waterMood({ parameters, measurements, events, day }: MoodInput): WaterMood {
	const cues: WaterCue[] = [];
	const read = (key: string) => {
		const p = parameters.find((x) => x.key === key);
		const value = p ? valueOn(p, measurements, day) : null;
		return p && value != null ? { p, value, text: `${p.name.replace(/\s*\([^)]*\)/, '')} à ${num(value, p.decimals)}${p.unit ? ` ${p.unit}` : ''}` } : null;
	};

	// Nutriments : la part au-dessus de la moitié de la limite nourrit les algues ; au double, tout est vert.
	let algae = 0;
	const nutrients = [read('no3'), read('po4')].filter((r) => r != null).filter((r) => r.p.max != null && r.p.max > 0);
	const worst = nutrients.sort((a, b) => b.value / b.p.max! - a.value / a.p.max!)[0];
	if (worst) {
		const ratio = worst.value / worst.p.max!;
		algae = clamp((ratio - 0.6) / 1.4);
		cues.push({
			key: 'nutriments',
			level: ratio > 1 ? 'bad' : ratio > 0.8 ? 'warn' : 'ok',
			see: ratio > 1 ? 'L’eau verdit et des algues gagnent la vitre' : algae > 0.05 ? 'Une légère teinte verte' : 'Pas d’algues sur la vitre',
			why: `${worst.text}, pour ${num(worst.p.max!, worst.p.decimals)} au plus.`,
			parameterId: worst.p.id
		});
	} else cues.push({ key: 'nutriments', level: 'unknown', see: 'Pas d’algues dessinées', why: 'Ni nitrates ni phosphates mesurés récemment.' });

	// Changement d'eau.
	let veil = 0;
	let latest = '';
	const to = addDays(day, 2);
	for (const e of events) if (e.kind === 'changement_eau' && e.at < to && e.at > latest && dayInParis(e.at) <= day) latest = e.at;
	const last = latest ? dayInParis(latest) : null;
	if (last) {
		const days = daysBetween(last, day);
		veil = clamp((days - VEIL_FROM) / (VEIL_FULL - VEIL_FROM));
		cues.push({
			key: 'eau',
			level: days > 28 ? 'bad' : days > VEIL_FROM + 2 ? 'warn' : 'ok',
			see: veil > 0.4 ? 'L’eau est voilée' : veil > 0.05 ? 'L’eau perd un peu de sa clarté' : 'L’eau est limpide',
			why: days === 0 ? 'Eau changée le jour même.' : `Dernier changement d’eau ${days} jour${days > 1 ? 's' : ''} plus tôt.`
		});
	} else cues.push({ key: 'eau', level: 'unknown', see: 'L’eau est dessinée limpide', why: 'Aucun changement d’eau noté.' });

	// Ammoniac et nitrites : les poissons montent respirer en surface.
	let distress = 0;
	const toxins = [read('nh3'), read('no2')].filter((r) => r != null).filter((r) => r.p.max != null);
	const over = toxins.filter((r) => r.value > r.p.max!);
	if (over.length) {
		const r = over[0];
		distress = clamp(0.45 + 0.55 * clamp((r.value - r.p.max!) / Math.max(r.p.max!, 0.25)));
		cues.push({ key: 'toxique', level: 'bad', see: 'Les poissons restent près de la surface', why: `${r.text}, au-dessus de ${num(r.p.max!, r.p.decimals)}.`, parameterId: r.p.id });
	} else if (toxins.length) cues.push({ key: 'toxique', level: 'ok', see: 'Les poissons occupent tout le bac', why: `${toxins.map((r) => r.text).join(', ')} : rien d’irritant.` });

	// Température : le métabolisme d'un poisson suit celle de l'eau.
	let tempo = 1;
	const temp = read('temp');
	if (temp) {
		const { min, max } = temp.p;
		const low = min != null && temp.value < min ? min - temp.value : 0;
		const high = max != null && temp.value > max ? temp.value - max : 0;
		tempo = clamp(1 - low * 0.12 + high * 0.1, 0.5, 1.4);
		if (high) distress = Math.max(distress, clamp(high * 0.18, 0, 0.6));
		cues.push({
			key: 'temperature',
			level: low + high >= 2 ? 'bad' : low + high > 0 ? 'warn' : 'ok',
			see: low ? 'La nage est ralentie' : high ? 'La nage est nerveuse, plus près de la surface' : 'La nage est tranquille',
			why: `${temp.text}${low ? `, sous les ${num(min!, 1)} prévus` : high ? `, au-dessus des ${num(max!, 1)} prévus` : ''}.`,
			parameterId: temp.p.id
		});
	} else cues.push({ key: 'temperature', level: 'unknown', see: 'La nage est dessinée tranquille', why: 'Température non mesurée récemment.' });

	return { algae, veil, distress, tempo, cues };
}

// --- Remonter le temps -----------------------------------------------------------------------------

export interface Resident {
	id: number;
	kind: 'faune' | 'flore';
	species: string;
	speciesId: number | null;
	quantity: number;
	arrivedOn: string | null;
	leftOn: string | null;
}

/** Présent ce jour-là ? Sans date d'arrivée, l'habitant est là depuis le début ; le jour du départ, il n'y est plus. */
export const presentOn = (r: Pick<Resident, 'arrivedOn' | 'leftOn'>, day: string): boolean => (r.arrivedOn == null || r.arrivedOn <= day) && (r.leftOn == null || r.leftOn > day);

/** Une plante arrive en bouture et met environ quatre mois à prendre sa taille : 0,45 → 1. */
export function growthOn(r: Pick<Resident, 'arrivedOn'>, day: string): number {
	if (!r.arrivedOn) return 1;
	return 0.45 + 0.55 * clamp(daysBetween(r.arrivedOn, day) / 120);
}

/** Premier jour de l'histoire du bac : mise en eau, sinon la plus ancienne trace. */
export function storyStart(aquarium: Pick<Aquarium, 'startedOn'>, residents: Resident[], measurements: Measurement[], today: string): string {
	const days = [aquarium.startedOn, ...residents.map((r) => r.arrivedOn), measurements[0] ? dayInParis(measurements[0].measuredAt) : null].filter((d): d is string => d != null && d <= today);
	return days.sort()[0] ?? today;
}

export interface StoryMark {
	day: string;
	kind: 'debut' | 'arrivee' | 'depart' | 'eau';
	text: string;
}

const shortSpecies = (name: string) => name.replace(/\s*\([^()]*\)\s*$/, '');
const counted = (r: Resident) => (r.quantity > 1 ? `${r.quantity} × ${shortSpecies(r.species)}` : shortSpecies(r.species));

/** Moments marquants, dans l'ordre : mise en eau, arrivées, départs, changements d'eau. */
export function storyMarks(aquarium: Pick<Aquarium, 'startedOn'>, residents: Resident[], events: AquariumEvent[], from: string, today: string): StoryMark[] {
	const marks: StoryMark[] = [];
	if (aquarium.startedOn && aquarium.startedOn <= today) marks.push({ day: aquarium.startedOn, kind: 'debut', text: 'Mise en eau' });
	const group = (kind: 'arrivee' | 'depart', dayOf: (r: Resident) => string | null) => {
		const byDay = new Map<string, string[]>();
		for (const r of residents) {
			const d = dayOf(r);
			if (d && d >= from && d <= today) byDay.set(d, [...(byDay.get(d) ?? []), counted(r)]);
		}
		for (const [day, names] of byDay) {
			const list = names.length > 2 ? `${names.slice(0, 2).join(', ')} et ${names.length - 2} autre${names.length > 3 ? 's' : ''}` : names.join(', ');
			marks.push({ day, kind, text: `${kind === 'arrivee' ? 'Arrivée' : 'Départ'} : ${list}` });
		}
	};
	group('arrivee', (r) => r.arrivedOn);
	group('depart', (r) => r.leftOn);
	for (const day of new Set(events.filter((e) => e.kind === 'changement_eau').map((e) => dayInParis(e.at)))) if (day >= from && day <= today) marks.push({ day, kind: 'eau', text: 'Changement d’eau' });
	const rank = { debut: 0, arrivee: 1, depart: 2, eau: 3 };
	return marks.sort((a, b) => a.day.localeCompare(b.day) || rank[a.kind] - rank[b.kind]);
}

/** Légende du film à un jour donné : le dernier moment marquant des `within` jours passés (l'eau passe après le reste). */
export function captionOn(marks: StoryMark[], day: string, within: number): StoryMark | null {
	const recent = marks.filter((m) => m.day <= day && daysBetween(m.day, day) <= within);
	return recent.filter((m) => m.kind !== 'eau').at(-1) ?? recent.at(-1) ?? null;
}

/** Jour correspondant à une position (0 → 1) sur la frise. */
export const dayAt = (from: string, today: string, t: number): string => addDays(from, Math.round(daysBetween(from, today) * clamp(t)));

/** Lumière du bac selon l'heure : 0 la nuit, 1 en plein jour, avec une aube et un crépuscule. */
export function daylight(hour: number): number {
	const h = ((hour % 24) + 24) % 24;
	const ease = (t: number) => t * t * (3 - 2 * t);
	if (h < 6.5 || h >= 22) return 0;
	if (h < 8.5) return ease((h - 6.5) / 2);
	if (h < 19.5) return 1;
	return 1 - ease((h - 19.5) / 2.5);
}
