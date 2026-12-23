<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { store } from '$lib/client/store.svelte';
	import { ui } from '$lib/client/ui.svelte';
	import { clock } from '$lib/client/clock.svelte';
	import { goBack } from '$lib/client/nav';
	import { daysBetween } from '$lib/domain/dates';
	import { feedingStatus, feedingsToday } from '$lib/domain/feeding';
	import { captionOn, dayAt, daylight, storyMarks, storyStart, waterMood, type Resident, type WaterCue } from '$lib/domain/vivant';
	import { ambienceEnabled } from '$lib/motion/ambience';
	import { haptic } from '$lib/motion/haptic';
	import { reducedMotion } from '$lib/motion/reduced';
	import { stageOf } from '$lib/tank';
	import { fmt } from '$lib/ui';
	import { fed, friendlyError } from '$lib/voice';
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	import SpeciesThumb from '$lib/components/SpeciesThumb.svelte';
	import Sheet from '$lib/ios/Sheet.svelte';
	import Section from '$lib/ios/Section.svelte';
	import Row from '$lib/ios/Row.svelte';
	import VivantCanvas from '$lib/vivant/VivantCanvas.svelte';
	import { MAX_PER_SPECIES, type VivantEngine } from '$lib/vivant/engine';
	import { formOf, isNocturnal } from '$lib/vivant/looks';
	import { cachedPopulation, loadPopulation, sceneOn, type Population } from '$lib/vivant/load';
	import { TankSound } from '$lib/vivant/sound';

	/**
	 * Aquarium vivant : le bac en plein écran, peuplé de ses vrais habitants, dans une eau qui dit ses mesures.
	 * La frise du bas remonte le temps jusqu'à la mise en eau.
	 */
	const id = $derived(Number(page.params.id));
	const aquarium = $derived(store.view?.aquariums.find((a) => a.id === id));
	const today = $derived(clock.today);
	const parameters = $derived((store.view?.parameters ?? []).filter((p) => p.aquariumId === id));
	const measurements = $derived((store.view?.measurements ?? []).filter((m) => m.aquariumId === id));
	const events = $derived((store.view?.events ?? []).filter((e) => e.aquariumId === id));

	// --- Habitants : copie de l'appareil tout de suite, puis le serveur ---------------------------------
	let population = $state.raw<Population | null>(null);
	let problem = $state('');
	let engine: VivantEngine | undefined;
	let playing = $state(true);
	let safeTop = $state(0);
	let probe = $state<HTMLElement>();

	onMount(() => {
		playing = !reducedMotion() && ambienceEnabled();
		safeTop = probe?.offsetHeight ?? 0;
		const tank = id;
		let fresh = false;
		void cachedPopulation(tank).then((p) => {
			if (p && !fresh) population = p;
		});
		loadPopulation(tank).then(
			(p) => {
				fresh = true;
				population = p;
			},
			(e) => {
				if (!population) problem = friendlyError(e);
			}
		);
		// La barre d'état prend la couleur de la rampe d'éclairage le temps de la visite.
		const meta = document.querySelector('meta[name="theme-color"]');
		const before = meta?.getAttribute('content') ?? null;
		meta?.setAttribute('content', '#04141a');
		const overflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			if (before) meta?.setAttribute('content', before);
			document.body.style.overflow = overflow;
			sound.stop();
			clearTimeout(idleTimer);
			clearTimeout(mealTimer);
			cancelAnimationFrame(film);
		};
	});

	// --- Le temps : position sur la frise ---------------------------------------------------------------
	const start = $derived(aquarium ? storyStart(aquarium, population?.residents ?? [], measurements, today) : today);
	const total = $derived(Math.max(0, daysBetween(start, today)));
	/** Jours en arrière ; 0 = aujourd'hui. */
	let back = $state(0);
	const position = $derived(total ? 1 - back / total : 1);
	const day = $derived(back ? dayAt(start, today, position) : today);
	const live = $derived(back === 0);
	const marks = $derived(aquarium && population ? storyMarks(aquarium, population.residents, events, start, today) : []);
	const dots = $derived(total ? marks.filter((m) => m.kind !== 'eau').map((m) => ({ at: daysBetween(start, m.day) / total, kind: m.kind })) : []);

	let filming = $state(false);
	let film = 0;
	const filmSeconds = $derived(Math.min(26, Math.max(9, total * 0.12)));
	const caption = $derived(live && !filming ? null : captionOn(marks, day, Math.max(2, Math.ceil((total / filmSeconds) * 1.7))));

	function stopFilm() {
		filming = false;
		cancelAnimationFrame(film);
	}
	function toggleFilm() {
		haptic('tick');
		if (filming) return stopFilm();
		selected = null;
		filming = true;
		playing = true;
		touchControls();
		if (live) back = total;
		let last = performance.now();
		let exact = back;
		const step = (now: number) => {
			exact -= ((now - last) / 1000) * (total / filmSeconds);
			last = now;
			back = Math.max(0, Math.round(exact));
			if (exact <= 0) {
				filming = false;
				haptic('confirm');
				return;
			}
			film = requestAnimationFrame(step);
		};
		film = requestAnimationFrame(step);
	}
	function scrub(event: Event) {
		stopFilm();
		back = total - Number((event.currentTarget as HTMLInputElement).value);
		touchControls();
	}
	const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
	const age = $derived(aquarium?.startedOn && day >= aquarium.startedOn ? `jour ${daysBetween(aquarium.startedOn, day)}` : null);

	// --- Ce que la scène montre ---------------------------------------------------------------------------
	const residents = $derived(population ? sceneOn(population, day) : []);
	const water = $derived(waterMood({ parameters, measurements, events, day }));
	const cues = $derived(water.cues);
	const LEVEL = { bad: 'var(--red)', warn: 'var(--orange)', ok: 'var(--green)', unknown: 'var(--gray)' } as const;
	const worst = $derived((['bad', 'warn', 'ok', 'unknown'] as const).find((l) => cues.some((c) => c.level === l)) ?? 'unknown');

	type Lamp = 'auto' | 'jour' | 'nuit';
	let lamp = $state<Lamp>('auto');
	const light = $derived(lamp === 'jour' ? 1 : lamp === 'nuit' ? 0 : daylight(clock.hourFraction));
	function switchLamp() {
		haptic('tick');
		// Le premier appui change toujours quelque chose à l'écran : il va à l'opposé de l'heure qu'il est.
		lamp = lamp === 'auto' ? (light > 0.5 ? 'nuit' : 'jour') : 'auto';
	}

	const sound = new TankSound();
	let noisy = $state(false);
	function toggleSound() {
		haptic('tick');
		if (noisy) sound.stop();
		noisy = noisy ? false : sound.start();
	}

	const present = $derived((population?.residents ?? []).filter((r) => residents.some((s) => s.id === r.id)));
	const fauna = $derived(present.filter((r) => r.kind === 'faune'));
	const flora = $derived(present.filter((r) => r.kind === 'flore'));
	const crowd = $derived(fauna.reduce((n, r) => n + r.quantity, 0));
	const speciesOf = (r: Resident) => (r.speciesId != null ? population?.species[r.speciesId] : undefined);
	const shortName = (t: string) => t.replace(/\s*\([^()]*\)\s*$/, '');
	const canvasLabel = $derived(
		`Aquarium vivant de ${aquarium?.name ?? 'ce bac'} : ${present.length ? present.map((r) => `${r.quantity} ${shortName(r.species)}`).join(', ') : 'aucun habitant'}. ${cues.filter((c) => c.level !== 'unknown').map((c) => c.see).join('. ')}.`
	);

	// --- Gestes : toucher un habitant, toucher la vitre, faire glisser la vue ---------------------------------
	let selected = $state<number | null>(null);
	const chosen = $derived(present.find((r) => r.id === selected) ?? null);
	let downX = 0;
	let downY = 0;
	let lastX = 0;
	let dragging = false;
	let pressed = false;

	function down(e: PointerEvent) {
		pressed = true;
		dragging = false;
		downX = lastX = e.clientX;
		downY = e.clientY;
	}
	function move(e: PointerEvent) {
		if (!pressed) return;
		if (!dragging && Math.hypot(e.clientX - downX, e.clientY - downY) > 8) dragging = true;
		if (!dragging) return;
		engine?.pan(e.clientX - lastX);
		lastX = e.clientX;
		if (!playing) engine?.still();
	}
	function up(e: PointerEvent) {
		if (!pressed) return;
		pressed = false;
		if (dragging || e.type === 'pointercancel') return;
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const x = e.clientX - box.left;
		const y = e.clientY - box.top;
		const found = engine?.hit(x, y) ?? null;
		touchControls();
		if (found != null) {
			haptic('tick');
			stopFilm();
			selected = found === selected ? null : found;
		} else if (selected != null) selected = null;
		else engine?.startle(x, y);
	}

	// Les commandes s'effacent quand on ne touche à rien : il ne reste que l'aquarium.
	let controls = $state(true);
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	let sheet = $state<'eau' | 'habitants' | null>(null);
	function touchControls() {
		controls = true;
		clearTimeout(idleTimer);
		idleTimer = setTimeout(() => {
			// Jamais sous un doigt, une feuille ouverte ou un clavier.
			if (playing && !filming && !sheet && selected == null && !meal && !document.querySelector('.vivant-ui :focus-visible')) controls = false;
			else touchControls();
		}, 7000);
	}
	$effect(() => {
		if (population) touchControls();
	});

	// L'écran reste allumé : l'iPhone posé près du bac devient un aquarium.
	$effect(() => {
		if (!playing || !('wakeLock' in navigator)) return;
		let lock: WakeLockSentinel | null = null;
		let gone = false;
		const take = () => {
			if (document.hidden) return;
			navigator.wakeLock.request('screen').then(
				(l) => (gone ? void l.release() : (lock = l)),
				() => {
					// Refusé (batterie faible…) : l'écran s'éteindra comme d'habitude.
				}
			);
		};
		take();
		document.addEventListener('visibilitychange', take);
		return () => {
			gone = true;
			document.removeEventListener('visibilitychange', take);
			void lock?.release().catch(() => {});
		};
	});

	// --- Nourrir : des flocons pour le plaisir ; le vrai repas ne se note que si on le demande ------------------
	const feedings = $derived((store.view?.feedings ?? []).filter((f) => f.aquariumId === id));
	const meals = $derived(feedingsToday(feedings, id));
	const mealsDone = $derived(['complet', 'trop'].includes(feedingStatus(meals.count, aquarium?.feedingsPerDay)));
	let meal = $state(false);
	let mealTimer: ReturnType<typeof setTimeout> | undefined;
	function feed() {
		haptic('tick');
		touchControls();
		if (!playing) playing = true;
		if (!engine?.feed()) return ui.notify({ message: 'Personne à nourrir dans ce bac pour l’instant.', kind: 'info', icon: 'fish' });
		if (!live || mealsDone || (aquarium && stageOf(aquarium) === 'projet')) return;
		meal = true;
		clearTimeout(mealTimer);
		mealTimer = setTimeout(() => (meal = false), 9000);
	}
	async function noteMeal() {
		meal = false;
		clearTimeout(mealTimer);
		try {
			await store.addFeeding(id);
			haptic('confirm');
			ui.notify({ message: fed(meals.count, aquarium?.feedingsPerDay), kind: 'ok', icon: 'check' });
		} catch (e) {
			ui.fail(e);
		}
	}

	const CUE_ICON: Record<WaterCue['key'], IconName> = { nutriments: 'leaf', eau: 'drop', toxique: 'alert', temperature: 'thermo' };
	const ZONE = { haut: 'Vit près de la surface', milieu: 'Vit en pleine eau', bas: 'Vit au fond', tous: 'Occupe tout le bac' } as const;
	function facts(r: Resident): string {
		const s = speciesOf(r);
		const input = { name: r.species, flora: r.kind === 'flore', scientificName: s?.scientificName, kind: s?.kind };
		return [
			r.arrivedOn ? `Ici depuis ${daysBetween(r.arrivedOn, day)} jour${daysBetween(r.arrivedOn, day) > 1 ? 's' : ''}` : null,
			s?.maxLengthCm && r.kind === 'faune' ? `${fmt(s.maxLengthCm, s.maxLengthCm < 10 && s.maxLengthCm % 1 ? 1 : 0)} cm adulte` : null,
			s?.kind === 'poisson' && s.zone ? ZONE[s.zone] : null,
			r.kind === 'faune' && isNocturnal(formOf(input)) ? 'Plus actif la nuit' : null
		].filter(Boolean).join(' · ');
	}
