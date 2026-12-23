<script lang="ts">
	import { onMount } from 'svelte';
	import { store } from '$lib/client/store.svelte';
	import { clock } from '$lib/client/clock.svelte';
	import { daylight, waterMood } from '$lib/domain/vivant';
	import { ambienceEnabled } from '$lib/motion/ambience';
	import { reducedMotion } from '$lib/motion/reduced';
	import Icon from '$lib/components/Icon.svelte';
	import VivantCanvas from './VivantCanvas.svelte';
	import { cachedPopulation, loadPopulation, sceneOn, type Population } from './load';
	import type { Aquarium } from '$lib/types';

	/** Vignette animée du bac, sur son écran de suivi : un hublot vers l'aquarium vivant. */
	let { aquarium }: { aquarium: Aquarium } = $props();

	let population = $state.raw<Population | null>(null);
	let playing = $state(false);
	onMount(() => {
		playing = !reducedMotion() && ambienceEnabled();
		let fresh = false;
		void cachedPopulation(aquarium.id).then((p) => {
			if (p && !fresh) population = p;
		});
		loadPopulation(aquarium.id).then(
			(p) => {
				fresh = true;
				population = p;
			},
			() => {
				// Hors ligne : la copie de l'appareil suffit.
			}
		);
	});

	const residents = $derived(population ? sceneOn(population, clock.today) : []);
	const water = $derived(
		waterMood({
			parameters: (store.view?.parameters ?? []).filter((p) => p.aquariumId === aquarium.id),
			measurements: (store.view?.measurements ?? []).filter((m) => m.aquariumId === aquarium.id),
			events: (store.view?.events ?? []).filter((e) => e.aquariumId === aquarium.id),
			day: clock.today
		})
	);
	const animals = $derived(residents.filter((r) => !r.input.flora).reduce((n, r) => n + r.quantity, 0));
	const subtitle = $derived(
		!population ? 'Ton bac, en direct de tes données' : animals ? `${animals} habitant${animals > 1 ? 's' : ''} · son état et toute son histoire` : 'Il attend ses premiers habitants'
	);
</script>

{#if residents.length}
	<a
		href="/aquariums/{aquarium.id}/vivant"
		class="vivid pressable relative isolate mb-8 block h-[212px] overflow-hidden rounded-hero text-white"
		style="box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.3), 0 18px 34px -18px rgb(6 50 63 / 0.55); background: #0b3a47"
		aria-label="Ouvrir l’aquarium vivant. {subtitle}"
	>
		<div class="absolute inset-0 -z-10" aria-hidden="true">
			<VivantCanvas waterType={aquarium.waterType} seed={aquarium.id} {residents} {water} light={daylight(clock.hourFraction)} {playing} mini insetBottom={34} label="" />
		</div>
		<div class="absolute inset-x-0 bottom-0 flex items-end gap-3 px-4 pb-3 pt-12" style="background: linear-gradient(transparent, rgb(2 18 24 / 0.78))">
			<div class="min-w-0 flex-1">
				<p class="headline">Aquarium vivant</p>
				<p class="footnote truncate text-white/85">{subtitle}</p>
			</div>
			<span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/20"><Icon name="next" size={18} weight={2.6} /></span>
		</div>
	</a>
{/if}
