import { api, listResource } from '$lib/client/api';
import { localDb } from '$lib/client/db';
import { growthOn, presentOn, type Resident } from '$lib/domain/vivant';
import type { Species } from '$lib/types';
import type { SceneResident } from './engine';

export interface Population {
	/** Tous les habitants, partis compris : le film du bac en a besoin. */
	residents: Resident[];
	species: Record<number, Species>;
}

const keyOf = (aquariumId: number) => `vivant:${aquariumId}`;

/** Copie gardée sur l'appareil : l'aquarium s'affiche tout de suite, et sans réseau. */
export async function cachedPopulation(aquariumId: number): Promise<Population | null> {
	try {
		return ((await localDb.kv.get(keyOf(aquariumId)))?.value as Population | undefined) ?? null;
	} catch {
		return null;
	}
}

export async function loadPopulation(aquariumId: number): Promise<Population> {
	const residents = await listResource<Resident>('inhabitants', aquariumId);
	const ids = [...new Set(residents.map((r) => r.speciesId).filter((x): x is number => x != null))].slice(0, 200);
	const list = ids.length ? await api<Species[]>('GET', `/api/species?ids=${ids.join(',')}`) : [];
	const population = { residents, species: Object.fromEntries(list.map((s) => [s.id, s])) };
	try {
		await localDb.kv.put({ key: keyOf(aquariumId), value: population });
	} catch {
		// Cache indisponible : sans conséquence, le serveur a tout.
	}
	return population;
}

/** Habitants présents un jour donné, prêts pour la scène. */
export function sceneOn({ residents, species }: Population, day: string): SceneResident[] {
	return residents
		.filter((r) => presentOn(r, day))
		.map((r) => {
			const s = r.speciesId != null ? species[r.speciesId] : undefined;
			return {
				id: r.id,
				quantity: Math.max(1, r.quantity),
				growth: r.kind === 'flore' ? growthOn(r, day) : 1,
				input: { name: r.species, flora: r.kind === 'flore', scientificName: s?.scientificName, kind: s?.kind, description: s?.description, zone: s?.zone, maxLengthCm: s?.maxLengthCm, groupMin: s?.groupMin }
			};
		});
}