</script>

<svelte:head><title>Aquarium vivant · {aquarium?.name ?? 'Bac'} · Biotope</title></svelte:head>
<svelte:window onkeydown={(e) => e.key === 'Escape' && !sheet && (selected != null ? (selected = null) : goBack(`/aquariums/${id}`))} />

<div bind:this={probe} class="pointer-events-none fixed top-0 w-px" style="height: env(safe-area-inset-top)" aria-hidden="true"></div>

<div class="vivid vivant-ui fixed inset-0 z-40 select-none overflow-hidden bg-[#04141a] text-white" data-hidden={controls ? undefined : ''}>
	{#if aquarium}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="absolute inset-0 touch-none" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
			<VivantCanvas
				waterType={aquarium.waterType}
				seed={aquarium.id}
				{residents}
				{water}
				{light}
				{playing}
				{selected}
				insetTop={safeTop + 60}
				insetBottom={128}
				label={canvasLabel}
				onready={(e) => (engine = e)}
			/>
		</div>

		<!-- En-tête, sur la rampe d'éclairage -->
		<header class="fade pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-3xl items-center gap-2 px-3" style="padding-top: calc(env(safe-area-inset-top) + 8px)">
			<button type="button" class="chip" onclick={() => goBack(`/aquariums/${id}`)} aria-label="Fermer l’aquarium vivant"><Icon name="close" size={20} weight={2.4} /></button>
			<div class="min-w-0 flex-1 px-1">
				<h1 class="headline truncate">{aquarium.name}</h1>
				<p class="caption1 truncate text-white/80">{[live ? 'En ce moment' : longDate(day), age].filter(Boolean).join(' · ')}</p>
			</div>
			<button type="button" class="chip" onclick={switchLamp} aria-label={lamp === 'auto' ? `Lumière : suit l’heure. ${light > 0.5 ? 'Passer à la nuit' : 'Allumer'}` : 'Lumière : revenir à l’heure réelle'} aria-pressed={lamp !== 'auto'}>
				{#if light > 0.5}
					<Icon name="sun" size={21} />
				{:else}
					<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></svg>
				{/if}
			</button>
			<button type="button" class="chip" onclick={toggleSound} aria-label="Bruit de l’eau" aria-pressed={noisy}>
				<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
					{#if noisy}<path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />{:else}<path d="M16 10l4.5 4.5M20.5 10L16 14.5" />{/if}
				</svg>
			</button>
			<button type="button" class="chip" onclick={() => ((playing = !playing), stopFilm(), touchControls())} aria-label={playing ? 'Mettre en pause' : 'Animer'}>
				<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
					{#if playing}<rect x="6.5" y="5" width="4" height="14" rx="1.3" /><rect x="13.5" y="5" width="4" height="14" rx="1.3" />{:else}<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.8-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7z" />{/if}
				</svg>
			</button>
		</header>

		{#if population && !residents.length && !filming}
			<div class="absolute inset-x-8 top-[34%] mx-auto max-w-xs text-center">
				<p class="title3 font-bold">{live ? 'De l’eau, du silence' : 'Personne encore à cette date'}</p>
				{#if live}
					<p class="subhead mt-1 text-white/85">Ajoute tes poissons et tes plantes : ils apparaîtront ici.</p>
					<a href="/aquariums/{id}/inventaire" class="btn-tinted mt-4 inline-flex !bg-white/90 !text-[#0a5563]">Ajouter un habitant</a>
				{/if}
			</div>
		{:else if problem}
			<p class="subhead absolute inset-x-8 top-[36%] mx-auto max-w-xs text-center">{problem}</p>
		{/if}

		<div class="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col items-center gap-2 px-3" style="padding-bottom: max(12px, env(safe-area-inset-bottom))">
			{#if caption}
				{#key caption.text + caption.day}
					<p class="caption-pop subhead rounded-full px-4 py-2 text-center font-semibold" style="background: rgb(4 24 32 / 0.74)">{caption.text}</p>
				{/key}
			{/if}

			{#if meal}
				<button type="button" class="caption-pop subhead pointer-events-auto flex min-h-11 items-center gap-2 rounded-full bg-white px-4 font-semibold text-[#0a5563]" onclick={noteMeal}>
					<Icon name="check" size={17} weight={2.8} />Noter ce repas pour de vrai
				</button>
			{/if}

			{#if chosen}
				{@const s = speciesOf(chosen)}
				<div class="caption-pop panel pointer-events-auto flex w-full items-center gap-3 p-3" role="status">
					{#if s}<SpeciesThumb species={s} class="h-14 w-14 shrink-0 rounded-2xl" iconSize={26} />{/if}
					<div class="min-w-0 flex-1">
						<p class="headline line-clamp-2 leading-tight">{chosen.quantity > 1 ? `${chosen.quantity} × ` : ''}{shortName(chosen.species)}</p>
						{#if s && s.scientificName !== shortName(chosen.species)}<p class="caption1 truncate italic text-white/75">{s.scientificName}</p>{/if}
						<p class="footnote text-white/85">{facts(chosen)}</p>
					</div>
					{#if s}<a href="/encyclopedie/especes?id={s.id}" class="chip !bg-white/20" aria-label="Voir la fiche de {shortName(chosen.species)}"><Icon name="book" size={20} /></a>{/if}
					<button type="button" class="chip !bg-white/20" onclick={() => (selected = null)} aria-label="Fermer"><Icon name="close" size={18} weight={2.4} /></button>
				</div>
			{/if}

			<div class="fade panel pointer-events-auto w-full p-3">
				{#if total >= 2}
					<div class="flex items-center gap-3">
						<button type="button" class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-[#0a5563]" onclick={toggleFilm} aria-label={filming ? 'Arrêter le film' : 'Voir le film du bac'}>
							<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
								{#if filming}<rect x="6" y="6" width="12" height="12" rx="2" />{:else}<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.8-6.8a.8.8 0 0 0 0-1.4L9.2 4.5a.8.8 0 0 0-1.2.7z" />{/if}
							</svg>
						</button>
						<div class="relative min-w-0 flex-1">
							<div class="pointer-events-none absolute inset-x-[11px] top-1/2 h-0" aria-hidden="true">
								{#each dots as d, i (i)}<span class="absolute -top-[14px] -translate-x-1/2 rounded-full" style="left: {d.at * 100}%; width: 5px; height: 5px; background: {d.kind === 'depart' ? '#ffb27a' : d.kind === 'debut' ? '#fff' : '#7fe8c8'}"></span>{/each}
							</div>
							<input
								type="range"
								class="story"
								min="0"
								max={total}
								step="1"
								value={total - back}
								oninput={scrub}
								style="--p: {position * 100}%"
								aria-label="Remonter le temps"
								aria-valuetext={live ? 'Aujourd’hui' : longDate(day)}
							/>
						</div>
						{#if !live && !filming}<button type="button" class="footnote min-h-11 shrink-0 rounded-full bg-white/20 px-3 font-semibold" onclick={() => (back = 0)}>Aujourd’hui</button>{/if}
					</div>
				{/if}
				<div class="grid grid-cols-[1fr_0.85fr_1.35fr] gap-2 {total >= 2 ? 'mt-2.5 pt-0.5' : ''}">
					<button type="button" class="act" onclick={feed}><Icon name="fish" size={19} filled weight={1.8} />Nourrir</button>
					<button type="button" class="act" onclick={() => (sheet = 'eau')}>
						<span class="h-2.5 w-2.5 rounded-full" style="background: {LEVEL[worst]}; box-shadow: 0 0 0 2px rgb(255 255 255 / 0.85)" aria-hidden="true"></span>L’eau
					</button>
					<button type="button" class="act" onclick={() => (sheet = 'habitants')}><Icon name="bubbles" size={19} />{crowd} habitant{crowd > 1 ? 's' : ''}</button>
				</div>
			</div>
		</div>
	{:else}
		<p class="subhead mt-32 text-center">Ce bac n’existe pas ou plus.</p>
	{/if}
</div>

<div class="text-label">
	<Sheet open={sheet === 'eau'} title="Lire l’eau" onclose={() => (sheet = null)} cancelLabel="Fermer">
		<p class="subhead mb-4 px-1 text-label2">
			{live ? 'La scène est peinte avec tes mesures. Voici ce qu’elle montre en ce moment, et pourquoi.' : `La scène telle que tes mesures la décrivent au ${longDate(day)}.`}
		</p>
		<Section footer="Une mesure de plus de 45 jours n’est plus prise en compte. Les effets sont des images, pas un diagnostic.">
			{#each cues as c (c.key)}
				<Row icon={CUE_ICON[c.key]} iconColor={LEVEL[c.level]} href={c.parameterId != null ? `/aquariums/${id}/parametre/${c.parameterId}` : undefined} chevron={c.parameterId != null}>
					<p class="body">{c.see}</p>
					<p class="footnote text-label2">{c.why}</p>
				</Row>
			{/each}
		</Section>
		{#if cues.some((c) => c.level === 'unknown')}<a href="/mesurer?bac={id}" class="btn-tinted w-full">Saisir des mesures</a>{/if}
	</Sheet>

	<Sheet open={sheet === 'habitants'} title="Habitants" onclose={() => (sheet = null)} cancelLabel="Fermer">
		{#each [{ title: 'Animaux', list: fauna }, { title: 'Plantes', list: flora }].filter((g) => g.list.length) as g (g.title)}
			<Section header={g.title}>
				{#each g.list as r (r.id)}
					{@const s = speciesOf(r)}
					<Row
						onclick={() => {
							sheet = null;
							selected = r.id;
							touchControls();
						}}
						chevron
					>
						{#snippet leading()}
							{#if s}<SpeciesThumb species={s} class="h-11 w-11 shrink-0 rounded-xl" iconSize={20} />{/if}
						{/snippet}
						<p class="body">{r.quantity > 1 ? `${r.quantity} × ` : ''}{shortName(r.species)}</p>
						<p class="footnote text-label2">{facts(r)}</p>
					</Row>
				{/each}
			</Section>
		{:else}
			<p class="subhead mt-6 text-center text-label2">Personne à cette date.</p>
		{/each}
		{#if present.some((r) => r.quantity > MAX_PER_SPECIES)}<p class="footnote px-4 text-label2">Au plus {MAX_PER_SPECIES} individus dessinés par espèce.</p>{/if}
	</Sheet>
</div>

<style>
	/* Pas de flou d'arrière-plan ici : il serait recalculé à chaque image du canevas. */
	.panel {
		background: rgb(4 24 32 / 0.74);
		border-radius: 26px;
		box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.18);
	}
	.chip {
		pointer-events: auto;
		display: grid;
		place-items: center;
		flex: none;
		width: 44px;
		height: 44px;
		border-radius: 999px;
		background: rgb(4 24 32 / 0.62);
		color: #fff;
		box-shadow: inset 0 0 0 0.5px rgb(255 255 255 / 0.2);
	}
	.chip[aria-pressed='true'] {
		background: #fff;
		color: #0a5563;
	}
	.act {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		min-height: 44px;
		border-radius: 999px;
		background: rgb(255 255 255 / 0.15);
		font-size: 15px;
		font-weight: 600;
		white-space: nowrap;
	}
	.chip:active,
	.act:active {
		opacity: 0.6;
	}
	.chip:focus-visible,
	.act:focus-visible {
		outline: 2px solid #fff;
		outline-offset: 2px;
	}
	.fade {
		transition: opacity 500ms ease, visibility 0s;
	}
	[data-hidden] .fade {
		opacity: 0;
		visibility: hidden;
		transition: opacity 900ms ease, visibility 0s 900ms;
	}
	.story {
		appearance: none;
		-webkit-appearance: none;
		display: block;
		width: 100%;
		height: 44px;
		background: transparent;
		touch-action: none;
	}
	.story::-webkit-slider-runnable-track {
		height: 5px;
		border-radius: 999px;
		background: linear-gradient(90deg, #fff var(--p), rgb(255 255 255 / 0.28) var(--p));
	}
	.story::-moz-range-track {
		height: 5px;
		border-radius: 999px;
		background: linear-gradient(90deg, #fff var(--p), rgb(255 255 255 / 0.28) var(--p));
	}
	.story::-webkit-slider-thumb {
		-webkit-appearance: none;
		width: 24px;
		height: 24px;
		margin-top: -9.5px;
		border-radius: 999px;
		background: #fff;
		box-shadow: 0 2px 8px rgb(0 0 0 / 0.4);
	}
	.story::-moz-range-thumb {
		width: 24px;
		height: 24px;
		border: 0;
		border-radius: 999px;
		background: #fff;
	}
	.story:focus-visible {
		outline: 2px solid #fff;
		outline-offset: -6px;
		border-radius: 999px;
	}
	.caption-pop {
		animation: caption-pop 320ms var(--ease-out) both;
	}
	@keyframes caption-pop {
		from {
			opacity: 0;
			transform: translateY(8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fade,
		[data-hidden] .fade {
			transition: none;
		}
		.caption-pop {
			animation: none;
		}
	}
</style>
