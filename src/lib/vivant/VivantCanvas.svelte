<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { VivantEngine, type SceneResident, type SceneWater } from './engine';
	import type { WaterType } from '$lib/types';

	/**
	 * Le canevas de l'aquarium vivant. Il s'arrête hors de l'écran et quand l'appli passe en arrière-plan ;
	 * en pause (`playing` faux), il montre une image fixe qui suit quand même les données.
	 */
	interface Props {
		waterType: WaterType;
		seed: number;
		residents: SceneResident[];
		water: SceneWater;
		/** 0 : nuit, 1 : plein jour. */
		light: number;
		playing: boolean;
		insetTop?: number;
		insetBottom?: number;
		mini?: boolean;
		/** Habitant mis en lumière. */
		selected?: number | null;
		/** Description pour les lecteurs d'écran. */
		label: string;
		onready?: (engine: VivantEngine) => void;
		class?: string;
	}
	let { waterType, seed, residents, water, light, playing, insetTop = 0, insetBottom = 0, mini = false, selected = null, label, onready, class: cls = '' }: Props = $props();

	let canvas = $state<HTMLCanvasElement>();
	let engine = $state.raw<VivantEngine>();
	let visible = $state(true);
	let awake = $state(true);

	onMount(() => {
		const made = new VivantEngine(canvas!, { waterType: untrack(() => waterType), seed: untrack(() => seed), insetTop: untrack(() => insetTop), insetBottom: untrack(() => insetBottom), mini: untrack(() => mini) });
		engine = made;
		onready?.(made);
		const size = new ResizeObserver(() => made.resize());
		size.observe(canvas!);
		const seen = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting), { rootMargin: '40px' });
		seen.observe(canvas!);
		const wake = () => (awake = !document.hidden);
		wake();
		document.addEventListener('visibilitychange', wake);
		return () => {
			size.disconnect();
			seen.disconnect();
			document.removeEventListener('visibilitychange', wake);
			made.destroy();
		};
	});

	$effect(() => engine?.setInsets(insetTop, insetBottom));
	$effect(() => engine?.setWater(water));
	$effect(() => engine?.setLight(light));
	$effect(() => engine?.setResidents(residents));
	$effect(() => engine?.select(selected));
	$effect(() => {
		if (!engine) return;
		if (playing && visible && awake) engine.start();
		else engine.stop();
	});
	// Image fixe : redessinée quand ce qu'elle montre change.
	$effect(() => {
		void [residents, water, light, selected, insetTop, insetBottom];
		if (engine && !playing) engine.still();
	});
</script>

<div class="h-full w-full {cls}" role="img" aria-label={label || undefined} aria-hidden={label ? undefined : 'true'}>
	<canvas bind:this={canvas} class="block h-full w-full"></canvas>
</div>
